const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS, PUT, DELETE",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-auth",
  "Access-Control-Max-Age": "3600",
};

function toBase64Url(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function signJwt(payload: Record<string, unknown>, apiKey: string, apiSecret: string): Promise<string> {
  const header = { alg: "HS256", typ: "JWT" };
  const encodedHeader = toBase64Url(JSON.stringify(header));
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
  const encodedSignature = toBase64Url(new Uint8Array(signature));

  return `${signingInput}.${encodedSignature}`;
}

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const body = await req.json().catch(() => ({}));

    const roomName = body.roomName || body.room_name;
    const identity = body.identity || body.participantName || body.participant_name;
    const role = body.role || (body.isPublisher ? "broadcaster" : "viewer") || "viewer";
    const name = body.name || body.participantName || identity;
    const metadata = body.metadata || {};

    if (!roomName || !identity) {
      return new Response(
        JSON.stringify({ success: false, error: "roomName and identity are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const livekitUrl = Deno.env.get("LIVEKIT_URL") || "";
    const apiKey = Deno.env.get("LIVEKIT_API_KEY") || "";
    const apiSecret = Deno.env.get("LIVEKIT_API_SECRET") || "";

    if (!livekitUrl || !apiKey || !apiSecret) {
      console.error("Missing LiveKit environment variables:", {
        hasUrl: !!livekitUrl,
        hasKey: !!apiKey,
        hasSecret: !!apiSecret,
      });
      return new Response(
        JSON.stringify({
          success: false,
          error: "Missing LIVEKIT_URL, LIVEKIT_API_KEY, or LIVEKIT_API_SECRET",
        }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const now = Math.floor(Date.now() / 1000);
    const expiresAt = now + 60 * 60; // 1 hour

    const canPublish = ["broadcaster", "host", "participant"].includes(role);
    const canSubscribe = role !== "broadcaster";

    const payload = {
      iss: apiKey,
      sub: identity,
      nbf: now,
      exp: expiresAt,
      name,
      metadata: JSON.stringify(metadata),
      video: {
        room: roomName,
        roomJoin: true,
        canPublish,
        canSubscribe,
        canPublishData: true,
      },
    };

    const token = await signJwt(payload, apiKey, apiSecret);

    return new Response(
      JSON.stringify({
        success: true,
        token,
        url: livekitUrl,
        roomName,
        identity,
        role,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("LiveKit token generation error:", error);
    return new Response(
      JSON.stringify({ success: false, error: String(error) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
