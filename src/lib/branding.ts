import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

const BRANDING_EVENT = 'branding-updated';
const BRANDING_LOGO_BUCKET = 'store-logo';
const MAX_BRANDING_LOGO_SIZE = 2 * 1024 * 1024;
const ALLOWED_BRANDING_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MANAGED_BRANDING_LOGO_PATH = 'branding/logo';

export interface BrandingSettings {
  appName: string;
  tagline: string;
  slug: string;
  logoUrl: string;
  description: string;
}

export const DEFAULT_BRANDING: BrandingSettings = {
  appName: 'Vindi Stream',
  tagline: 'GLOBAL MARKETPLACE',
  slug: 'vindi-stream',
  logoUrl: '',
  description:
    'Vindi Stream is a global marketplace and business platform for live streaming, live chat rooms, school management, and an AI-powered marketing studio that helps businesses plan, create, and run autonomous marketing campaigns.',
};

export const getManagedBrandingLogoUrl = () => {
  const publicUrl = supabase.storage.from(BRANDING_LOGO_BUCKET).getPublicUrl(MANAGED_BRANDING_LOGO_PATH).data.publicUrl;
  return `${publicUrl}?v=${Date.now()}`;
};

const resolveBrandingLogoUrl = (value: unknown) => {
  if (typeof value !== 'string' || !value) return getManagedBrandingLogoUrl();
  if (value.includes(`/storage/v1/object/public/${BRANDING_LOGO_BUCKET}/`)) {
    return getManagedBrandingLogoUrl();
  }
  return value;
};

let cachedBranding: BrandingSettings | null = null;

export const fetchBrandingSettings = async (): Promise<BrandingSettings> => {
  if (cachedBranding) return cachedBranding;

  try {
    const { data } = await supabase
      .from('store_settings')
      .select('key, value')
      .in('key', [
        'branding_name',
        'branding_tagline',
        'branding_slug',
        'branding_logo_url',
        'branding_description',
      ]);

    const rows = data || [];
    const next: BrandingSettings = {
      appName: (rows.find((row) => row.key === 'branding_name')?.value as string) || DEFAULT_BRANDING.appName,
      tagline: (rows.find((row) => row.key === 'branding_tagline')?.value as string) || DEFAULT_BRANDING.tagline,
      slug: (rows.find((row) => row.key === 'branding_slug')?.value as string) || DEFAULT_BRANDING.slug,
      logoUrl: resolveBrandingLogoUrl(rows.find((row) => row.key === 'branding_logo_url')?.value),
      description:
        (rows.find((row) => row.key === 'branding_description')?.value as string) || DEFAULT_BRANDING.description,
    };

    cachedBranding = next;
    return next;
  } catch {
    return DEFAULT_BRANDING;
  }
};

export const updateBrandingSettings = async (settings: BrandingSettings) => {
  const payload = [
    { key: 'branding_name', value: settings.appName, updated_at: new Date().toISOString() },
    { key: 'branding_tagline', value: settings.tagline, updated_at: new Date().toISOString() },
    { key: 'branding_slug', value: settings.slug, updated_at: new Date().toISOString() },
    { key: 'branding_logo_url', value: settings.logoUrl, updated_at: new Date().toISOString() },
    { key: 'branding_description', value: settings.description, updated_at: new Date().toISOString() },
  ];

  const { error } = await supabase.from('store_settings').upsert(payload, { onConflict: 'key' });
  if (error) throw error;

  cachedBranding = settings;

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BRANDING_EVENT, { detail: settings }));
  }
};

export const uploadBrandingLogo = async (file: File): Promise<string> => {
  if (!ALLOWED_BRANDING_LOGO_TYPES.includes(file.type)) {
    throw new Error('Logo must be a PNG, JPEG, or WebP image.');
  }
  if (file.size > MAX_BRANDING_LOGO_SIZE) {
    throw new Error('Logo must be 2 MB or smaller.');
  }

  const { error } = await supabase.storage.from(BRANDING_LOGO_BUCKET).upload(MANAGED_BRANDING_LOGO_PATH, file, {
    cacheControl: '0',
    contentType: file.type,
    upsert: true,
  });

  if (error) throw error;
  return getManagedBrandingLogoUrl();
};

export const useBrandingSettings = () => {
  const [branding, setBranding] = useState<BrandingSettings>(DEFAULT_BRANDING);
  const [loadingBranding, setLoadingBranding] = useState(true);

  useEffect(() => {
    let mounted = true;
    const applyBranding = (value: BrandingSettings) => {
      if (!mounted) return;
      setBranding(value);
      setLoadingBranding(false);
    };

    fetchBrandingSettings().then(applyBranding);

    const handleBrandingUpdated = (event: Event) => {
      const customEvent = event as CustomEvent<BrandingSettings>;
      if (customEvent.detail) {
        cachedBranding = customEvent.detail;
        applyBranding(customEvent.detail);
        return;
      }

      cachedBranding = null;
      fetchBrandingSettings().then(applyBranding);
    };

    if (typeof window !== 'undefined') {
      window.addEventListener(BRANDING_EVENT, handleBrandingUpdated as EventListener);
    }

    return () => {
      mounted = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener(BRANDING_EVENT, handleBrandingUpdated as EventListener);
      }
    };
  }, []);

  return { branding, loadingBranding, setBranding };
};
