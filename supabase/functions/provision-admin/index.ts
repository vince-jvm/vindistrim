import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-provision-secret",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const isStrongPassword = (password: string) =>
  password.length >= 8 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password);

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const provisionSecret = Deno.env.get("ADMIN_PROVISION_SECRET");
  if (!provisionSecret || request.headers.get("x-provision-secret") !== provisionSecret) {
    return json({ error: "Unauthorized" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return json({ error: "Server not configured" }, 500);

  try {
    const { email, password, name } = await request.json();
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const adminPassword = String(password || "");
    const adminName = String(name || "Super Admin").trim() || "Super Admin";

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return json({ error: "A valid email is required" }, 400);
    }
    if (!isStrongPassword(adminPassword)) {
      return json({ error: "Password must be at least 8 characters and include upper, lower and number" }, 400);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: existingUsers, error: listError } = await adminClient.auth.admin.listUsers();
    if (listError) return json({ error: listError.message }, 400);

    const existing = existingUsers.users.find((user) => user.email?.toLowerCase() === normalizedEmail);
    let userId = existing?.id;
    if (existing) {
      const { error } = await adminClient.auth.admin.updateUserById(existing.id, {
        password: adminPassword,
        email_confirm: true,
        user_metadata: { ...existing.user_metadata, name: adminName },
      });
      if (error) return json({ error: error.message }, 400);
    } else {
      const { data, error } = await adminClient.auth.admin.createUser({
        email: normalizedEmail,
        password: adminPassword,
        email_confirm: true,
        user_metadata: { name: adminName },
      });
      if (error || !data.user) return json({ error: error?.message || "Admin creation failed" }, 400);
      userId = data.user.id;
    }

    const { error: profileError } = await adminClient.from("users").upsert({
      id: userId,
      name: adminName,
      email: normalizedEmail,
      role: "admin",
      subscription: "enterprise",
      is_admin: true,
    }, { onConflict: "id" });
    if (profileError) return json({ error: profileError.message }, 400);

    return json({ success: true, user_id: userId, email: normalizedEmail });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected error" }, 500);
  }
});