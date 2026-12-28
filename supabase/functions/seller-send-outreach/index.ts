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
    const body = await request.json();
    const messageId = String(body.message_id || "");
    if (!messageId) return json({ error: "message_id is required" }, 400);
    const { data: message, error: messageError } = await db.from("outreach_messages").select("*").eq("id", messageId).maybeSingle();
    if (messageError || !message) return json({ error: "Outreach message not found" }, 404);
    if (message.status !== "approved") return json({ error: "Message must be approved before sending" }, 409);

    const { data: prospect, error: prospectError } = await db.from("seller_prospects").select("*").eq("id", message.prospect_id).maybeSingle();
    if (prospectError || !prospect) return json({ error: "Prospect not found" }, 404);
    if (["OPTED_OUT", "NOT_INTERESTED"].includes(prospect.status)) return json({ error: "Prospect is opted out or not interested" }, 409);

    const { data: consents } = await db.from("outreach_consents")
      .select("*").eq("prospect_id", prospect.id).eq("channel", message.channel).order("recorded_at", { ascending: false }).limit(1);
    const consent = consents?.[0];
    if (!consent?.consented) return json({ error: "No valid consent recorded for this channel" }, 409);
    if (consent.expires_at && new Date(consent.expires_at).getTime() <= Date.now()) return json({ error: "Channel consent has expired" }, 409);

    const recipient =
      message.channel === "email" ? prospect.email :
      message.channel === "whatsapp" ? (prospect.whatsapp || prospect.phone) :
      message.channel === "sms" ? prospect.phone : null;
    if (!recipient) return json({ error: `No public ${message.channel} recipient is available` }, 409);

    let providerMessageId: string | null = null;
    const channel = message.channel;
    if (channel === "email") {
      const endpoint = Deno.env.get("EMAIL_PROVIDER_API_URL");
      const token = Deno.env.get("EMAIL_PROVIDER_API_KEY");
      if (!endpoint || !token) return json({ error: "Email provider is not configured" }, 503);
      const providerResponse = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ to: recipient, subject: message.subject || "VindiStream merchant partnership", text: message.body }),
      });
      if (!providerResponse.ok) throw new Error(`Email provider returned HTTP ${providerResponse.status}`);
      const providerPayload = await providerResponse.json().catch(() => ({}));
      providerMessageId = String(providerPayload.id || providerPayload.message_id || "");
    } else if (channel === "whatsapp" || channel === "sms") {
      const endpoint = Deno.env.get(channel === "whatsapp" ? "WHATSAPP_PROVIDER_API_URL" : "SMS_PROVIDER_API_URL");
      const token = Deno.env.get(channel === "whatsapp" ? "WHATSAPP_PROVIDER_API_KEY" : "SMS_PROVIDER_API_KEY");
      if (!endpoint || !token) return json({ error: `${channel} provider is not configured` }, 503);
      const providerResponse = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ to: recipient, message: message.body }),
      });
      if (!providerResponse.ok) throw new Error(`${channel} provider returned HTTP ${providerResponse.status}`);
      const providerPayload = await providerResponse.json().catch(() => ({}));
      providerMessageId = String(providerPayload.id || providerPayload.message_id || "");
    } else {
      return json({ error: "Facebook and Instagram delivery must use an approved provider integration" }, 501);
    }

    await db.from("outreach_messages").update({
      status: "sent",
      provider: channel,
      provider_message_id: providerMessageId || null,
      updated_at: new Date().toISOString(),
    }).eq("id", messageId);
    await db.from("seller_prospects").update({
      status: prospect.status === "REGISTERED" ? prospect.status : "CONTACTED",
      last_contact_at: new Date().toISOString(),
    }).eq("id", prospect.id);
    await db.from("outreach_events").insert({
      prospect_id: prospect.id,
      message_id: messageId,
      event_type: "sent",
      provider: channel,
      provider_event_id: providerMessageId || null,
      payload: { recipient_masked: recipient.replace(/(.{2}).*(.{2})/, "$1***$2") },
    });
    return json({ success: true, sent: true, provider_message_id: providerMessageId });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Outreach failed" }, 500);
  }
});
