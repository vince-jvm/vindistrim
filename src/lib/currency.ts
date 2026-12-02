export interface Currency {
  code: string;
  symbol: string;
  name: string;
  minorUnit: number;
}

export const CURRENCIES: Currency[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', minorUnit: 2 },
  { code: 'ZMW', symbol: 'K', name: 'Zambian Kwacha', minorUnit: 2 },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', minorUnit: 2 },
  { code: 'BWP', symbol: 'P', name: 'Botswana Pula', minorUnit: 2 },
  { code: 'MWK', symbol: 'MK', name: 'Malawian Kwacha', minorUnit: 2 },
  { code: 'TZS', symbol: 'TSh', name: 'Tanzanian Shilling', minorUnit: 2 },
  { code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling', minorUnit: 2 },
  { code: 'UGX', symbol: 'USh', name: 'Ugandan Shilling', minorUnit: 2 },
  { code: 'NGN', symbol: 'N', name: 'Nigerian Naira', minorUnit: 2 },
  { code: 'GHS', symbol: 'GH¢', name: 'Ghanaian Cedi', minorUnit: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', minorUnit: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', minorUnit: 2 },
];

// Rates are relative to USD and are intentionally centralized for replacement by a server-managed rate source.
export const USD_RATES: Record<string, number> = {
  USD: 1,
  ZMW: 27.5,
  ZAR: 18.2,
  BWP: 13.7,
  MWK: 1730,
  TZS: 2650,
  KES: 129,
  UGX: 3700,
  NGN: 1550,
  GHS: 15.5,
  GBP: 0.79,
  EUR: 0.92,
};

const LEGACY_CODES: Record<string, string> = { ZR: 'ZAR', EURO: 'EUR' };

export function normalizeCurrencyCode(code?: string | null): string {
  const normalized = (code || 'USD').trim().toUpperCase();
  return LEGACY_CODES[normalized] || (CURRENCIES.some(currency => currency.code === normalized) ? normalized : 'USD');
}

export function getCurrency(code?: string | null): Currency {
  return CURRENCIES.find(currency => currency.code === normalizeCurrencyCode(code)) || CURRENCIES[0];
}

export function convertMinorUnits(amount: number, fromCode: string, toCode: string): number {
  const from = normalizeCurrencyCode(fromCode);
  const to = normalizeCurrencyCode(toCode);
  if (from === to) return Math.round(amount);
  const usdAmount = amount / 100 / USD_RATES[from];
  return Math.round(usdAmount * USD_RATES[to] * 100);
}

export function formatMinorUnits(amount: number | null | undefined, currencyCode?: string | null): string {
  const currency = getCurrency(currencyCode);
  return `${currency.symbol}${(Number(amount || 0) / 100).toFixed(currency.minorUnit)}`;
}
