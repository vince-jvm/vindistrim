import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { AceStepMusicProvider, MusicProviderError, type MusicProviderTrack } from '../_shared/musicProvider.ts';

declare const EdgeRuntime: { waitUntil(task: Promise<unknown>): void };

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
};
const maxRequestBytes = 32 * 1024;
const maxAudioBytes = 50 * 1024 * 1024;
const durationOptions = new Set([30, 60, 90]);
const methods = new Set(['description', 'lyrics', 'instrumental']);
const moods = new Set(['Energetic', 'Inspirational', 'Happy', 'Emotional', 'Professional', 'Relaxed', 'Celebratory']);
const purposes = new Set([
  'Business promotion',
  'Product advertisement',
  'Brand jingle',
  'Social media content',
  'Background music for a video advert',
  'General music',
]);

type TrackRow = MusicProviderTrack & {
  user_id: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  storage_path: string | null;
  provider: string;
  provider_model: string;
  provider_job_id: string | null;
  mime_type: string | null;
  duration_ms: number | null;
  file_size: number | null;
  error_message: string | null;
  license_metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const publicTrack = (track: TrackRow) => ({
  id: track.id,
  title: track.title,
  method: track.method,
  genre: track.genre,
  mood: track.mood,
  purpose: track.purpose,
  language: track.language,
  duration_seconds: track.duration_seconds,
  description: track.description,
  lyrics: track.lyrics,
  brand_name: track.brand_name,
  mention_brand: track.mention_brand,
  provider: track.provider,
  provider_model: track.provider_model,
  status: track.status,
  mime_type: track.mime_type,
  duration_ms: track.duration_ms,
  file_size: track.file_size,
  error_message: track.error_message,
  license_metadata: track.license_metadata,
  created_at: track.created_at,
  updated_at: track.updated_at,
});

async function requireAdmin(request: Request, db: SupabaseClient) {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { user: null, error: json({ error: 'Authentication required.' }, 401) };

  const { data: auth, error: authError } = await db.auth.getUser(token);
  if (authError || !auth.user) return { user: null, error: json({ error: 'Your session is invalid or expired.' }, 401) };

  const { data: profile, error: profileError } = await db
    .from('users')
    .select('is_admin, role')
    .eq('id', auth.user.id)
    .maybeSingle();
  if (profileError) return { user: null, error: json({ error: 'Unable to verify administrator access.' }, 503) };
  if (profile?.is_admin !== true && profile?.role !== 'admin') {
    return { user: null, error: json({ error: 'Administrator access is required.' }, 403) };
  }
  return { user: auth.user, error: null };
}

async function readRequestBody(request: Request) {
  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (declaredLength > maxRequestBytes) return { body: null, response: json({ error: 'The request is too large.' }, 413) };
  const reader = request.body?.getReader();
  if (!reader) return { body: null, response: json({ error: 'A request body is required.' }, 400) };
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxRequestBytes) {
      await reader.cancel();
      return { body: null, response: json({ error: 'The request is too large.' }, 413) };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { body: JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>, response: null };
  } catch {
    return { body: null, response: json({ error: 'A valid JSON request body is required.' }, 400) };
  }
}

function validateGeneration(input: Record<string, unknown>) {
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  const method = input.method;
  const genre = typeof input.genre === 'string' ? input.genre.trim() : '';
  const mood = input.mood;
  const purpose = input.purpose;
  const language = typeof input.language === 'string' ? input.language.trim() : '';
  const duration = Number(input.duration_seconds);
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  const lyrics = typeof input.lyrics === 'string' ? input.lyrics.trim() : '';
  const brandName = typeof input.brand_name === 'string' ? input.brand_name.trim() : '';
  const mentionBrand = input.mention_brand === true;
  const idempotencyKey = typeof input.idempotency_key === 'string' ? input.idempotency_key : '';

  if (!title || title.length > 120) return { error: 'Track title is required and must be 120 characters or fewer.' };
  if (typeof method !== 'string' || !methods.has(method)) return { error: 'Choose a supported music creation method.' };
  if (!genre || genre.length > 100) return { error: 'Choose a genre of 100 characters or fewer.' };
  if (typeof mood !== 'string' || !moods.has(mood)) return { error: 'Choose a supported mood.' };
  if (typeof purpose !== 'string' || !purposes.has(purpose)) return { error: 'Choose a supported purpose.' };
  if (!language || language.length > 60) return { error: 'Choose a language of 60 characters or fewer.' };
  if (!durationOptions.has(duration)) return { error: 'Choose a supported duration: 30, 60, or 90 seconds.' };
  if (method === 'lyrics') {
    const lines = lyrics.split(/\r?\n/);
    if (!lyrics) return { error: 'Enter lyrics before generating a song.' };
    if (lyrics.length > 6000 || lines.length > 30 || lines.some((line) => line.length > 200)) {
      return { error: 'Lyrics must be 6,000 characters or fewer, with at most 30 lines and 200 characters per line.' };
    }
  } else if (!description || description.length > 4000) {
    return { error: 'Enter a music description of 4,000 characters or fewer.' };
  }
  if (brandName.length > 100) return { error: 'Business or campaign name must be 100 characters or fewer.' };
  if (mentionBrand && !brandName) return { error: 'Enter a business or campaign name before asking the vocals to mention it.' };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
    return { error: 'The request key is invalid. Please try again.' };
  }

  return {
    value: {
      title,
      method,
      genre,
      mood,
      purpose,
      language,
      duration_seconds: duration,
      description,
      lyrics,
      brand_name: brandName,
      mention_brand: mentionBrand,
      idempotency_key: idempotencyKey,
    },
  };
}

