import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push";

interface FirebaseServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

interface NotificationEvent {
  id: string;
  event_type: string;
  event_category: string;
  resource_type: string | null;
  resource_id: string | null;
  title: string;
  message: string;
  action_url: string | null;
  image_url: string | null;
  metadata: Record<string, unknown>;
}

interface NotificationQueueItem {
  id: string;
  event_id: string;
  recipient_id: string;
  channel: "in_app" | "android_push" | "web_push" | "whatsapp" | "facebook_page" | "messenger";
  payload: Record<string, unknown>;
  attempts: number;
}

interface StoreCampaign {
  id: string;
  store_id: string;
  campaign_name: string;
  campaign_type: string;
  title: string;
  message: string;
  resource_id: string | null;
  selected_channels: string[];
  created_by: string;
}

interface DeliveryResult {
  status: "sent" | "skipped";
  providerMessageId?: string;
  reason?: string;
}

class DeliveryError extends Error {
  retryable: boolean;

  constructor(message: string, retryable: boolean) {
    super(message);
    this.retryable = retryable;
  }
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function base64UrlEncode(value: Uint8Array): string {
  let binary = "";
  value.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function getFirebaseAccessToken(account: FirebaseServiceAccount): Promise<string> {
  const keyContents = account.private_key
    .replace(/\\n/g, "\n")
    .replace("-----BEGIN PRIVATE KEY-----", "")
    .replace("-----END PRIVATE KEY-----", "")
    .replace(/\s/g, "");
  const keyBytes = Uint8Array.from(atob(keyContents), (character) => character.charCodeAt(0));
  const signingKey = await crypto.subtle.importKey(
    "pkcs8",
    keyBytes,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const now = Math.floor(Date.now() / 1000);
  const encoder = new TextEncoder();
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claims = base64UrlEncode(encoder.encode(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })));
  const unsignedToken = `${header}.${claims}`;
  const signature = new Uint8Array(await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    signingKey,
    encoder.encode(unsignedToken),
  ));
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsignedToken}.${base64UrlEncode(signature)}`,
    }),
  });
  const result = await response.json();
  if (!response.ok || typeof result.access_token !== "string") {
    throw new DeliveryError("Firebase authentication failed.", response.status >= 500 || response.status === 429);
  }
  return result.access_token;
}

async function sendFcmMessage(
  accessToken: string,
  projectId: string,
  token: string,
  message: Record<string, unknown>,
): Promise<{ id: string | null; stale: boolean }> {
  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message: { ...message, token } }),
    },
  );
  const payload = await response.json().catch(() => ({}));
  if (response.ok) return { id: typeof payload.name === "string" ? payload.name : null, stale: false };
  const errorCode = payload.error?.details?.find(
    (detail: { errorCode?: string }) => detail.errorCode === "UNREGISTERED",
  )?.errorCode;
  if (response.status === 404 || errorCode === "UNREGISTERED") return { id: null, stale: true };
  throw new DeliveryError(
    `Firebase returned HTTP ${response.status}.`,
    response.status === 429 || response.status >= 500,
  );
}

function getNotificationPayload(item: NotificationQueueItem, event: NotificationEvent) {
  const payload = item.payload || {};
  return {
    title: typeof payload.title === "string" ? payload.title : event.title,
    body: typeof payload.body === "string" ? payload.body : event.message,
    url: typeof payload.url === "string" ? payload.url : event.action_url || "/",
    image: typeof payload.image === "string" ? payload.image : event.image_url,
    tag: typeof payload.tag === "string" ? payload.tag : event.id,
  };
}

async function sendAndroidPush(
  db: ReturnType<typeof createClient>,
  item: NotificationQueueItem,
  event: NotificationEvent,
  accessTokenCache: { value: string | null },
): Promise<DeliveryResult> {
  const { data: devices, error } = await db
    .from("mobile_push_tokens")
    .select("token")
    .eq("user_id", item.recipient_id);
  if (error) throw new DeliveryError("Could not load registered mobile devices.", true);
  const tokens = [...new Set((devices || []).map((device: { token: string }) => device.token))];
  if (tokens.length === 0) return { status: "skipped", reason: "No registered mobile devices." };

  const accountJson = Deno.env.get("FCM_SERVICE_ACCOUNT_JSON");
  if (!accountJson) throw new DeliveryError("FCM service account is not configured.", false);
  let account: FirebaseServiceAccount;
  try {
    account = JSON.parse(accountJson) as FirebaseServiceAccount;
  } catch {
    throw new DeliveryError("FCM service account JSON is invalid.", false);
  }
  if (!account.project_id || !account.client_email || !account.private_key) {
    throw new DeliveryError("FCM service account is missing required fields.", false);
  }
  if (!accessTokenCache.value) accessTokenCache.value = await getFirebaseAccessToken(account);

  const content = getNotificationPayload(item, event);
  const staleTokens: string[] = [];
  let successfulDeliveries = 0;
  let providerMessageId: string | undefined;
  let firstFailure: DeliveryError | null = null;
  const roomCode = typeof event.metadata?.room_code === "string" ? event.metadata.room_code : "";
  const roomTab = typeof event.metadata?.tab === "string" ? event.metadata.tab : "";
  const isIncomingCall = event.event_type === "CHAT_ROOM_INCOMING_CALL";
  for (let index = 0; index < tokens.length; index += 25) {
    const batch = tokens.slice(index, index + 25);
    const batchResults = await Promise.all(batch.map(async (token) => {
      try {
        return await sendFcmMessage(accessTokenCache.value!, account.project_id, token, {
          notification: { title: content.title, body: content.body },
          data: {
            url: content.url,
            eventId: event.id,
            eventType: event.event_type,
            eventCategory: event.event_category,
            ...(roomCode ? { roomCode } : {}),
            ...(roomTab ? { tab: roomTab } : {}),
          },
          android: {
            priority: "HIGH",
            ...(isIncomingCall
              ? { notification: { channel_id: "vindi_calls", sound: "default" } }
              : {}),
          },
          apns: { payload: { aps: { sound: "default" } } },
        });
      } catch (error) {
        if (error instanceof DeliveryError) {
          firstFailure ||= error;
        } else {
          console.error("FCM device delivery failed:", error);
          firstFailure ||= new DeliveryError("FCM device delivery failed.", true);
        }
        return null;
      }
    }));
    batchResults.forEach((result, batchIndex) => {
      if (!result) return;
      if (result.id) {
        successfulDeliveries += 1;
        providerMessageId ||= result.id;
      }
      if (result.stale) staleTokens.push(batch[batchIndex]);
    });
  }
  if (staleTokens.length > 0) {
    const { error: deleteError } = await db.from("mobile_push_tokens").delete().in("token", staleTokens);
    if (deleteError) console.error("Could not remove expired FCM tokens:", deleteError);
  }
  if (successfulDeliveries === 0) {
    if (firstFailure) throw firstFailure;
    return { status: "skipped", reason: "No active mobile device accepted the notification." };
  }
  return { status: "sent", providerMessageId };
}

async function sendWebPush(
  db: ReturnType<typeof createClient>,
  item: NotificationQueueItem,
  event: NotificationEvent,
): Promise<DeliveryResult> {
  const { data: subscriptions, error } = await db
    .from("push_subscriptions")
    .select("endpoint,p256dh,auth")
    .eq("user_id", item.recipient_id);
  if (error) throw new DeliveryError("Could not load browser subscriptions.", true);
  if (!subscriptions?.length) return { status: "skipped", reason: "No registered browser subscriptions." };

  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") || "";
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY") || "";
  const subject = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@vindistream.com";
  if (!publicKey || !privateKey) throw new DeliveryError("VAPID keys are not configured.", false);
  webpush.setVapidDetails(subject, publicKey, privateKey);

  const content = getNotificationPayload(item, event);
  const expiredEndpoints: string[] = [];
  let sent = 0;
  let providerMessageId: string | undefined;
  let firstFailure: DeliveryError | null = null;
  for (const subscription of subscriptions) {
    try {
      const response = await webpush.sendNotification(
        { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
        JSON.stringify({
          title: content.title,
          body: content.body,
          url: content.url,
          icon: "/vindi-logo.svg",
          image: content.image || undefined,
          tag: content.tag,
          eventType: event.event_type,
          eventId: event.id,
        }),
      );
      sent += 1;
      providerMessageId ||= response.headers?.["location"];
    } catch (error) {
      const status = Number((error as { statusCode?: number }).statusCode || 0);
      if (status === 404 || status === 410) {
        expiredEndpoints.push(subscription.endpoint);
      } else if (status === 429 || status >= 500 || status === 0) {
        firstFailure ||= new DeliveryError("A browser push provider request failed.", true);
      } else {
        console.error("Web push subscription rejected:", status);
        firstFailure ||= new DeliveryError(`Browser push returned HTTP ${status}.`, false);
      }
    }
  }
  if (expiredEndpoints.length > 0) {
    const { error: deleteError } = await db.from("push_subscriptions").delete().in("endpoint", expiredEndpoints);
    if (deleteError) console.error("Could not remove expired browser subscriptions:", deleteError);
  }
  if (sent === 0 && firstFailure) throw firstFailure;
  if (sent === 0) return { status: "skipped", reason: "No active browser subscription accepted the notification." };
  return { status: "sent", providerMessageId };
}

async function sendWhatsApp(
  db: ReturnType<typeof createClient>,
  item: NotificationQueueItem,
  event: NotificationEvent,
): Promise<DeliveryResult> {
  const { data: consent, error } = await db
    .from("whatsapp_consents")
    .select("phone_number,consent_status,categories,verified_at")
    .eq("user_id", item.recipient_id)
    .maybeSingle();
  if (error) throw new DeliveryError("Could not check WhatsApp consent.", true);
  if (
    !consent ||
    consent.consent_status !== "active" ||
    !consent.verified_at ||
    !consent.categories?.includes(event.event_category)
  ) {
    return { status: "skipped", reason: "Recipient has not verified and consented to this WhatsApp category." };
  }

  const token = Deno.env.get("WHATSAPP_ACCESS_TOKEN") || "";
  const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID") || "";
  const templateName = Deno.env.get("WHATSAPP_NOTIFICATION_TEMPLATE_NAME") || "";
  const graphVersion = Deno.env.get("WHATSAPP_GRAPH_API_VERSION") || "v21.0";
  const language = Deno.env.get("WHATSAPP_TEMPLATE_LANGUAGE") || "en";
  if (!token || !phoneNumberId || !templateName) {
    throw new DeliveryError("WhatsApp access token, phone number ID, and approved template name are required.", false);
  }

  const recipient = String(consent.phone_number).replace(/\D/g, "");
  if (recipient.length < 8 || recipient.length > 15) {
    throw new DeliveryError("The verified WhatsApp number is invalid.", false);
  }
  const content = getNotificationPayload(item, event);
  const response = await fetch(
    `https://graph.facebook.com/${encodeURIComponent(graphVersion)}/${encodeURIComponent(phoneNumberId)}/messages`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: recipient,
        type: "template",
        template: {
          name: templateName,
          language: { code: language },
          components: [{
            type: "body",
            parameters: [{ type: "text", text: `${content.title}: ${content.body}`.slice(0, 1024) }],
          }],
        },
      }),
    },
  );
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const retryable = response.status === 429 || response.status >= 500;
    throw new DeliveryError(`WhatsApp returned HTTP ${response.status}.`, retryable);
  }
  return {
    status: "sent",
    providerMessageId: typeof result.messages?.[0]?.id === "string" ? result.messages[0].id : undefined,
  };
}

