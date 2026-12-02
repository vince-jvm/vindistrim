import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type AdminAction = "reset_password" | "delete_user";

interface AdminUserManagementRequest {
  action: AdminAction;
  admin_id: string;
  target_user_id: string;
  new_password?: string;
}

const isStrongPassword = (password: string) => {
  if (password.length < 8) return false;
  if (!/[A-Z]/.test(password)) return false;
  if (!/[a-z]/.test(password)) return false;
  if (!/[0-9]/.test(password)) return false;
  return true;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ success: false, error: "Server not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const payload: AdminUserManagementRequest = await req.json();

    if (!payload?.action || !payload?.admin_id || !payload?.target_user_id) {
      return new Response(
        JSON.stringify({ success: false, error: "Missing action, admin_id or target_user_id" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { data: adminRow, error: adminRowError } = await adminClient
      .from("users")
      .select("id, is_admin, role")
      .eq("id", payload.admin_id)
      .maybeSingle();

    if (adminRowError || !adminRow || (adminRow.is_admin !== true && adminRow.role !== "admin")) {
      return new Response(
        JSON.stringify({ success: false, error: "Unauthorized admin action" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (payload.action === "reset_password") {
      if (!payload.new_password) {
        return new Response(
          JSON.stringify({ success: false, error: "new_password is required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      if (!isStrongPassword(payload.new_password)) {
        return new Response(
          JSON.stringify({ success: false, error: "Password must be at least 8 chars and include upper, lower and number." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const { error: resetError } = await adminClient.auth.admin.updateUserById(payload.target_user_id, {
        password: payload.new_password,
      });

      if (resetError) {
        return new Response(
          JSON.stringify({ success: false, error: resetError.message }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({ success: true, message: "Password updated" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (payload.action === "delete_user") {
      if (payload.admin_id === payload.target_user_id) {
        return new Response(
          JSON.stringify({ success: false, error: "Admin cannot delete their own account from this endpoint." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      try {
        // Cascade delete all related records
        // 1. Delete TV channels
        await adminClient.from("tv_channels").delete().eq("user_id", payload.target_user_id);
        
        // 2. Get all classes and delete related records
        const { data: classes } = await adminClient
          .from("classes")
          .select("id")
          .eq("created_by", payload.target_user_id);
        
        if (classes && classes.length > 0) {
          const classIds = classes.map(c => c.id);
          // Delete class members
          await adminClient.from("class_members").delete().in("class_id", classIds);
          // Delete classes
          await adminClient.from("classes").delete().in("id", classIds);
        }

        // 3. Get all schools and delete related records
        const { data: schools } = await adminClient
          .from("schools")
          .select("id")
          .eq("admin_id", payload.target_user_id);
        
        if (schools && schools.length > 0) {
          const schoolIds = schools.map(s => s.id);
          await adminClient.from("schools").delete().in("id", schoolIds);
        }

        // 4. Delete student records
        await adminClient.from("students").delete().eq("user_id", payload.target_user_id);

        // 5. Delete stores and related records
        const { data: stores } = await adminClient
          .from("stores")
          .select("id")
          .eq("user_id", payload.target_user_id);
        
        if (stores && stores.length > 0) {
          const storeIds = stores.map(s => s.id);
          // Delete orders
          await adminClient.from("orders").delete().in("store_id", storeIds);
          // Delete store policies
          await adminClient.from("store_policies").delete().in("store_id", storeIds);
          // Delete stores
          await adminClient.from("stores").delete().in("id", storeIds);
        }

        // 6. Delete user auth account
        const { error: deleteError } = await adminClient.auth.admin.deleteUser(payload.target_user_id);

        if (deleteError) {
          return new Response(
            JSON.stringify({ success: false, error: deleteError.message }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }

        return new Response(
          JSON.stringify({ success: true, message: "User and all related data deleted successfully" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      } catch (cascadeError: any) {
        console.error("Cascade delete error:", cascadeError);
        return new Response(
          JSON.stringify({ success: false, error: "Error during cascade deletion: " + cascadeError.message }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
    }

    return new Response(
      JSON.stringify({ success: false, error: "Unsupported action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: (err as Error).message || "Unexpected server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