function getErrorMessage(status: number) {
  if (status === 413) return 'The generated audio exceeded the 50 MB storage limit.';
  if (status === 401 || status === 403) return 'The ACE-Step server rejected its credentials. Ask an administrator to verify ACESTEP_API_KEY.';
  if (status === 422) return 'ACE-Step could not use this brief. Review it and submit a new generation.';
  if (status === 429) return 'The ACE-Step server is busy. Wait before submitting another generation.';
  if (status === 504) return 'ACE-Step took too long to finish this track. Check server capacity before trying again.';
  return 'ACE-Step could not complete this generation. No automatic retry was made.';
}

async function failTrack(db: SupabaseClient, trackId: string, message: string) {
  try {
    const { error } = await db.from('music_maker_tracks').update({
      status: 'failed',
      error_message: message,
      updated_at: new Date().toISOString(),
    }).eq('id', trackId).in('status', ['queued', 'processing']);
    if (error) console.error('Music Maker failure status could not be saved', error.code || 'unknown');
  } catch (error) {
    console.error('Music Maker failure status could not be saved', error instanceof Error ? error.name : 'unknown');
  }
}

async function generateTrack(db: SupabaseClient, track: TrackRow, apiUrl: string, apiKey: string) {
  const { data: claimed, error: claimError } = await db.from('music_maker_tracks').update({
    status: 'processing',
    updated_at: new Date().toISOString(),
  }).eq('id', track.id).eq('status', 'queued').select('id').maybeSingle();
  if (claimError || !claimed) throw new Error('Could not claim the music generation job.');

  let generated: Awaited<ReturnType<AceStepMusicProvider['createGeneration']>>;
  try {
    generated = await new AceStepMusicProvider(apiUrl, apiKey).createGeneration(
      track,
      AbortSignal.timeout(120_000),
    );
  } catch (error) {
    await failTrack(db, track.id, error instanceof MusicProviderError
        ? getErrorMessage(error.status)
        : 'The ACE-Step server timed out or could not be reached. No automatic retry was made.');
    return;
  }

  const audio = generated.audio;
  if (!audio.byteLength || audio.byteLength > maxAudioBytes) {
    await failTrack(db, track.id, 'The generated audio was empty or exceeded the 50 MB storage limit.');
    return;
  }

  const storagePath = `${track.user_id}/${track.id}.mp3`;
  const { error: uploadError } = await db.storage.from('music-maker').upload(storagePath, audio, {
    contentType: 'audio/mpeg',
    upsert: false,
  });
  if (uploadError) {
    await failTrack(db, track.id, 'Audio was generated, but could not be saved to the private music library.');
    return;
  }

  const { data: updated, error: updateError } = await db.from('music_maker_tracks').update({
    status: 'completed',
    storage_path: storagePath,
    provider_job_id: generated.providerJobId,
    mime_type: 'audio/mpeg',
    duration_ms: Number(track.duration_seconds) * 1000,
    file_size: audio.byteLength,
    error_message: null,
    license_metadata: {
      model_license_url: 'https://github.com/ACE-Step/ACE-Step-1.5/blob/main/LICENSE',
      commercial_use_note: 'Review the licenses for the model code, downloaded weights, and dependencies before commercial use.',
    },
    updated_at: new Date().toISOString(),
  }).eq('id', track.id).eq('status', 'processing').select('id').maybeSingle();
  if (updateError || !updated) {
    const { error: cleanupError } = await db.storage.from('music-maker').remove([storagePath]);
    if (cleanupError) console.error('Music Maker generated audio cleanup failed', cleanupError.name || 'unknown');
    if (updateError) console.error('Music Maker completion record could not be saved', updateError.code || 'unknown');
    throw new Error('Could not save the generated audio record.');
  }
}

