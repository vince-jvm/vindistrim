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
  let claimedEvent: { eventType: "message" | "prayer"; eventId: string } | null = null;

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return jsonResponse({ error: "A JSON request body is required." }, 400);
    }

    const eventType = body.eventType;
    const activityId = typeof body.eventId === "string" ? body.eventId : "";
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if ((eventType !== "message" && eventType !== "prayer") || !uuidPattern.test(activityId)) {
      return jsonResponse({ error: "A valid room activity event is required." }, 400);
    }

    let roomCode = "";
    let notificationBody = "";
    let tab: "chat" | "prayers";

    if (eventType === "message") {
      const { data: message, error } = await db
        .from("service_chat_messages")
        .select("id,room_code,sender_id,nickname,message,is_deleted")
        .eq("id", activityId)
        .maybeSingle();
      if (error) throw error;
      if (!message) return jsonResponse({ error: "Chat message not found." }, 404);
      if (message.sender_id !== user.id) {
        return jsonResponse({ error: "Only the message author can notify room subscribers." }, 403);
      }
      if (message.is_deleted) return jsonResponse({ error: "Deleted messages cannot notify subscribers." }, 409);

      roomCode = message.room_code;
      tab = "chat";
      notificationBody = `${message.nickname || "A participant"}: ${message.message.slice(0, 100)}`;
    } else {
      const { data: prayer, error } = await db
        .from("prayer_requests")
        .select("id,room_code,user_id,name")
        .eq("id", activityId)
        .maybeSingle();
      if (error) throw error;
      if (!prayer) return jsonResponse({ error: "Prayer request not found." }, 404);
      if (!prayer.room_code || prayer.user_id !== user.id) {
        return jsonResponse({ error: "Only the author of a room prayer request can notify subscribers." }, 403);
      }

      roomCode = prayer.room_code;
      tab = "prayers";
      notificationBody = `${prayer.name || "A participant"} shared a prayer request.`;
    }

    const { data: room, error: roomError } = await db
      .from("interactive_service_rooms")
      .select("id,room_code,title,is_active,is_permanent")
      .eq("room_code", roomCode)
      .maybeSingle();
    if (roomError) throw roomError;
    if (!room) return jsonResponse({ error: "Room not found." }, 404);
    if (!room.is_permanent || !room.is_active) {
      return jsonResponse({ error: "Activity alerts are available for live permanent rooms." }, 409);
    }

    const { data: claimed, error: claimError } = await db.rpc(
      "claim_interactive_room_activity_notification",
      { p_event_type: eventType, p_event_id: activityId, p_room_id: room.id },
    );
    if (claimError) throw claimError;
    if (!claimed) return jsonResponse({ success: true, duplicate: true, queued: 0 });

    claimedEvent = { eventType, eventId: activityId };
    const { data: subscriptions, error: subscriptionsError } = await db
      .from("interactive_service_room_subscriptions")
      .select("user_id")
      .eq("room_id", room.id)
      .neq("user_id", user.id);
    if (subscriptionsError) throw subscriptionsError;

    const recipientIds = [...new Set((subscriptions || []).map((subscription) => subscription.user_id))];
    if (recipientIds.length === 0) {
      const { error } = await db.from("interactive_room_activity_notification_events")
        .update({ status: "sent", updated_at: new Date().toISOString() })
        .eq("event_type", eventType)
        .eq("event_id", activityId);
      if (error) throw error;
      return jsonResponse({ success: true, subscribers: 0, queued: 0 });
    }

    const notificationTitle = eventType === "message"
      ? `New chat in ${room.title || room.room_code}`
      : `New prayer request in ${room.title || room.room_code}`;
    const actionUrl = `/join/${encodeURIComponent(room.room_code)}?tab=${tab}`;
    const deliveries = recipientIds.flatMap((recipientId) => ["in_app", "android_push"].map((channel) => ({
      recipient_id: recipientId,
      channel,
      payload: {
        title: notificationTitle,
        body: notificationBody,
        url: actionUrl,
      },
    })));

    const { data: queuedEvent, error: enqueueError } = await db.rpc("enqueue_notification_event", {
      p_event_type: eventType === "message" ? "CHAT_MESSAGE_CREATED" : "ROOM_PRAYER_REQUEST_CREATED",
      p_idempotency_key: `room_activity:${eventType}:${activityId}`,
      p_actor_id: user.id,
      p_resource_type: "interactive_room",
      p_resource_id: room.id,
      p_title: notificationTitle,
      p_message: notificationBody,
      p_action_url: actionUrl,
      p_image_url: null,
      p_metadata: { room_code: room.room_code, room_id: room.id, tab },
      p_deliveries: deliveries,
    });
    if (enqueueError) throw enqueueError;

    const notificationEventId = Array.isArray(queuedEvent) ? queuedEvent[0]?.event_id : null;
    if (!notificationEventId) throw new Error("The room activity notification was not queued.");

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
      .eq("event_id", notificationEventId);
    if (queueError) throw queueError;
    const sent = (queueRows || []).filter((row) => row.status === "sent").length;
    const failed = (queueRows || []).filter((row) => row.status === "failed").length;

    const { error: eventUpdateError } = await db.from("interactive_room_activity_notification_events")
      .update({
        status: "sent",
        sent_count: sent,
        failed_count: failed,
        error_message: failed > 0 ? "Some notifications remain queued for retry." : null,
        updated_at: new Date().toISOString(),
      })
      .eq("event_type", eventType)
      .eq("event_id", activityId);
    if (eventUpdateError) throw eventUpdateError;

    return jsonResponse({ success: true, subscribers: recipientIds.length, queued: deliveries.length, sent, failed });
  } catch (error) {
    if (claimedEvent) {
      const { error: updateError } = await db.from("interactive_room_activity_notification_events")
        .update({
          status: "failed",
          error_message: error instanceof Error ? error.message : "Notification processing failed.",
          updated_at: new Date().toISOString(),
        })
        .eq("event_type", claimedEvent.eventType)
        .eq("event_id", claimedEvent.eventId);
      if (updateError) console.error("Could not mark room activity notification failed:", updateError);
    }
    console.error("Room activity notification failed:", error);
    return jsonResponse({ error: error instanceof Error ? error.message : "Notification processing failed." }, 500);
  }
});
