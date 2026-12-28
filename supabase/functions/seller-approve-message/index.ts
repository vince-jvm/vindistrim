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
  if (!profile || (!["true", "t", "1"].includes(String(profile.is_admin).toLowerCase()) && !["admin", "super_admin", "super", "marketing_admin"].includes(profile.role))) {
    return json({ error: "Marketing administrator access required" }, 403);
  }

  try {
    const body = await request.json();
    const messageId = String(body.message_id || "");
    if (!messageId) return json({ error: "message_id is required" }, 400);
    const bodyText = typeof body.body === "string" ? body.body.trim().slice(0, 5000) : null;
    const update: Record<string, unknown> = {
      status: "approved",
      approved_by: auth.user.id,
      approved_at: new Date().toISOString(),
    };
    if (bodyText) update.body = bodyText;
    if (typeof body.scheduled_at === "string") {
      const scheduled = new Date(body.scheduled_at);
      if (Number.isNaN(scheduled.getTime())) return json({ error: "scheduled_at is invalid" }, 400);
      update.scheduled_at = scheduled.toISOString();
    }
    const { data, error } = await db.from("outreach_messages").update(update).eq("id", messageId).select("*").single();
    if (error) throw error;
    await db.from("seller_acquisition_events").insert({
      prospect_id: data.prospect_id,
      campaign_id: data.campaign_id,
      event_type: "OUTREACH_APPROVED",
      actor_id: auth.user.id,
      metadata: { message_id: messageId, channel: data.channel },
    });
    return json({ success: true, message: data });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Approval failed" }, 500);
  }
});
