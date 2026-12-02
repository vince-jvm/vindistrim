export const getSiteOrigin = (): string => {
  try {
    // Prefer explicit Vite env var if provided at build time
    // Support both VITE_SITE_URL and NEXT_PUBLIC_SITE_URL for compatibility
    const envOrigin = (import.meta as any).env?.VITE_SITE_URL || (import.meta as any).env?.NEXT_PUBLIC_SITE_URL;
    if (envOrigin && typeof envOrigin === 'string' && envOrigin.trim()) return envOrigin.replace(/\/$/, '');
  } catch (e) {
    // ignore
  }

  if (typeof window !== 'undefined' && window.location && window.location.origin) {
    return window.location.origin.replace(/\/$/, '');
  }

  // Fallback
  return 'https://vindistream.com';
};

export default getSiteOrigin;
