"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Boxes, ShieldCheck } from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export default function Home() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!supabase) {
      setError("Supabase is not configured. Add the project URL and anon key to .env.local.");
      return;
    }
    setBusy(true);
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (authError) { setError(authError.message); return; }
    const { data: authData } = await supabase.auth.getUser();
    const uid = authData.user?.id;
    if (!uid) { setError("Unable to verify your account. Please try again."); return; }
    const { data: profile, error: profileError } = await supabase.from("profiles").select("role,customer_id,is_active").eq("id",uid).maybeSingle();
    if (profileError || !profile || !profile.is_active) {
      await supabase.auth.signOut();
      setError(profileError?.message || "Your account is inactive or has no assigned workspace role.");
      return;
    }
    if (profile.role === "customer" && !profile.customer_id) {
      await supabase.auth.signOut();
      setError("Your customer login is not linked to a customer account yet. Contact the administrator.");
      return;
    }
    const routeByRole: Record<string,string> = { administrator:"/admin", manager:"/manager", inventory_staff:"/inventory", sales_staff:"/sales", customer:"/customer" };
    const destination = routeByRole[profile.role];
    if (!destination) { await supabase.auth.signOut(); setError("Your account has no valid role assigned."); return; }
    router.replace(destination);
  }

  return <main className="auth-shell">
    <section className="auth-aside">
      <div className="brand"><span className="brand-icon"><Boxes size={22}/></span> WholeSaleFlow</div>
      <div className="hero-copy">
        <span className="eyebrow">WHOLESALE OPERATIONS PLATFORM</span>
        <h1>Move your business forward, <em>one order at a time.</em></h1>
        <p>Keep inventory, purchasing, customers and sales connected in one clear workspace.</p>
      </div>
      <div className="aside-foot"><ShieldCheck size={17}/> Secure role-based workspace</div>
    </section>
    <section className="auth-main">
      <div className="login-card">
        <span className="eyebrow">WELCOME BACK</span>
        <h2>Sign in to your workspace</h2>
        <p className="muted">Use the account credentials provided by your administrator.</p>
        <form onSubmit={signIn}>
          <label>Email address<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com"/></label>
          <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password"/></label>
          {error && <div className="error-box" role="alert">{error}</div>}
          <button className="primary-btn" disabled={busy}>{busy ? "Signing in..." : "Sign in"} <ArrowRight size={17}/></button>
        </form>
        {!isSupabaseConfigured && <p className="setup-note">Setup required: configure Supabase environment variables before signing in.</p>}
        <p className="login-bottom">Need access? Contact your workspace administrator.</p>
      </div>
    </section>
  </main>;
}