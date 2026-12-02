import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const validStreamKey = (value: unknown): value is string => typeof value === 'string' && /^live_[a-z0-9]{24}$/.test(value);

function constantTimeEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) difference |= (a[index] ?? 0) ^ (b[index] ?? 0);
  return difference === 0;
}

async function supportsUserOwnership(supabase: ReturnType<typeof createClient>): Promise<boolean> {
  try {
    const { error } = await supabase.from('rtmp_streams').select('user_id').limit(1);
    return !(error && /user_id.*does not exist/i.test(error.message || ''));
  } catch (_error) {
    return false;
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ success: false, error: 'Method not allowed.' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!supabaseUrl || !serviceRoleKey) return json({ success: false, error: 'RTMP verification service is not configured.' }, 503);
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  try {
    const requestUrl = new URL(request.url);
    const contentType = request.headers.get('content-type') || '';
    const body = contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')
      ? Object.fromEntries(await request.formData())
      : await request.json().catch(() => ({}));
    const action = String(body.action || requestUrl.searchParams.get('action') || 'status');
    const isWebhook = action === 'webhook_connect' || action === 'webhook_update' || action === 'webhook_disconnect';
    const hasOwnership = await supportsUserOwnership(supabase);
    let userId: string | null = null;

    if (isWebhook) {
      const expectedSecret = Deno.env.get('RTMP_WEBHOOK_SECRET') || '';
      const suppliedSecret = request.headers.get('x-rtmp-webhook-secret') || '';
      if (!expectedSecret || !constantTimeEqual(suppliedSecret, expectedSecret)) return json({ success: false, allowed: false, error: 'Unauthorized ingest callback.' }, 401);
    } else {
      const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const { data, error } = token ? await supabase.auth.getUser(token) : { data: { user: null }, error: null };
      if (error || !data.user) return json({ success: false, error: 'Authentication required.' }, 401);
      userId = data.user.id;
    }

    const rawKey = body.stream_key ?? body.name ?? body.key;
    if (!validStreamKey(rawKey)) return json({ success: false, error: 'A valid registered stream key is required.' }, 400);
    const streamKey = rawKey;

    if (action === 'register') {
      const upsertPayload: Record<string, unknown> = {
        stream_key: streamKey,
        stream_id: null,
        status: 'waiting',
        connected_at: null,
        disconnected_at: null,
      };
      if (hasOwnership) upsertPayload.user_id = userId;
      const { data: existing, error: lookupError } = await supabase.from('rtmp_streams').select(hasOwnership ? 'user_id' : 'stream_key').eq('stream_key', streamKey).maybeSingle();
      if (lookupError) throw lookupError;
      if (existing && hasOwnership && (existing as { user_id?: string | null }).user_id && (existing as { user_id?: string | null }).user_id !== userId) {
        return json({ success: false, error: 'Stream key is already registered.' }, 409);
      }
      const { error } = await supabase.from('rtmp_streams').upsert(upsertPayload, { onConflict: 'stream_key' });
      if (error) throw error;
      return json({ success: true, registered: true });
    }

    if (action === 'link') {
      const streamId = typeof body.stream_id === 'string' ? body.stream_id : '';
      if (!/^[0-9a-f-]{36}$/i.test(streamId)) return json({ success: false, error: 'A valid stream ID is required.' }, 400);
      const { data: stream, error: streamError } = await supabase.from('streams').select('id').eq('id', streamId).eq('user_id', userId).maybeSingle();
      if (streamError || !stream) return json({ success: false, error: 'Stream not found.' }, 404);
      const updateQuery = supabase.from('rtmp_streams').update({ stream_id: streamId }).eq('stream_key', streamKey);
      if (hasOwnership) updateQuery.eq('user_id', userId);
      const { data: linked, error } = await updateQuery.select('stream_key').maybeSingle();
      if (error) throw error;
      if (!linked) return json({ success: false, error: 'RTMP key not found for this account.' }, 404);
      return json({ success: true, linked: true });
    }

    if (action === 'verify' || action === 'status') {
      const query = supabase.from('rtmp_streams')
        .select('status, resolution, video_codec, audio_codec, bitrate, frame_rate, encoder_name, connected_at, disconnected_at')
        .eq('stream_key', streamKey);
      if (hasOwnership) query.eq('user_id', userId);
      const { data, error } = await query.maybeSingle();
      if (error) throw error;
      if (!data) return json({ success: true, connected: false, status: 'waiting', message: 'Stream key not registered.' });
      const connected = data.status === 'connected';
      return json({
        success: true, connected, status: data.status,
        resolution: data.resolution, video_codec: data.video_codec, audio_codec: data.audio_codec,
        bitrate: data.bitrate, frame_rate: data.frame_rate, encoder_name: data.encoder_name,
        connected_at: data.connected_at, disconnected_at: data.disconnected_at,
        message: connected ? 'Encoder is connected and streaming.' : 'No encoder detected on this stream key yet.',
      });
    }

    if (action === 'webhook_connect') {
      const lookupQuery = supabase.from('rtmp_streams').select(hasOwnership ? 'user_id,stream_id' : 'stream_id').eq('stream_key', streamKey);
      const { data: registered, error: lookupError } = await lookupQuery.maybeSingle();
      if (lookupError) throw lookupError;
      if (hasOwnership && !registered?.user_id) return json({ success: false, allowed: false, error: 'Stream key is not registered.' }, 403);
      const bitrate = Number(body.bitrate);
      const frameRate = Number(body.frame_rate);
      const updateQuery = supabase.from('rtmp_streams').update({
        status: 'connected',
        encoder_name: String(body.encoder ?? body.flashver ?? '').slice(0, 160) || null,
        resolution: String(body.resolution ?? '').slice(0, 32) || null,
        video_codec: String(body.video_codec ?? '').slice(0, 32) || null,
        audio_codec: String(body.audio_codec ?? '').slice(0, 32) || null,
        bitrate: Number.isFinite(bitrate) && bitrate > 0 ? Math.round(bitrate) : null,
        frame_rate: Number.isFinite(frameRate) && frameRate > 0 ? frameRate : null,
        client_address: String(body.addr ?? body.client_address ?? '').slice(0, 64) || null,
        connected_at: new Date().toISOString(),
        disconnected_at: null,
      }).eq('stream_key', streamKey);
      if (hasOwnership) updateQuery.eq('user_id', registered.user_id);
      const { error } = await updateQuery;
      if (error) throw error;
      const registeredStreamId = (registered as { stream_id?: string | null } | null)?.stream_id;
      if (registeredStreamId) {
        await supabase.from('streams').update({ status: 'live' }).eq('id', registeredStreamId).eq('status', 'waiting');
      }
      return json({ success: true, allowed: true });
    }

    if (action === 'webhook_update') {
      const lookupQuery = supabase.from('rtmp_streams').select(hasOwnership ? 'user_id' : 'stream_key').eq('stream_key', streamKey);
      const { data: registered, error: lookupError } = await lookupQuery.maybeSingle();
      if (lookupError) throw lookupError;
      if (hasOwnership && !registered?.user_id) return json({ success: false, error: 'Stream key is not registered.' }, 404);
      const bitrate = Number(body.bitrate);
      const frameRate = Number(body.frame_rate);
      const updateQuery = supabase.from('rtmp_streams').update({
        status: 'connected',
        resolution: String(body.resolution ?? '').slice(0, 32) || null,
        video_codec: String(body.video_codec ?? '').slice(0, 32) || null,
        audio_codec: String(body.audio_codec ?? '').slice(0, 32) || null,
        bitrate: Number.isFinite(bitrate) && bitrate > 0 ? Math.round(bitrate) : null,
        frame_rate: Number.isFinite(frameRate) && frameRate > 0 ? frameRate : null,
      }).eq('stream_key', streamKey);
      if (hasOwnership) updateQuery.eq('user_id', registered.user_id);
      const { error } = await updateQuery;
      if (error) throw error;
      return json({ success: true, updated: true });
    }

    if (action === 'webhook_disconnect') {
      const lookupQuery = supabase.from('rtmp_streams').select(hasOwnership ? 'user_id' : 'stream_key').eq('stream_key', streamKey);
      const { data: registered, error: lookupError } = await lookupQuery.maybeSingle();
      if (lookupError) throw lookupError;
      if (hasOwnership && !registered?.user_id) return json({ success: false, error: 'Stream key is not registered.' }, 404);
      const updateQuery = supabase.from('rtmp_streams').update({ status: 'disconnected', disconnected_at: new Date().toISOString() }).eq('stream_key', streamKey);
      if (hasOwnership) updateQuery.eq('user_id', registered.user_id);
      const { error } = await updateQuery;
      if (error) throw error;
      return json({ success: true, disconnected: true });
    }

    return json({ success: false, error: `Unknown action: ${action}` }, 400);
  } catch (error) {
    console.error('RTMP verification failed:', error);
    return json({ success: false, error: 'RTMP verification failed.' }, 500);
  }
});