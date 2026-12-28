// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const authHeader = request.headers.get("Authorization");
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!authHeader || !url || !anon || !service) return json({ error: "Server not configured" }, 500);
  const caller = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
  const { data: auth, error: authError } = await caller.auth.getUser();
  if (authError || !auth.user) return json({ error: "Authorization required" }, 401);
  const db = createClient(url, service, { auth: { persistSession: false } });
  const { data: profile } = await db.from("users").select("is_admin,role").eq("id", auth.user.id).maybeSingle();
  if (!profile || (!["true", "t", "1"].includes(String(profile.is_admin).toLowerCase()) && !["admin", "super_admin", "super", "marketing_admin", "marketing_representative"].includes(profile.role))) {
    return json({ error: "Seller acquisition staff access required" }, 403);
  }

  try {
    const { data: sentMessages } = await db.from("outreach_messages")
      .select("id,prospect_id,campaign_id,channel,created_at")
      .eq("status", "sent").limit(500);
    let created = 0;
    for (const message of sentMessages || []) {
      const { data: prospect } = await db.from("seller_prospects").select("id,status,assigned_to,campaign_id,last_contact_at,next_follow_up_at")
        .eq("id", message.prospect_id).maybeSingle();
      if (!prospect || ["REGISTERED","STORE_ACTIVATED","PRODUCTS_UPLOADED","FIRST_SALE","NOT_INTERESTED","OPTED_OUT"].includes(prospect.status)) continue;
      if (prospect.next_follow_up_at && new Date(prospect.next_follow_up_at).getTime() > Date.now()) continue;
      const due = prospect.last_contact_at ? new Date(prospect.last_contact_at) : new Date(message.created_at);
      due.setDate(due.getDate() + 3);
      const { data: existing } = await db.from("seller_acquisition_tasks").select("id")
        .eq("prospect_id", prospect.id).eq("task_type", "follow_up").eq("status", "open").limit(1).maybeSingle();
      if (existing) continue;
      const { error } = await db.from("seller_acquisition_tasks").insert({
        prospect_id: prospect.id,
        campaign_id: prospect.campaign_id || message.campaign_id,
        assigned_to: prospect.assigned_to,
        task_type: "follow_up",
        title: "Follow up with prospect",
        description: `Send a respectful ${message.channel} follow-up. Stop immediately if the recipient opts out or declines.`,
        due_at: due.toISOString(),
        status: "open",
        created_by: auth.user.id,
      });
      if (!error) {
        created++;
        await db.from("seller_prospects").update({ next_follow_up_at: due.toISOString() }).eq("id", prospect.id);
      }
    }
    return json({ success: true, created });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Follow-up worker failed" }, 500);
  }
});
