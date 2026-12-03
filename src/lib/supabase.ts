import { createClient } from '@supabase/supabase-js';
import { reportNetworkRequestFailure, reportNetworkRequestSuccess } from '@/lib/network/networkMonitor';

const viteSupabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const nextSupabaseUrl = import.meta.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const useViteSupabaseConfig = Boolean(viteSupabaseUrl);

export const SUPABASE_URL = useViteSupabaseConfig ? viteSupabaseUrl : nextSupabaseUrl;
export const SUPABASE_ANON_KEY = (
  useViteSupabaseConfig
    ? import.meta.env.VITE_SUPABASE_ANON_KEY
    : import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
)?.trim();

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    'Missing main Supabase config. Set both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, or both NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.'
  );
}

// supabase-js deletes the session on any non-retryable refresh error, and every query re-attempts a failed refresh.
// Only the user may sign out: report any failed refresh as a retryable 503 and pause refresh calls so the session survives.
let refreshPausedUntil = 0;
const monitoredFetch: typeof fetch = async (input, init) => {
  try {
    const response = await fetch(input, init);
    if (response.status >= 500) reportNetworkRequestFailure();
    else reportNetworkRequestSuccess();
    return response;
  } catch (error) {
    reportNetworkRequestFailure(true);
    throw error;
  }
};

const sessionSafeFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!url.includes('/auth/v1/token') || !url.includes('grant_type=refresh_token')) return monitoredFetch(input, init);

  const keepSession = () => new Response(JSON.stringify({ message: 'Token refresh unavailable; session kept' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  if (Date.now() < refreshPausedUntil) return keepSession();
  try {
    const response = await monitoredFetch(input, init);
    if (response.ok) return response;
  } catch {
    // Network failure: fall through and keep the session.
  }
  refreshPausedUntil = Date.now() + 5 * 60_000;
  return keepSession();
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    // No background refresh timer; a token is only refreshed on demand when it has expired.
    autoRefreshToken: false,
    persistSession: true,
    detectSessionInUrl: true,
  },
  global: { fetch: sessionSafeFetch },
});

/**
 * Returns the current session, or null when signed out. getSession() already refreshes a
 * near-expiry token once (de-duplicated), so callers must not trigger their own refreshes:
 * parallel manual refreshes hit Supabase's rate limit (429) and end the session.
 * Throws only if the token is truly expired and could not be refreshed; never signs out.
 */
export const ensureFreshSession = async () => {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session) return null;

  if ((session.expires_at ?? 0) <= Math.floor(Date.now() / 1000)) {
    throw new Error('Session expired. Please sign in again.');
  }
  return session;
};

export const invokeSupabaseFunction = async <T = any>(functionName: string, payload: unknown, accessToken?: string): Promise<T> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_ANON_KEY,
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const response = await fetch(`${SUPABASE_URL}/functions/v1/${functionName}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error || data?.message || `Function ${functionName} request failed with status ${response.status}`);
  }
  // A 2xx with a non-JSON/empty body means the function returned nothing usable — surface that
  // instead of handing callers a null they will dereference.
  if (data == null) {
    throw new Error(`Function ${functionName} returned an empty or non-JSON response (HTTP ${response.status}). Redeploy the function and check its logs.`);
  }

  return data as T;
};

export default supabase;