async function enqueueDueStoreCampaigns(
  db: ReturnType<typeof createClient>,
): Promise<{ processed: number; failed: number }> {
  const { data: campaigns, error: claimError } = await db.rpc("claim_due_store_campaigns", { p_limit: 10 });
  if (claimError) throw new DeliveryError("Could not claim scheduled store campaigns.", true);

  const preferenceByType: Record<string, string> = {
    new_product: "new_arrivals",
    special_offer: "special_offers",
    flash_sale: "flash_sales",
    combo: "combos",
    back_in_stock: "back_in_stock",
    price_drop: "price_drops",
    announcement: "announcements",
  };
  let processed = 0;
  let failed = 0;

  for (const campaign of (campaigns || []) as StoreCampaign[]) {
    try {
      const { data: settings, error: settingsError } = await db
        .from("store_marketing_settings")
        .select("marketing_enabled")
        .eq("store_id", campaign.store_id)
        .maybeSingle();
      if (settingsError) throw settingsError;
      if (!settings?.marketing_enabled) {
        const { error } = await db.from("store_campaigns")
          .update({ status: "paused", updated_at: new Date().toISOString() })
          .eq("id", campaign.id);
        if (error) throw error;
        processed += 1;
        continue;
      }

      const preferenceField = preferenceByType[campaign.campaign_type];
      if (!preferenceField) throw new Error("Unsupported store campaign type.");
      const { data: subscriptions, error: subscriptionsError } = await db
        .from("store_customer_subscriptions")
        .select("user_id,new_arrivals,special_offers,flash_sales,combos,back_in_stock,price_drops,announcements")
        .eq("store_id", campaign.store_id)
        .eq("subscribed", true);
      if (subscriptionsError) throw subscriptionsError;

      const recipients = (subscriptions || []).filter(
        (subscription: Record<string, unknown>) => subscription[preferenceField] === true,
      );
      const channels = [...new Set(campaign.selected_channels || [])];
      const deliveries = recipients.flatMap((subscription: { user_id: string }) =>
        channels.map((channel) => ({
          recipient_id: subscription.user_id,
          channel,
          payload: {
            title: campaign.title,
            body: campaign.message,
            url: campaign.resource_id
              ? `/?view=estore&product=${encodeURIComponent(campaign.resource_id)}`
              : "/?view=estore",
          },
        })),
      );
      const eventType = `STORE_CAMPAIGN_${campaign.campaign_type.toUpperCase()}`;
      const actionUrl = campaign.resource_id
        ? `/?view=estore&product=${encodeURIComponent(campaign.resource_id)}`
        : "/?view=estore";
      const chunkSize = 4000;
      const batches = deliveries.length > 0
        ? Array.from({ length: Math.ceil(deliveries.length / chunkSize) }, (_, index) =>
          deliveries.slice(index * chunkSize, (index + 1) * chunkSize))
        : [[]];
      let eventId: string | null = null;

      for (const batch of batches) {
        const { data, error } = await db.rpc("enqueue_notification_event", {
          p_event_type: eventType,
          p_idempotency_key: `store_campaign:${campaign.id}`,
          p_actor_id: campaign.created_by,
          p_resource_type: "store_campaign",
          p_resource_id: campaign.id,
          p_title: campaign.title,
          p_message: campaign.message,
          p_action_url: actionUrl,
          p_image_url: null,
          p_metadata: {
            campaign_id: campaign.id,
            campaign_type: campaign.campaign_type,
            store_id: campaign.store_id,
          },
          p_deliveries: batch,
        });
        if (error) throw error;
        const queuedEvent = Array.isArray(data) ? data[0]?.event_id : null;
        if (typeof queuedEvent === "string") eventId = queuedEvent;
      }

      if (!eventId) throw new Error("The campaign notification event was not created.");
      const { error: campaignError } = await db.from("store_campaigns")
        .update({
          status: deliveries.length > 0 ? "active" : "completed",
          updated_at: new Date().toISOString(),
        })
        .eq("id", campaign.id);
      if (campaignError) throw campaignError;
      if (deliveries.length === 0) {
        const { error } = await db.from("notification_events")
          .update({ status: "completed", updated_at: new Date().toISOString() })
          .eq("id", eventId);
        if (error) throw error;
      }
      processed += 1;
    } catch (error) {
      console.error(`Store campaign ${campaign.id} could not be queued:`, error);
      const { error: updateError } = await db.from("store_campaigns")
        .update({ status: "failed", updated_at: new Date().toISOString() })
        .eq("id", campaign.id);
      if (updateError) console.error("Could not mark store campaign failed:", updateError);
      failed += 1;
    }
  }

  return { processed, failed };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Notification worker environment is not configured." }, 500);
  }
  const authorization = request.headers.get("Authorization");
  let recipientId: string | null = null;
  if (authorization !== `Bearer ${serviceRoleKey}`) {
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!anonKey || !authorization) {
      return jsonResponse({ error: "Authentication is required." }, 401);
    }
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return jsonResponse({ error: "Authentication is required." }, 401);
    recipientId = user.id;
  }

  const db = createClient(supabaseUrl, serviceRoleKey);
  const body = await request.json().catch(() => ({}));
  const requestedLimit = Number(body?.limit);
  const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(Math.floor(requestedLimit), 1), 200) : 100;
  const requestedEventId = typeof body?.eventId === "string" ? body.eventId : null;
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (requestedEventId && !uuidPattern.test(requestedEventId)) {
    return jsonResponse({ error: "A valid notification event is required." }, 400);
  }
  let campaignSummary = { processed: 0, failed: 0 };
  if (!recipientId && !requestedEventId && body?.processCampaigns !== false) {
    try {
      campaignSummary = await enqueueDueStoreCampaigns(db);
    } catch (error) {
      console.error("Could not process scheduled store campaigns:", error);
      return jsonResponse({ error: "Could not process scheduled store campaigns." }, 500);
    }
  }
  const { data: items, error: claimError } = await db.rpc("claim_notification_deliveries", {
    p_limit: limit,
    p_recipient_id: recipientId,
    p_event_id: requestedEventId,
  });
  if (claimError) {
    console.error("Could not claim notification deliveries:", claimError);
    return jsonResponse({ error: "Could not claim queued notifications." }, 500);
  }
  if (!items?.length) {
    return jsonResponse({
      processed: 0,
      sent: 0,
      skipped: 0,
      failed: 0,
      campaignsProcessed: campaignSummary.processed,
      campaignsFailed: campaignSummary.failed,
    });
  }

  const queueItems = items as NotificationQueueItem[];
  const eventIds = [...new Set(queueItems.map((item) => item.event_id))];
  const recipientIds = [...new Set(queueItems.map((item) => item.recipient_id))];
  const { data: events, error: eventsError } = await db
    .from("notification_events")
    .select("id,event_type,event_category,resource_type,resource_id,title,message,action_url,image_url,metadata")
    .in("id", eventIds);
  if (eventsError) {
    console.error("Could not load notification events:", eventsError);
    return jsonResponse({ error: "Could not load notification event data." }, 500);
  }
  const eventsById = new Map((events || []).map((event: NotificationEvent) => [event.id, event]));
  const { data: preferences, error: preferencesError } = await db
    .from("notification_channel_preferences")
    .select("user_id,event_category,channel,enabled")
    .in("user_id", recipientIds)
    .in("event_category", [...new Set((events || []).map((event: NotificationEvent) => event.event_category))]);
  if (preferencesError) {
    console.error("Could not load notification preferences:", preferencesError);
    return jsonResponse({ error: "Could not load recipient notification preferences." }, 500);
  }
  const disabled = new Set((preferences || [])
    .filter((preference: { enabled: boolean }) => !preference.enabled)
    .map((preference: { user_id: string; event_category: string; channel: string }) =>
      `${preference.user_id}:${preference.event_category}:${preference.channel}`));
  const firebaseAccessToken = { value: null as string | null };
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const item of queueItems) {
    const event = eventsById.get(item.event_id);
    let result: DeliveryResult | null = null;
    let failure: DeliveryError | null = null;
    try {
      if (!event) throw new DeliveryError("Notification event no longer exists.", false);
      const preferenceKey = `${item.recipient_id}:${event.event_category}:${item.channel}`;
      if (disabled.has(preferenceKey)) {
        result = { status: "skipped", reason: "Recipient disabled this notification channel." };
      } else if (item.channel === "in_app") {
        const content = getNotificationPayload(item, event);
        const { error } = await db.from("notifications").upsert({
          event_id: event.id,
          user_id: item.recipient_id,
          type: event.event_type.slice(0, 50),
          event_type: event.event_type,
          title: content.title,
          body: content.body,
          message: content.body,
          resource_type: event.resource_type,
          resource_id: event.resource_id,
          action_url: content.url,
          image_url: content.image,
          metadata: event.metadata || {},
          is_read: false,
        }, { onConflict: "event_id,user_id", ignoreDuplicates: true });
        if (error) throw new DeliveryError("Could not create in-app notification.", true);
        result = { status: "sent" };
      } else if (item.channel === "android_push") {
        result = await sendAndroidPush(db, item, event, firebaseAccessToken);
      } else if (item.channel === "web_push") {
        result = await sendWebPush(db, item, event);
      } else if (item.channel === "whatsapp") {
        result = await sendWhatsApp(db, item, event);
      } else {
        result = {
          status: "skipped",
          reason: item.channel === "facebook_page"
            ? "Facebook Page publishing is managed through the existing approved Meta publishing flow."
            : "Messenger delivery requires an approved recipient consent and integration.",
        };
      }
    } catch (error) {
      failure = error instanceof DeliveryError
        ? error
        : new DeliveryError(error instanceof Error ? error.message : "Notification delivery failed.", true);
    }

    if (result) {
      const { error: updateError } = await db.from("notification_queue").update({
        status: result.status === "sent" ? "sent" : "cancelled",
        processed_at: new Date().toISOString(),
        provider_message_id: result.providerMessageId || null,
        last_error: result.reason || null,
        updated_at: new Date().toISOString(),
      }).eq("id", item.id);
      if (updateError) console.error("Could not update notification queue item:", updateError);

      const { error: logError } = await db.from("notification_delivery_logs").insert({
        queue_id: item.id,
        recipient_id: item.recipient_id,
        channel: item.channel,
        attempt: item.attempts,
        status: result.status,
        provider_message_id: result.providerMessageId || null,
        error_message: result.reason || null,
      });
      if (logError) console.error("Could not log notification delivery:", logError);
      const campaignId = typeof event.metadata?.campaign_id === "string" ? event.metadata.campaign_id : null;
      if (campaignId && !logError) {
        const { error: analyticsError } = await db.rpc("record_store_campaign_delivery", {
          p_campaign_id: campaignId,
          p_channel: item.channel,
          p_status: result.status,
        });
        if (analyticsError) console.error("Could not update store campaign analytics:", analyticsError);
      }
      if (result.status === "sent") sent += 1;
      else skipped += 1;
    } else {
      const errorMessage = failure?.message || "Notification delivery failed.";
      const canRetry = !!failure?.retryable && item.attempts < 8;
      const retryDelaySeconds = Math.min(60 * (2 ** Math.max(item.attempts - 1, 0)), 86400);
      const { error: updateError } = await db.from("notification_queue").update({
        status: canRetry ? "pending" : "failed",
        next_attempt_at: canRetry
          ? new Date(Date.now() + retryDelaySeconds * 1000).toISOString()
          : new Date().toISOString(),
        processed_at: canRetry ? null : new Date().toISOString(),
        last_error: errorMessage.slice(0, 1000),
        updated_at: new Date().toISOString(),
      }).eq("id", item.id);
      if (updateError) console.error("Could not update failed notification:", updateError);

      const { error: logError } = await db.from("notification_delivery_logs").insert({
        queue_id: item.id,
        recipient_id: item.recipient_id,
        channel: item.channel,
        attempt: item.attempts,
        status: "failed",
        error_message: errorMessage.slice(0, 1000),
      });
      if (logError) console.error("Could not log failed notification:", logError);
      const campaignId = typeof event?.metadata?.campaign_id === "string" ? event.metadata.campaign_id : null;
      if (campaignId && !logError) {
        const { error: analyticsError } = await db.rpc("record_store_campaign_delivery", {
          p_campaign_id: campaignId,
          p_channel: item.channel,
          p_status: "failed",
        });
        if (analyticsError) console.error("Could not update store campaign analytics:", analyticsError);
      }
      failed += 1;
    }
  }

  const { data: remaining, error: remainingError } = await db
    .from("notification_queue")
    .select("event_id,status")
    .in("event_id", eventIds);
  if (remainingError) {
    console.error("Could not update notification event states:", remainingError);
  } else {
    for (const eventId of eventIds) {
      const eventQueue = (remaining || []).filter((row: { event_id: string }) => row.event_id === eventId);
      const processing = eventQueue.some((row: { status: string }) => ["pending", "processing"].includes(row.status));
      const hasFailures = eventQueue.some((row: { status: string }) => row.status === "failed");
      await db.from("notification_events")
        .update({ status: processing ? "processing" : hasFailures ? "failed" : "completed", updated_at: new Date().toISOString() })
        .eq("id", eventId);
      const event = eventsById.get(eventId);
      const campaignId = typeof event?.metadata?.campaign_id === "string" ? event.metadata.campaign_id : null;
      if (campaignId && !processing) {
        const { error } = await db.from("store_campaigns")
          .update({ status: hasFailures ? "failed" : "completed", updated_at: new Date().toISOString() })
          .eq("id", campaignId);
        if (error) console.error("Could not update store campaign completion:", error);
      }
    }
  }

  return jsonResponse({
    processed: queueItems.length,
    sent,
    skipped,
    failed,
    campaignsProcessed: campaignSummary.processed,
    campaignsFailed: campaignSummary.failed,
  });
});
