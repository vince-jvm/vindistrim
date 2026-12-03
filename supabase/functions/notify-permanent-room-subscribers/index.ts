import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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

  const db = createClient(supabaseUrl, serviceRoleKey);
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

    const { data: room, error: roomError } = await db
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

    const { data: claimed, error: claimError } = await db.rpc(
      "claim_interactive_service_room_live_notification",
      { p_room_id: room.id, p_live_session_id: liveSessionId },
    );
    if (claimError) throw claimError;
    if (!claimed) return jsonResponse({ success: true, duplicate: true, queued: 0 });

    claimedRoomId = room.id;
    claimedSessionId = liveSessionId;

    const { data: subscriptions, error: subscriptionsError } = await db
      .from("interactive_service_room_subscriptions")
      .select("user_id")
      .eq("room_id", room.id)
      .neq("user_id", user.id);
    if (subscriptionsError) throw subscriptionsError;

    const recipientIds = [...new Set((subscriptions || []).map((subscription) => subscription.user_id))];
    if (recipientIds.length === 0) {
      const { error } = await db.from("interactive_service_room_live_notification_events")
        .update({ status: "sent", updated_at: new Date().toISOString() })
        .eq("room_id", room.id)
        .eq("live_session_id", liveSessionId);
      if (error) throw error;
      return jsonResponse({ success: true, subscribers: 0, queued: 0 });
    }

    const title = `${room.title || "Permanent room"} is live`;
    const message = "Tap to join the meeting.";
    const actionUrl = `/join/${encodeURIComponent(room.room_code)}`;
    const deliveries = recipientIds.map((recipientId) => ({
      recipient_id: recipientId,
      channel: "android_push",
      payload: {
        title,
        body: message,
        url: actionUrl,
      },
    }));

    const { data: queuedEvent, error: enqueueError } = await db.rpc("enqueue_notification_event", {
      p_event_type: "ROOM_LIVE_STARTED",
      p_idempotency_key: `room_live:${room.id}:${liveSessionId}`,
      p_actor_id: user.id,
      p_resource_type: "interactive_room",
      p_resource_id: room.id,
      p_title: title,
      p_message: message,
      p_action_url: actionUrl,
      p_image_url: null,
      p_metadata: { room_code: room.room_code, room_id: room.id, live_session_id: liveSessionId },
      p_deliveries: deliveries,
    });
    if (enqueueError) throw enqueueError;

    const notificationEventId = Array.isArray(queuedEvent) ? queuedEvent[0]?.event_id : null;
    if (!notificationEventId) throw new Error("The room-live notification was not queued.");

    const workerResponse = await fetch(`${supabaseUrl}/functions/v1/process-notification-queue`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceRoleKey}`,
        apikey: serviceRoleKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ limit: 200, eventId: notificationEventId }),
    });
    if (!workerResponse.ok) {
      throw new Error("The notification queue could not be processed immediately.");
    }

    const { data: queueRows, error: queueError } = await db
      .from("notification_queue")
      .select("status")
      .eq("event_id", notificationEventId)
      .eq("channel", "android_push");
    if (queueError) throw queueError;
    const sent = (queueRows || []).filter((row) => row.status === "sent").length;
    const failed = (queueRows || []).filter((row) => row.status === "failed").length;

    const { error: eventUpdateError } = await db.from("interactive_service_room_live_notification_events")
      .update({
        status: "sent",
        sent_count: sent,
        failed_count: failed,
        error_message: failed > 0 ? "Some notifications remain queued for retry." : null,
        updated_at: new Date().toISOString(),
      })
      .eq("room_id", room.id)
      .eq("live_session_id", liveSessionId);
    if (eventUpdateError) throw eventUpdateError;

    return jsonResponse({ success: true, subscribers: recipientIds.length, queued: deliveries.length, sent, failed });
  } catch (error) {
    if (claimedRoomId && claimedSessionId) {
      const { error: updateError } = await db.from("interactive_service_room_live_notification_events")
        .update({
          status: "failed",
          error_message: error instanceof Error ? error.message : "Notification processing failed.",
          updated_at: new Date().toISOString(),
        })
        .eq("room_id", claimedRoomId)
        .eq("live_session_id", claimedSessionId);
      if (updateError) console.error("Could not mark room-live notification failed:", updateError);
    }
    console.error("Permanent room notification failed:", error);
    return jsonResponse({ error: error instanceof Error ? error.message : "Notification processing failed." }, 500);
  }
});
