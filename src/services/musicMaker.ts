import { ensureFreshSession, SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/supabase';

export interface MusicTrack {
  id: string;
  title: string;
  method: 'description' | 'lyrics' | 'instrumental';
  genre: string;
  mood: string;
  purpose: string;
  language: string;
  duration_seconds: number;
  description: string;
  lyrics: string;
  brand_name: string;
  mention_brand: boolean;
  provider: string;
  provider_model: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  mime_type: string | null;
  duration_ms: number | null;
  file_size: number | null;
  error_message: string | null;
  license_metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface CreateMusicGenerationInput {
  title: string;
  method: MusicTrack['method'];
  genre: string;
  mood: string;
  purpose: string;
  language: string;
  duration_seconds: number;
  description: string;
  lyrics: string;
  brand_name: string;
  mention_brand: boolean;
  idempotency_key: string;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = await ensureFreshSession();
  if (!session) throw new Error('Sign in with an administrator account to use Music Maker.');

  const headers = new Headers(init.headers);
  headers.set('apikey', SUPABASE_ANON_KEY);
  headers.set('Authorization', `Bearer ${session.access_token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  const response = await fetch(`${SUPABASE_URL}/functions/v1/music-maker/${path}`, { ...init, headers });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || `Music Maker request failed (${response.status}).`);
  }
  return await response.json() as T;
}

export async function getMusicTracks(options: {
  limit?: number;
  offset?: number;
  search?: string;
  status?: string;
} = {}): Promise<{ data: MusicTrack[]; total: number }> {
  const params = new URLSearchParams({
    limit: String(options.limit ?? 100),
    offset: String(options.offset ?? 0),
  });
  if (options.search?.trim()) params.set('search', options.search.trim());
  if (options.status && options.status !== 'all') params.set('status', options.status);
  return request<{ data: MusicTrack[]; total: number }>(`tracks?${params.toString()}`);
}

export async function createMusicGeneration(input: CreateMusicGenerationInput): Promise<MusicTrack> {
  const result = await request<{ data: MusicTrack }>('generations', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return result.data;
}

export async function getMusicGeneration(id: string): Promise<MusicTrack> {
  const result = await request<{ data: MusicTrack }>(`generations/${encodeURIComponent(id)}`);
  return result.data;
}

export async function getMusicTrackAudio(id: string): Promise<Blob> {
  const session = await ensureFreshSession();
  if (!session) throw new Error('Sign in with an administrator account to listen to this track.');
  const response = await fetch(`${SUPABASE_URL}/functions/v1/music-maker/tracks/${encodeURIComponent(id)}/audio`, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${session.access_token}`,
    },
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || `Audio request failed (${response.status}).`);
  }
  return response.blob();
}

export async function renameMusicTrack(id: string, title: string): Promise<MusicTrack> {
  const result = await request<{ data: MusicTrack }>(`tracks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ title }),
  });
  return result.data;
}

export async function deleteMusicTrack(id: string): Promise<void> {
  await request<{ success: true }>(`tracks/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
