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
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return json({ error: "Server not configured" }, 500);

  const authHeader = request.headers.get("Authorization");
  const caller = createClient(url, anon, { global: authHeader ? { headers: { Authorization: authHeader } } : undefined, auth: { persistSession: false } });
  let merchantUserId: string | null = null;
  if (authHeader) {
    const { data: auth, error } = await caller.auth.getUser();
    if (error || !auth.user) return json({ error: "Authorization required" }, 401);
    merchantUserId = auth.user.id;
  }

  try {
    const body = await request.json();
    const referralToken = String(body.referral_token || "").trim();
    if (!referralToken) return json({ error: "referral_token is required" }, 400);
    if (!merchantUserId) return json({ error: "Authenticated merchant account is required" }, 401);
    const db = createClient(url, service, { auth: { persistSession: false } });
    const { data: prospect, error: prospectError } = await db.from("seller_prospects").select("*").eq("referral_token", referralToken).maybeSingle();
    if (prospectError || !prospect) return json({ error: "Referral token is invalid or unknown" }, 404);
    if (prospect.merchant_user_id && prospect.merchant_user_id !== merchantUserId) {
      return json({ error: "Referral has already been attributed to another account" }, 409);
    }

    const existingStore = await db.from("stores").select("id,is_active").eq("user_id", merchantUserId).limit(1).maybeSingle();
    const eventType = existingStore.data?.is_active ? "STORE_ACTIVATED" : "REGISTERED";
    const nextStatus = existingStore.data?.is_active ? "STORE_ACTIVATED" : "REGISTERED";
    await db.from("seller_prospects").update({
      merchant_user_id: merchantUserId,
      store_id: existingStore.data?.id || null,
      status: nextStatus,
    }).eq("id", prospect.id);
    await db.from("seller_acquisition_events").insert({
      prospect_id: prospect.id,
      merchant_user_id: merchantUserId,
      store_id: existingStore.data?.id || null,
      campaign_id: prospect.campaign_id,
      actor_id: merchantUserId,
      event_type: eventType,
      metadata: { referral_token_masked: `${referralToken.slice(0, 6)}***` },
    });

    return json({ success: true, prospect_id: prospect.id, status: nextStatus, campaign_id: prospect.campaign_id });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Conversion sync failed" }, 500);
  }
});
