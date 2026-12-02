import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

export interface CurrencyConfig {
  code: string;
  symbol: string;
  name: string;
}

export interface StoreSettings {
  currency: CurrencyConfig;
  country: { code: string; name: string };
  business_address: {
    street: string;
    city: string;
    state: string;
    zip: string;
    country: string;
  };
}

const DEFAULT_SETTINGS: StoreSettings = {
  currency: { code: 'ZMW', symbol: 'K', name: 'Zambian Kwacha' },
  country: { code: 'ZM', name: 'Zambia' },
  business_address: {
    street: 'Cairo Road',
    city: 'Lusaka',
    state: 'Lusaka Province',
    zip: '10101',
    country: 'Zambia',
  },
};

export const AVAILABLE_CURRENCIES: CurrencyConfig[] = [
  { code: 'ZMW', symbol: 'K', name: 'Zambian Kwacha' },
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand' },
  { code: 'BWP', symbol: 'P', name: 'Botswana Pula' },
  { code: 'MWK', symbol: 'MK', name: 'Malawian Kwacha' },
  { code: 'TZS', symbol: 'TSh', name: 'Tanzanian Shilling' },
  { code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling' },
  { code: 'UGX', symbol: 'USh', name: 'Ugandan Shilling' },
  { code: 'NGN', symbol: 'N', name: 'Nigerian Naira' },
  { code: 'GHS', symbol: 'GH¢', name: 'Ghanaian Cedi' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
];

export const AVAILABLE_COUNTRIES = [
  { code: 'ZM', name: 'Zambia' },
  { code: 'ZW', name: 'Zimbabwe' },
  { code: 'ZA', name: 'South Africa' },
  { code: 'BW', name: 'Botswana' },
  { code: 'MW', name: 'Malawi' },
  { code: 'TZ', name: 'Tanzania' },
  { code: 'KE', name: 'Kenya' },
  { code: 'UG', name: 'Uganda' },
  { code: 'NG', name: 'Nigeria' },
  { code: 'GH', name: 'Ghana' },
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
];

let cachedSettings: StoreSettings | null = null;

export const fetchStoreSettings = async (): Promise<StoreSettings> => {
  if (cachedSettings) return cachedSettings;
  try {
    const { data } = await supabase.from('store_settings').select('key, value');
    if (data && data.length > 0) {
      const settings = { ...DEFAULT_SETTINGS };
      for (const row of data) {
        if (row.key === 'currency') settings.currency = row.value as CurrencyConfig;
        if (row.key === 'country') settings.country = row.value as { code: string; name: string };
        if (row.key === 'business_address') settings.business_address = row.value as any;
      }
      cachedSettings = settings;
      return settings;
    }
  } catch (err) {
    console.warn('Failed to fetch store settings:', err);
  }
  return DEFAULT_SETTINGS;
};

export const updateStoreSetting = async (key: string, value: any) => {
  const { error } = await supabase.from('store_settings').upsert(
    { key, value, updated_at: new Date().toISOString() },
    { onConflict: 'key' }
  );
  if (error) throw error;
  cachedSettings = null; // Invalidate cache
};

export const useStoreSettings = () => {
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStoreSettings().then(s => {
      setSettings(s);
      setLoading(false);
    });
  }, []);

  const formatPrice = (cents: number) => {
    const amount = (cents / 100).toFixed(2);
    return `${settings.currency.symbol}${amount}`;
  };

  return { settings, loading, formatPrice };
};
