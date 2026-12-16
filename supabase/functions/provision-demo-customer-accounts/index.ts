import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "npm:@supabase/server";

const handler = withSupabase({ auth: "user" }, async (_req, ctx) => {
  const userId = ctx.userClaims?.sub ?? ctx.userClaims?.id;
  if (!userId) return Response.json({ error: "Authentication required." }, { status: 401 });

  const { data: actor, error: actorError } = await ctx.supabase
    .from("profiles").select("role,is_active").eq("id", userId).maybeSingle();
  if (actorError || actor?.role !== "administrator" || actor?.is_active !== true) {
    return Response.json({ error: "Only an active administrator can provision demo customer accounts." }, { status: 403 });
  }

  const admin = ctx.supabaseAdmin;
  const { data: customers, error: customerError } = await admin
    .from("customers").select("id,name,email,is_active")
    .ilike("email", "%@example.demo").order("name");
  if (customerError) return Response.json({ error: customerError.message }, { status: 500 });

  const demoPassword = "CustomerDemo!2026";
  const results: any[] = [];
  const allUsers: any[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    allUsers.push(...data.users);
    if (data.users.length < 1000) break;
  }

  for (const customer of customers ?? []) {
    if (!customer.email) continue;
    const existing = allUsers.find((u: any) => u.email?.toLowerCase() === customer.email.toLowerCase());
    let authUser: any;
    if (existing) {
      if (existing.app_metadata?.demo_customer_account !== true) {
        results.push({ email: customer.email, status: "conflict", message: "Existing non-demo account left unchanged." });
        continue;
      }
      const { data, error } = await admin.auth.admin.updateUserById(existing.id, {
        password: demoPassword, email_confirm: true,
        app_metadata: { ...existing.app_metadata, demo_customer_account: true }
      });
      if (error) { results.push({ email: customer.email, status: "error", message: error.message }); continue; }
      authUser = data.user;
    } else {
      const { data, error } = await admin.auth.admin.createUser({
        email: customer.email, password: demoPassword, email_confirm: true,
        user_metadata: { full_name: customer.name },
        app_metadata: { demo_customer_account: true }
      });
      if (error) { results.push({ email: customer.email, status: "error", message: error.message }); continue; }
      authUser = data.user;
    }

    const { error: profileError } = await admin.from("profiles").upsert({
      id: authUser.id, full_name: customer.name, email: customer.email,
      role: "customer", customer_id: customer.id, is_active: customer.is_active === true
    }, { onConflict: "id" });
    if (profileError) { results.push({ email: customer.email, status: "error", message: profileError.message }); continue; }
    results.push({ email: customer.email, customer: customer.name, status: existing ? "updated" : "created", active: customer.is_active === true });
  }
  return Response.json({ success: results.every((r) => r.status === "created" || r.status === "updated"), total: results.length, results });
});

Deno.serve((req) => handler(req));
