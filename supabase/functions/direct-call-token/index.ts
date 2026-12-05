import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function toBase64Url(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function signJwt(payload: Record<string, unknown>, apiKey: string, apiSecret: string): Promise<string> {
  const encodedHeader = toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(apiSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signingInput));
  return `${signingInput}.${toBase64Url(new Uint8Array(signature))}`;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const livekitUrl = Deno.env.get("LIVEKIT_URL");
  const livekitApiKey = Deno.env.get("LIVEKIT_API_KEY");
  const livekitApiSecret = Deno.env.get("LIVEKIT_API_SECRET");
  if (!supabaseUrl || !serviceRoleKey || !livekitUrl || !livekitApiKey || !livekitApiSecret) {
    return json({ error: "Direct calling is not configured on the server." }, 500);
  }

  const bearer = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!bearer) return json({ error: "Authentication required." }, 401);

  try {
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: authData, error: authError } = await admin.auth.getUser(bearer);
    if (authError || !authData.user) return json({ error: "Invalid session." }, 401);

    const { callId } = await request.json();
    if (typeof callId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(callId)) {
      return json({ error: "A valid call id is required." }, 400);
    }

    const { data: call, error: callError } = await admin
      .from("calls")
      .select("id, call_type, call_mode, status, livekit_room_name")
      .eq("id", callId)
      .is("room_id", null)
      .eq("call_mode", "private")
      .eq("status", "active")
      .maybeSingle();
    if (callError) throw callError;
    if (!call?.livekit_room_name) return json({ error: "This call is not approved or is no longer active." }, 403);

    const { data: participant, error: participantError } = await admin
      .from("call_participants")
      .select("invitation_status")
      .eq("call_id", callId)
      .eq("user_id", authData.user.id)
      .maybeSingle();
    if (participantError) throw participantError;
    if (participant?.invitation_status !== "accepted") {
      return json({ error: "You must be an approved participant to join this call." }, 403);
    }

    const { data: profile, error: profileError } = await admin
      .from("users")
      .select("name")
      .eq("id", authData.user.id)
      .maybeSingle();
    if (profileError) throw profileError;

    const now = Math.floor(Date.now() / 1000);
    const token = await signJwt({
      iss: livekitApiKey,
      sub: authData.user.id,
      nbf: now,
      exp: now + 60 * 60,
      name: profile?.name || authData.user.email || "VindiStream user",
      metadata: JSON.stringify({ callId, callType: call.call_type }),
      video: {
        room: call.livekit_room_name,
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
      },
    }, livekitApiKey, livekitApiSecret);

    return json({
      success: true,
      token,
      url: livekitUrl,
      roomName: call.livekit_room_name,
      callType: call.call_type,
    });
  } catch (error) {
    console.error("Could not issue direct-call token:", error);
    return json({ error: error instanceof Error ? error.message : "Could not join this call." }, 500);
  }
});
