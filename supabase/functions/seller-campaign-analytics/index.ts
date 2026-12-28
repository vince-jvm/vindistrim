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
    const body = await request.json().catch(() => ({}));
    const campaignId = typeof body.campaign_id === "string" ? body.campaign_id : null;
    let campaignsQuery = db.from("seller_campaigns").select("*").order("created_at", { ascending: false });
    if (campaignId) campaignsQuery = campaignsQuery.eq("id", campaignId);
    const { data: campaigns, error: campaignError } = await campaignsQuery;
    if (campaignError) throw campaignError;
    const reports = [];
    for (const campaign of campaigns || []) {
      const [prospects, messages, events] = await Promise.all([
        db.from("seller_prospects").select("id,status").eq("campaign_id", campaign.id),
        db.from("outreach_messages").select("id,status,channel").eq("campaign_id", campaign.id),
        db.from("seller_acquisition_events").select("event_type,occurred_at").eq("campaign_id", campaign.id),
      ]);
      const prospectRows = prospects.data || [];
      const messageRows = messages.data || [];
      const eventRows = events.data || [];
      const registered = prospectRows.filter((row: any) => ["REGISTERED", "STORE_ACTIVATED", "PRODUCTS_UPLOADED", "FIRST_SALE"].includes(row.status)).length;
      reports.push({
        campaign,
        discovered: prospectRows.length,
        contacted: messageRows.filter((row: any) => ["sent", "delivered", "read", "replied"].includes(row.status)).length,
        delivered: messageRows.filter((row: any) => ["delivered", "read", "replied"].includes(row.status)).length,
        registered,
        interested: prospectRows.filter((row: any) => row.status === "INTERESTED").length,
        conversion_rate: prospectRows.length ? Math.round((registered / prospectRows.length) * 100) : 0,
        events: eventRows,
      });
    }
    return json({ success: true, reports });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Campaign analytics failed" }, 500);
  }
});
