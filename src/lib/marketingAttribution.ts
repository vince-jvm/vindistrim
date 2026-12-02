export interface MarketingAttribution {
  source?: string;
  medium?: string;
  campaign?: string;
  content?: string;
  term?: string;
  referrer?: string;
}

const STORAGE_KEY = 'site_marketing_attribution';
const trackedParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;
const attributionFields = ['source', 'medium', 'campaign', 'content', 'term', 'referrer'] as const;
const valueLimit = 100;
const isBrowser = typeof window !== 'undefined';

const cleanValue = (value: string | null): string | undefined => {
  const cleaned = value
    ?.split('')
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && (code < 127 || code > 159);
    })
    .join('')
    .trim()
    .slice(0, valueLimit);
  return cleaned || undefined;
};

export const parseMarketingAttribution = (search: string, referrer: string | null): MarketingAttribution => {
  const params = new URLSearchParams(search);
  const attribution: MarketingAttribution = {};
  const fields = ['source', 'medium', 'campaign', 'content', 'term'] as const;

  fields.forEach((field, index) => {
    const value = cleanValue(params.get(trackedParams[index]));
    if (value) attribution[field] = value;
  });

  if (referrer) {
    try {
      attribution.referrer = cleanValue(new URL(referrer).hostname);
    } catch {
      // Ignore malformed referrers rather than persisting arbitrary URLs.
    }
  }

  return attribution;
};

export const getMarketingAttribution = (): MarketingAttribution => {
  if (!isBrowser) return {};

  const saved: MarketingAttribution = {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      for (const field of attributionFields) {
        const value = record[field];
        if (typeof value === 'string') saved[field] = cleanValue(value) || undefined;
      }
    }
  } catch {
    // Attribution is optional; continue without stored values when storage is unavailable.
  }

  const search = window.location.search;
  const params = new URLSearchParams(search);
  const incoming = parseMarketingAttribution(search, document.referrer);
  const hasCampaignParams = trackedParams.some((param) => cleanValue(params.get(param)));
  const attribution = hasCampaignParams
    ? { referrer: saved.referrer || incoming.referrer, ...incoming }
    : Object.keys(saved).length ? saved : incoming;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(attribution));
  } catch {
    // The current page can still use the in-memory attribution.
  }

  return attribution;
};
