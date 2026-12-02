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

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  try {
    if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
      return new Response(
        JSON.stringify({ success: false, error: "VAPID keys not configured. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY as edge function secrets." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const body = await req.json();
    const { user_id, broadcast, notification } = body as {
      user_id?: string;
      broadcast?: boolean;
      notification: { title?: string; body?: string; url?: string; icon?: string; tag?: string };
    };

    // Fetch push subscriptions
    let query = supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth");
    if (!broadcast && user_id) {
      query = query.eq("user_id", user_id);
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
      url: notification.url ?? "/",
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
    if (user_id && notification.title) {
      await supabase.from("notifications").insert({
        user_id,
        title: notification.title,
        body: notification.body ?? "",
        is_read: false,
      });
    }

    return new Response(
      JSON.stringify({ success: true, sent, failed }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ success: false, error: String(error) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
