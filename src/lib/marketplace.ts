export const STORE_CATEGORIES = [
  { value: 'groceries', label: 'Groceries' },
  { value: 'clothing', label: 'Clothing' },
  { value: 'accessories', label: 'Accessories' },
  { value: 'shoes', label: 'Shoes' },
  { value: 'cars', label: 'Cars' },
  { value: 'furniture', label: 'Furniture' },
  { value: 'home', label: 'Home' },
  { value: 'services', label: 'Services' },
  { value: 'perfumes', label: 'Perfumes' },
  { value: 'beauty', label: 'Beauty' },
  { value: 'hair', label: 'Hair' },
  { value: 'beverages', label: 'Beverages' },
  { value: 'other', label: 'Other' },
] as const;

export const STORE_COUNTRIES = [
  'Angola',
  'Botswana',
  'Comoros',
  'Democratic Republic of the Congo',
  'Eswatini',
  'Lesotho',
  'Madagascar',
  'Malawi',
  'Mauritius',
  'Mozambique',
  'Namibia',
  'Seychelles',
  'South Africa',
  'Tanzania',
  'Zambia',
  'Zimbabwe',
] as const;

export function parsePriceToMinorUnits(value: string): number | null {
  const amount = Number(value.trim());
  if (!value.trim() || !Number.isFinite(amount) || amount < 0) return null;
  return Math.round(amount * 100);
}
