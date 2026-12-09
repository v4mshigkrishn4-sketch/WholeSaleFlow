import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Authentication required" }, 401);
    const token = authHeader.slice("Bearer ".length);
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) return json({ error: "Server authentication is not configured" }, 500);

    const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Invalid or expired session" }, 401);

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: actor, error: actorError } = await admin
      .from("profiles").select("role,is_active").eq("id", authData.user.id).maybeSingle();
    if (actorError || !actor?.is_active || actor.role !== "administrator") {
      return json({ error: "Only an active administrator can create customer logins" }, 403);
    }

    const body = await req.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const fullName = String(body.full_name ?? "").trim();
    const customerId = String(body.customer_id ?? "").trim();
    if (!email || !email.includes("@") || password.length < 8 || !fullName || !customerId) {
      return json({ error: "Enter a valid email, a password of at least 8 characters, full name and customer account" }, 400);
    }

    const { data: customer, error: customerError } = await admin
      .from("customers").select("id").eq("id", customerId).maybeSingle();
    if (customerError || !customer) return json({ error: "The selected customer record does not exist" }, 400);

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (createError || !created.user) return json({ error: createError?.message ?? "Unable to create Auth user" }, 400);

    const { error: profileError } = await admin.from("profiles").update({
      full_name: fullName,
      role: "customer",
      customer_id: customerId,
      is_active: true,
    }).eq("id", created.user.id);
    if (profileError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return json({ error: "User was rolled back because the customer profile could not be linked" }, 500);
    }

    return json({ success: true, user_id: created.user.id, email, role: "customer" }, 201);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected server error" }, 500);
  }
});
