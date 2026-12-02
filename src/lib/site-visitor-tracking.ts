import { supabase } from '@/lib/supabase';
import { getMarketingAttribution } from '@/lib/marketingAttribution';

const SESSION_KEY = 'site_visitor_session_id';
const SESSION_INIT_KEY = 'site_visitor_session_initialized';
const GEO_CACHE_KEY = 'site_visitor_geo_cache';
const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const TRACKING_DISABLED_KEY = 'site_visitor_tracking_disabled';
let visitorTrackingWarned = false;

type VisitorGeo = {
  country?: string | null;
  countryCode?: string | null;
  region?: string | null;
  city?: string | null;
  ipAddress?: string | null;
};

export type VisitorEventType = 'session_start' | 'page_view' | 'user_action' | 'conversion';

const isBrowser = typeof window !== 'undefined';

const safeLocalStorageGet = (key: string): string | null => {
  if (!isBrowser) return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const safeLocalStorageSet = (key: string, value: string) => {
  if (!isBrowser) return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage write failures.
  }
};

const safeSessionStorageGet = (key: string): string | null => {
  if (!isBrowser) return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

const safeSessionStorageSet = (key: string, value: string) => {
  if (!isBrowser) return;
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore session storage write failures.
  }
};

const getPersistedTrackingDisabled = (): boolean => {
  return safeLocalStorageGet(TRACKING_DISABLED_KEY) === '1';
};

let visitorTrackingEnabled = !getPersistedTrackingDisabled();

export const getVisitorSessionId = (): string => {
  const existing = safeSessionStorageGet(SESSION_KEY);
  if (existing) return existing;

  const id = `site-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  safeSessionStorageSet(SESSION_KEY, id);
  return id;
};

const getCachedGeo = (): VisitorGeo | null => {
  const raw = safeLocalStorageGet(GEO_CACHE_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as { expiresAt: number; data: VisitorGeo };
    if (!parsed?.expiresAt || Date.now() > parsed.expiresAt) return null;
    return parsed.data || null;
  } catch {
    return null;
  }
};

const setCachedGeo = (data: VisitorGeo) => {
  const payload = {
    expiresAt: Date.now() + GEO_CACHE_TTL_MS,
    data,
  };
  safeLocalStorageSet(GEO_CACHE_KEY, JSON.stringify(payload));
};

const fetchGeo = async (): Promise<VisitorGeo> => {
  const cached = getCachedGeo();
  if (cached) return cached;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);

    const res = await fetch('https://ipapi.co/json/', { signal: controller.signal });
    clearTimeout(timeout);

    if (!res.ok) return {};
    const data = await res.json();

    const geo: VisitorGeo = {
      country: data?.country_name || null,
      countryCode: data?.country_code || null,
      region: data?.region || null,
      city: data?.city || null,
      ipAddress: data?.ip || null,
    };

    setCachedGeo(geo);
    return geo;
  } catch {
    return {};
  }
};

export const getVisitorLocation = async (): Promise<Pick<VisitorGeo, 'country' | 'countryCode' | 'region' | 'city'>> => {
  const { country, countryCode, region, city } = await fetchGeo();
  return { country, countryCode, region, city };
};

export const trackSiteEvent = async (
  eventType: VisitorEventType,
  actionName?: string,
  metadata?: Record<string, unknown>,
  userId?: string | null,
) => {
  if (!visitorTrackingEnabled) return;

  try {
    const visitorSessionId = getVisitorSessionId();
    const geo = await fetchGeo();

    const payload = {
      visitor_session_id: visitorSessionId,
      user_id: userId || null,
      event_type: eventType,
      action_name: actionName || null,
      path: isBrowser ? window.location.pathname : null,
      referrer: isBrowser ? document.referrer || null : null,
      country: geo.country || null,
      country_code: geo.countryCode || null,
      region: geo.region || null,
      city: geo.city || null,
      ip_address: geo.ipAddress || null,
      user_agent: isBrowser ? navigator.userAgent : null,
      metadata: {
        ...(metadata || {}),
        attribution: getMarketingAttribution(),
        language: isBrowser ? navigator.language : null,
        timezone: isBrowser ? Intl.DateTimeFormat().resolvedOptions().timeZone : null,
        viewport: isBrowser ? { width: window.innerWidth, height: window.innerHeight } : null,
      },
    };

    const { error, status } = await supabase.from('site_visitor_events').insert(payload);
    if (!error) {
      console.debug('Visitor event tracked successfully:', payload.event_type);
      return;
    }

    const message = `${error.message || ''} ${error.details || ''}`.toLowerCase();
    const missingTable =
      status === 404 ||
      error.code === '42P01' ||
      message.includes('site_visitor_events') ||
      message.includes('relation') ||
      message.includes('does not exist') ||
      message.includes('not found');

    const authError =
      status === 401 ||
      status === 403 ||
      error.code === 'PGRST' ||
      message.includes('not authenticated') ||
      message.includes('permission denied');

    if (missingTable) {
      visitorTrackingEnabled = false;
      safeLocalStorageSet(TRACKING_DISABLED_KEY, '1');
      if (!visitorTrackingWarned) {
        visitorTrackingWarned = true;
        console.debug('Visitor tracking disabled: site_visitor_events table not available. Run migrations on Supabase dashboard.');
      }
      return;
    }

    if (authError) {
      // Auth errors are expected for unauthenticated users, just log silently
      console.debug('Visitor tracking insert auth error (expected for unauthenticated):', message);
      return;
    }

    console.warn('Visitor tracking insert error:', { status, code: error.code, message });
  } catch (error) {
    console.warn('Visitor event tracking failed:', error);
  }
};

export const initVisitorSessionTracking = async (userId?: string | null) => {
  if (!isBrowser) return;

  const initialized = safeSessionStorageGet(SESSION_INIT_KEY);
  if (initialized) return;

  safeSessionStorageSet(SESSION_INIT_KEY, '1');
  await trackSiteEvent('session_start', 'session_initialized', { source: 'app_init' }, userId);
};

export const trackPageView = async (viewName: string, userId?: string | null) => {
  await trackSiteEvent('page_view', viewName, { view: viewName }, userId);
};

export const setupAutoActionTracking = (getUserId?: () => string | null) => {
  if (!isBrowser) return () => {};

  const handleClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const actionNode = target.closest('button, a, [data-track-action]') as HTMLElement | null;
    if (!actionNode) return;

    const explicitAction = actionNode.getAttribute('data-track-action');
    const label =
      explicitAction ||
      actionNode.getAttribute('aria-label') ||
      actionNode.textContent?.trim().slice(0, 80) ||
      'unknown_action';

    const tag = actionNode.tagName.toLowerCase();
    const actionName = tag === 'a' ? `link:${label}` : tag === 'button' ? `button:${label}` : `action:${label}`;

    trackSiteEvent('user_action', actionName, {
      tag,
      id: actionNode.id || null,
      className: actionNode.className || null,
    }, getUserId ? getUserId() : null).catch(() => {});
  };

  document.addEventListener('click', handleClick, true);
  return () => document.removeEventListener('click', handleClick, true);
};
