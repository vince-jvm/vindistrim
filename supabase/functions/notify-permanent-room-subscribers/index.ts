import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const encoder = new TextEncoder();

interface FirebaseServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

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
  const privateKey = account.private_key.replace(/\\n/g, "\n");
  const keyContents = privateKey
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
  const assertion = `${unsignedToken}.${base64UrlEncode(signature)}`;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const result = await response.json();
  if (!response.ok || typeof result.access_token !== "string") {
    throw new Error(result.error_description || result.error || "Firebase authentication failed.");
  }
  return result.access_token;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: "Supabase function environment is not configured." }, 500);
  }
  if (!authorization) return jsonResponse({ error: "Authentication is required." }, 401);

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return jsonResponse({ error: "Authentication is required." }, 401);

  const serviceClient = createClient(supabaseUrl, serviceRoleKey);
  let claimedRoomId: string | null = null;
  let claimedSessionId: string | null = null;

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return jsonResponse({ error: "A JSON request body is required." }, 400);
    }
    const roomId = typeof body.roomId === "string" ? body.roomId : "";
    const liveSessionId = typeof body.liveSessionId === "string" ? body.liveSessionId : "";
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidPattern.test(roomId) || !uuidPattern.test(liveSessionId)) {
      return jsonResponse({ error: "A valid room and live session are required." }, 400);
    }

    const { data: room, error: roomError } = await serviceClient
      .from("interactive_service_rooms")
      .select("id,room_code,title,host_id,is_active,is_permanent,live_session_id")
      .eq("id", roomId)
      .maybeSingle();
    if (roomError) throw roomError;
    if (!room) return jsonResponse({ error: "Room not found." }, 404);
    if (room.host_id !== user.id) return jsonResponse({ error: "Only the room host can notify subscribers." }, 403);
    if (!room.is_permanent || !room.is_active || room.live_session_id !== liveSessionId) {
      return jsonResponse({ error: "This permanent room is not live in the requested session." }, 409);
    }

    const serviceAccountJson = Deno.env.get("FCM_SERVICE_ACCOUNT_JSON");
    if (!serviceAccountJson) {
      throw new Error("FCM_SERVICE_ACCOUNT_JSON is not configured for this Supabase function.");
    }
    const serviceAccount = JSON.parse(serviceAccountJson) as FirebaseServiceAccount;
    if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
      throw new Error("FCM_SERVICE_ACCOUNT_JSON is missing required Firebase service-account fields.");
    }
    const accessToken = await getFirebaseAccessToken(serviceAccount);

    const { data: claimed, error: claimError } = await serviceClient.rpc(
      "claim_interactive_service_room_live_notification",
      { p_room_id: room.id, p_live_session_id: liveSessionId },
    );
    if (claimError) throw claimError;
    if (!claimed) {
      return jsonResponse({ success: true, duplicate: true, sent: 0, failed: 0 });
    }
    claimedRoomId = room.id;
    claimedSessionId = liveSessionId;

    const { data: subscriptions, error: subscriptionError } = await serviceClient
      .from("interactive_service_room_subscriptions")
      .select("user_id")
      .eq("room_id", room.id);
    if (subscriptionError) throw subscriptionError;

    const userIds = [...new Set((subscriptions || []).map((subscription) => subscription.user_id))];
    if (userIds.length === 0) {
      const { error } = await serviceClient.from("interactive_service_room_live_notification_events")
        .update({ status: "sent", updated_at: new Date().toISOString() })
        .eq("room_id", room.id)
        .eq("live_session_id", liveSessionId);
      if (error) throw error;
      return jsonResponse({ success: true, subscribers: 0, devices: 0, sent: 0, failed: 0 });
    }

    const { data: devices, error: devicesError } = await serviceClient
      .from("mobile_push_tokens")
      .select("token")
      .in("user_id", userIds);
    if (devicesError) throw devicesError;

    const tokens = [...new Set((devices || []).map((device) => device.token))];
    if (tokens.length === 0) {
      const { error } = await serviceClient.from("interactive_service_room_live_notification_events")
        .update({ status: "sent", updated_at: new Date().toISOString() })
        .eq("room_id", room.id)
        .eq("live_session_id", liveSessionId);
      if (error) throw error;
      return jsonResponse({ success: true, subscribers: userIds.length, devices: 0, sent: 0, failed: 0 });
    }

    const staleTokens: string[] = [];
    let sent = 0;
    let failed = 0;
    for (let index = 0; index < tokens.length; index += 25) {
      const batch = tokens.slice(index, index + 25);
      const results = await Promise.all(batch.map(async (token) => {
        try {
          const response = await fetch(
            `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(serviceAccount.project_id)}/messages:send`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                message: {
                  token,
                  notification: {
                    title: `${room.title || "Permanent room"} is live`,
                    body: "Tap to join the meeting.",
                  },
                  data: {
                    url: `/join/${room.room_code}`,
                    roomCode: room.room_code,
                  },
                  android: { priority: "HIGH" },
                  apns: { payload: { aps: { sound: "default" } } },
                },
              }),
            },
          );
          const responseBody = await response.json().catch(() => ({}));
          if (response.ok) return { sent: true, stale: false };

          const errorCode = responseBody.error?.details?.find(
            (detail: { errorCode?: string }) => detail.errorCode === "UNREGISTERED",
          )?.errorCode;
          return { sent: false, stale: response.status === 404 || errorCode === "UNREGISTERED" };
        } catch (error) {
          console.error("FCM request failed:", error);
          return { sent: false, stale: false };
        }
      }));

      results.forEach((result, batchIndex) => {
        if (result.sent) {
          sent += 1;
        } else {
          failed += 1;
          if (result.stale) staleTokens.push(batch[batchIndex]);
        }
      });
    }

    if (staleTokens.length > 0) {
      const { error } = await serviceClient.from("mobile_push_tokens").delete().in("token", staleTokens);
      if (error) console.error("Could not remove expired mobile push tokens:", error);
    }

    const status = sent === 0 && failed > 0 ? "failed" : "sent";
    const { error: eventUpdateError } = await serviceClient
      .from("interactive_service_room_live_notification_events")
      .update({
        status,
        sent_count: sent,
        failed_count: failed,
        error_message: failed > 0 ? "Some mobile devices did not accept the notification." : null,
        updated_at: new Date().toISOString(),
      })
      .eq("room_id", room.id)
      .eq("live_session_id", liveSessionId);
    if (eventUpdateError) throw eventUpdateError;

    return jsonResponse({ success: true, subscribers: userIds.length, devices: tokens.length, sent, failed });
  } catch (error) {
    if (claimedRoomId && claimedSessionId) {
      const { error: updateError } = await serviceClient
        .from("interactive_service_room_live_notification_events")
        .update({
          status: "failed",
          error_message: error instanceof Error ? error.message.slice(0, 1000) : "Notification delivery failed.",
          updated_at: new Date().toISOString(),
        })
        .eq("room_id", claimedRoomId)
        .eq("live_session_id", claimedSessionId);
      if (updateError) console.error("Could not update failed room notification event:", updateError);
    }
    console.error("Permanent room push notification failed:", error);
    return jsonResponse({ error: error instanceof Error ? error.message : "Notification delivery failed." }, 500);
  }
});
