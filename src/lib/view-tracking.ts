import { supabase } from '@/lib/supabase';

const SESSION_KEY = 'viewer_session_id';
const COOLDOWN_PREFIX = 'view_tracked:';
const TRACK_COOLDOWN_MS = 30 * 60 * 1000;

const isBrowser = typeof window !== 'undefined';

const getViewerSessionId = () => {
  if (!isBrowser) return `srv-${Date.now()}`;

  const existing = window.localStorage.getItem(SESSION_KEY);
  if (existing) return existing;

  const id = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  window.localStorage.setItem(SESSION_KEY, id);
  return id;
};

const shouldTrack = (key: string) => {
  if (!isBrowser) return true;

  const storageKey = `${COOLDOWN_PREFIX}${key}`;
  const raw = window.localStorage.getItem(storageKey);
  const now = Date.now();

  if (raw) {
    const last = Number(raw);
    if (Number.isFinite(last) && now - last < TRACK_COOLDOWN_MS) {
      return false;
    }
  }

  window.localStorage.setItem(storageKey, String(now));
  return true;
};

export const trackStreamView = async (streamId: string, source: string, embedded: boolean) => {
  if (!streamId || !shouldTrack(`stream:${streamId}`)) return;

  const viewerSessionId = getViewerSessionId();
  await supabase.rpc('increment_stream_view', {
    p_stream_id: streamId,
    p_viewer_session_id: viewerSessionId,
    p_source: source,
    p_embedded: embedded,
  });
};

export const trackVideoView = async (videoId: string, source: string, embedded: boolean) => {
  if (!videoId || !shouldTrack(`video:${videoId}`)) return;

  const viewerSessionId = getViewerSessionId();
  await supabase.rpc('increment_video_view', {
    p_video_id: videoId,
    p_viewer_session_id: viewerSessionId,
    p_source: source,
    p_embedded: embedded,
  });
};
