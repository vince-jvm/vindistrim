// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// npm: specifiers are supported in Supabase Edge Functions (Deno 1.30+)
import webpush from "npm:web-push";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@vindistream.com";

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ success: false, error: "Method not allowed." }),
      { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const authorization = req.headers.get("Authorization");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return new Response(
      JSON.stringify({ success: false, error: "Push notification service is not configured." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
  if (!authorization) {
    return new Response(
      JSON.stringify({ success: false, error: "Authentication is required." }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) {
    return new Response(
      JSON.stringify({ success: false, error: "Authentication is required." }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  try {
    if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
      return new Response(
        JSON.stringify({ success: false, error: "VAPID keys not configured. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY as edge function secrets." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return new Response(
        JSON.stringify({ success: false, error: "A JSON request body is required." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    const { user_id, broadcast, notification } = body as {
      user_id?: string;
      broadcast?: boolean;
      notification: { title?: string; body?: string; url?: string; icon?: string; tag?: string };
    };
    if (
      !notification ||
      typeof notification.title !== "string" ||
      notification.title.trim().length === 0 ||
      notification.title.length > 255 ||
      typeof notification.body !== "string" ||
      notification.body.length > 4000
    ) {
      return new Response(
        JSON.stringify({ success: false, error: "A valid notification title and body are required." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { data: profile, error: profileError } = await supabase
      .from("users")
      .select("role,is_admin")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    const isAdmin = profile?.is_admin === true || ["admin", "super_admin", "super"].includes(profile?.role);
    if (broadcast && !isAdmin) {
      return new Response(
        JSON.stringify({ success: false, error: "Only administrators can send broadcast notifications." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    const targetUserId = typeof user_id === "string" ? user_id : user.id;
    if (targetUserId !== user.id && !isAdmin) {
      return new Response(
        JSON.stringify({ success: false, error: "You can only send a notification to your own devices." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    const url = notification.url ?? "/";
    if (url.startsWith("//") || (!url.startsWith("/") && !/^https:\/\/(www\.)?vindistream\.com\//i.test(url))) {
      return new Response(
        JSON.stringify({ success: false, error: "Notification links must point to VindiStream." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Fetch push subscriptions
    let query = supabase.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth");
    if (!broadcast) {
      query = query.eq("user_id", targetUserId);
    }

    const { data: subscriptions, error: fetchError } = await query;
    if (fetchError) throw fetchError;

    if (!subscriptions?.length) {
      return new Response(
        JSON.stringify({ success: true, sent: 0, failed: 0, message: "No subscriptions found" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const payload = JSON.stringify({
      title: notification.title ?? "Vindi Stream",
      body: notification.body ?? "",
      icon: notification.icon ?? "/placeholder.svg",
      url,
      tag: notification.tag ?? "vindi-notification",
    });

    const results = await Promise.allSettled(
      subscriptions.map((sub) =>
        webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
        )
      ),
    );

    const sent = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.filter((r) => r.status === "rejected").length;

    // Remove expired subscriptions (HTTP 410 Gone or 404)
    const expiredEndpoints: string[] = [];
    results.forEach((r, i) => {
      if (
        r.status === "rejected" &&
        (r.reason?.statusCode === 410 || r.reason?.statusCode === 404)
      ) {
        expiredEndpoints.push(subscriptions[i].endpoint);
      }
    });
    if (expiredEndpoints.length > 0) {
      await supabase
        .from("push_subscriptions")
        .delete()
        .in("endpoint", expiredEndpoints);
    }

    // Also insert an in-app notification row for authenticated targets
    const recipientIds = broadcast
      ? [...new Set((subscriptions || []).map((subscription: { user_id?: string | null }) => subscription.user_id).filter(Boolean))]
      : [targetUserId];
    if (notification.title) {
      const { error: notificationError } = await supabase.from("notifications").insert(
        recipientIds.map((recipientId) => ({
          user_id: recipientId,
          sender_id: user.id,
          type: "system",
          event_type: "SYSTEM_ANNOUNCEMENT",
          title: notification.title,
          body: notification.body,
          message: notification.body,
          action_url: url,
          is_read: false,
        })),
      );
      if (notificationError) throw notificationError;
    }

    return new Response(
      JSON.stringify({ success: true, sent, failed }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("Push notification send failed:", error);
    return new Response(
      JSON.stringify({ success: false, error: "Push notification could not be sent." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
