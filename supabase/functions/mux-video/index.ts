const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const jsonHeaders = { ...corsHeaders, "Content-Type": "application/json" };

type MuxResponse<T = Record<string, unknown>> = {
  data?: T;
  error?: {
    type?: string;
    messages?: string[];
    message?: string;
  };
};

const MUX_BASE_URL = "https://api.mux.com/video/v1";

const getMuxAuthHeader = () => {
  const tokenId = Deno.env.get("MUX_TOKEN_ID")?.trim();
  const tokenSecret = Deno.env.get("MUX_TOKEN_SECRET")?.trim();

  if (!tokenId || !tokenSecret) {
    throw new Error("Missing MUX_TOKEN_ID or MUX_TOKEN_SECRET environment variables");
  }

  return `Basic ${btoa(`${tokenId}:${tokenSecret}`)}`;
};

const muxRequest = async <T>(
  method: string,
  path: string,
  body?: Record<string, unknown>
): Promise<T> => {
  const response = await fetch(`${MUX_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: getMuxAuthHeader(),
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const payload = (await response.json().catch(() => ({}))) as MuxResponse<T>;

  if (!response.ok) {
    const details = payload?.error?.message || payload?.error?.messages?.join("; ") || `HTTP ${response.status}`;
    throw new Error(`Mux API request failed: ${details}`);
  }

  if (!payload?.data) {
    throw new Error("Mux API response missing data payload");
  }

  return payload.data;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    if (!action || typeof action !== "string") {
      return new Response(JSON.stringify({ success: false, error: "Missing action" }), {
        status: 400,
        headers: jsonHeaders,
      });
    }

    if (action === "create-asset") {
      const url = body?.url;
      if (!url || typeof url !== "string") {
        return new Response(JSON.stringify({ success: false, error: "Missing or invalid url" }), {
          status: 400,
          headers: jsonHeaders,
        });
      }

      const asset = await muxRequest<{
        id: string;
        status: string;
        playback_ids?: Array<{ id: string; policy?: string }>;
      }>("POST", "/assets", {
        input: [{ url }],
        playback_policy: ["public"],
        mp4_support: "standard",
      });

      return new Response(
        JSON.stringify({
          success: true,
          asset_id: asset.id,
          status: asset.status,
          playback_id: asset.playback_ids?.[0]?.id ?? null,
        }),
        { headers: jsonHeaders }
      );
    }

    if (action === "get-asset") {
      const assetId = body?.asset_id;
      if (!assetId || typeof assetId !== "string") {
        return new Response(JSON.stringify({ success: false, error: "Missing or invalid asset_id" }), {
          status: 400,
          headers: jsonHeaders,
        });
      }

      const asset = await muxRequest<{
        id: string;
        status: string;
        playback_ids?: Array<{ id: string; policy?: string }>;
      }>("GET", `/assets/${assetId}`);

      return new Response(
        JSON.stringify({
          success: true,
          asset_id: asset.id,
          status: asset.status,
          playback_id: asset.playback_ids?.[0]?.id ?? null,
        }),
        { headers: jsonHeaders }
      );
    }

    if (action === "create-upload") {
      const upload = await muxRequest<{
        id: string;
        url: string;
      }>("POST", "/uploads", {
        cors_origin: "*",
        new_asset_settings: {
          playback_policy: ["public"],
          mp4_support: "standard",
        },
      });

      return new Response(
        JSON.stringify({
          success: true,
          upload_id: upload.id,
          upload_url: upload.url,
        }),
        { headers: jsonHeaders }
      );
    }

    if (action === "get-upload") {
      const uploadId = body?.upload_id;
      if (!uploadId || typeof uploadId !== "string") {
        return new Response(JSON.stringify({ success: false, error: "Missing or invalid upload_id" }), {
          status: 400,
          headers: jsonHeaders,
        });
      }

      const upload = await muxRequest<{
        id: string;
        status: string;
        asset_id?: string;
      }>("GET", `/uploads/${uploadId}`);

      return new Response(
        JSON.stringify({
          success: true,
          upload_id: upload.id,
          status: upload.status,
          asset_id: upload.asset_id ?? null,
        }),
        { headers: jsonHeaders }
      );
    }

    return new Response(JSON.stringify({ success: false, error: `Unsupported action: ${action}` }), {
      status: 400,
      headers: jsonHeaders,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return new Response(JSON.stringify({ success: false, error: message }), {
      status: 500,
      headers: jsonHeaders,
    });
  }
});