async function runGeneration(db: SupabaseClient, track: TrackRow, apiUrl: string, apiKey: string) {
  try {
    await generateTrack(db, track, apiUrl, apiKey);
  } catch (error) {
    await failTrack(db, track.id, 'Music generation could not be completed. No automatic retry was made.');
    console.error('Music Maker background task failed', error instanceof Error ? error.name : 'unknown');
  }
}

async function handleRequest(request: Request, db: SupabaseClient, userId: string, route: string[]) {
  const [resource, id, action] = route;
  if (resource === 'generations' && request.method === 'POST' && !id) {
    if (Deno.env.get('MUSIC_GENERATION_ENABLED') !== 'true') {
      return json({ error: 'Music generation is disabled. Set MUSIC_GENERATION_ENABLED=true in Supabase function secrets to enable it.' }, 503);
    }
    const apiUrl = Deno.env.get('ACESTEP_API_URL');
    const apiKey = Deno.env.get('ACESTEP_API_KEY');
    if (!apiUrl || !apiKey) {
      return json({ error: 'Music generation is not configured. Set ACESTEP_API_URL and ACESTEP_API_KEY as Supabase function secrets.' }, 503);
    }
    try {
      const endpoint = new URL(apiUrl);
      if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
        return json({ error: 'ACESTEP_API_URL must be an HTTPS URL without credentials or query parameters.' }, 503);
      }
    } catch {
      return json({ error: 'ACESTEP_API_URL must be a valid HTTPS URL.' }, 503);
    }
    if (typeof EdgeRuntime === 'undefined') return json({ error: 'Background generation is unavailable in this environment.' }, 503);

    const parsed = await readRequestBody(request);
    if (parsed.response) return parsed.response;
    const validated = validateGeneration(parsed.body || {});
    if (validated.error) return json({ error: validated.error }, 400);

    const { data: reservation, error: reservationError } = await db.rpc('reserve_music_maker_generation', {
      p_user_id: userId,
      p_idempotency_key: validated.value.idempotency_key,
      p_track: validated.value,
    }).single();
    if (reservationError || !reservation) {
      console.error('Music Maker job reservation failed', reservationError?.code || 'unknown');
      return json({ error: 'The generation request could not be saved. Please try again.' }, 503);
    }
    if (!reservation.allowed) return json({ error: reservation.message || 'Daily music generation limit reached.' }, 429);

    const { data: track, error: trackError } = await db
      .from('music_maker_tracks')
      .select('*')
      .eq('id', reservation.track_id)
      .eq('user_id', userId)
      .single();
    if (trackError || !track) return json({ error: 'The generation request could not be loaded.' }, 503);
    if (reservation.created) EdgeRuntime.waitUntil(runGeneration(db, track as TrackRow, apiUrl, apiKey));
    return json({ data: publicTrack(track as TrackRow), reused: !reservation.created }, 202);
  }

  if (resource === 'tracks' && request.method === 'GET' && !id) {
    const params = new URL(request.url).searchParams;
    const limit = Number(params.get('limit') || 50);
    const offset = Number(params.get('offset') || 0);
    const search = (params.get('search') || '').trim();
    const status = params.get('status');
    if (!Number.isInteger(limit) || limit < 1 || limit > 100 || !Number.isInteger(offset) || offset < 0 || offset > 1_000_000) {
      return json({ error: 'Invalid library pagination values.' }, 400);
    }
    if (search.length > 100) return json({ error: 'Search text must be 100 characters or fewer.' }, 400);
    if (status && !['queued', 'processing', 'completed', 'failed'].includes(status)) {
      return json({ error: 'Invalid track status filter.' }, 400);
    }
    let query = db.from('music_maker_tracks').select('*', { count: 'exact' }).eq('user_id', userId);
    if (status) query = query.eq('status', status);
    if (search) query = query.ilike('title', `%${search}%`);
    const { data, error, count } = await query.order('created_at', { ascending: false }).range(offset, offset + limit - 1);
    if (error) return json({ error: 'The music library could not be loaded.' }, 503);
    return json({ data: (data || []).map((track) => publicTrack(track as TrackRow)), total: count || 0, limit, offset });
  }

  if (resource === 'generations' && request.method === 'GET' && id && !action) {
    const { data, error } = await db.from('music_maker_tracks').select('*')
      .eq('id', id).eq('user_id', userId).maybeSingle();
    if (error) return json({ error: 'Generation status could not be loaded.' }, 503);
    if (!data) return json({ error: 'Generation not found.' }, 404);
    return json({ data: publicTrack(data as TrackRow) });
  }

  if (resource === 'tracks' && request.method === 'GET' && id && !action) {
    const { data, error } = await db.from('music_maker_tracks').select('*')
      .eq('id', id).eq('user_id', userId).maybeSingle();
    if (error) return json({ error: 'Track details could not be loaded.' }, 503);
    if (!data) return json({ error: 'Track not found.' }, 404);
    return json({ data: publicTrack(data as TrackRow) });
  }

  if (resource === 'tracks' && id && action === 'audio' && request.method === 'GET') {
    const { data: track, error } = await db.from('music_maker_tracks').select('id, storage_path, status, user_id')
      .eq('id', id).eq('user_id', userId).maybeSingle();
    if (error) return json({ error: 'The audio could not be loaded.' }, 503);
    if (!track || track.status !== 'completed' || !track.storage_path) return json({ error: 'Audio is not available for this track.' }, 404);
    const { data: audio, error: downloadError } = await db.storage.from('music-maker').download(track.storage_path);
    if (downloadError || !audio) return json({ error: 'The private audio file could not be loaded.' }, 503);
    return new Response(audio, {
      headers: {
        ...corsHeaders,
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(audio.size),
        'Content-Disposition': `inline; filename="music-${track.id}.mp3"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  if (resource === 'tracks' && request.method === 'PATCH' && id && !action) {
    const parsed = await readRequestBody(request);
    if (parsed.response) return parsed.response;
    const title = typeof parsed.body?.title === 'string' ? parsed.body.title.trim() : '';
    if (!title || title.length > 120) return json({ error: 'Track title is required and must be 120 characters or fewer.' }, 400);
    const { data, error } = await db.from('music_maker_tracks').update({
      title,
      updated_at: new Date().toISOString(),
    }).eq('id', id).eq('user_id', userId).select('*').maybeSingle();
    if (error) return json({ error: 'The track title could not be updated.' }, 503);
    if (!data) return json({ error: 'Track not found.' }, 404);
    return json({ data: publicTrack(data as TrackRow) });
  }

  if (resource === 'tracks' && request.method === 'DELETE' && id && !action) {
    const { data: track, error } = await db.from('music_maker_tracks').select('*')
      .eq('id', id).eq('user_id', userId).maybeSingle();
    if (error) return json({ error: 'The track could not be loaded for deletion.' }, 503);
    if (!track) return json({ error: 'Track not found.' }, 404);
    if (track.status === 'queued' || track.status === 'processing') {
      return json({ error: 'Wait for generation to finish before deleting this track.' }, 409);
    }
    if (track.storage_path) {
      const { error: storageError } = await db.storage.from('music-maker').remove([track.storage_path]);
      if (storageError) return json({ error: 'The audio file could not be deleted. The library entry was kept.' }, 503);
    }
    const { error: deleteError } = await db.from('music_maker_tracks').delete().eq('id', id).eq('user_id', userId);
    if (deleteError) return json({ error: 'The track record could not be deleted.' }, 503);
    return json({ success: true });
  }

  return json({ error: 'Music Maker route not found.' }, 404);
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'Music Maker server configuration is incomplete.' }, 503);

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let auth: Awaited<ReturnType<typeof requireAdmin>>;
  try {
    auth = await requireAdmin(request, db);
  } catch {
    console.error('Music Maker administrator authentication could not be verified');
    return json({ error: 'Unable to verify administrator access.' }, 503);
  }
  if (auth.error || !auth.user) return auth.error || json({ error: 'Authentication required.' }, 401);

  const segments = new URL(request.url).pathname.split('/').filter(Boolean);
  const resourceIndex = segments.lastIndexOf('music-maker');
  const route = resourceIndex < 0 ? [] : segments.slice(resourceIndex + 1);
  try {
    return await handleRequest(request, db, auth.user.id, route);
  } catch (error) {
    console.error('Music Maker request failed', error instanceof Error ? error.name : 'unknown');
    return json({ error: 'The Music Maker request could not be completed.' }, 500);
  }
});
