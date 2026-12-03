export const STORE_CATEGORIES = [
  { value: 'electronics', label: 'Electronics', icon: '📱' },
  { value: 'beauty', label: 'Beauty', icon: '💄' },
  { value: 'computers', label: 'Computers', icon: '💻' },
  { value: 'digital_products', label: 'Digital Products', icon: '📲' },
  { value: 'kids_babies', label: 'Kids & Babies', icon: '🧸' },
  { value: 'furniture', label: 'Furniture', icon: '🪑' },
  { value: 'clothing', label: 'Fashion', icon: '👗' },
  { value: 'home', label: 'Home & Living', icon: '🏠' },
  { value: 'groceries', label: 'Groceries', icon: '🛒' },
  { value: 'sports', label: 'Sports', icon: '⚽' },
  { value: 'cars', label: 'Automotive', icon: '🚘' },
  { value: 'tools_hardware', label: 'Tools & Hardware', icon: '🔧' },
  { value: 'accessories', label: 'Accessories', icon: '👜' },
  { value: 'shoes', label: 'Shoes', icon: '👟' },
  { value: 'services', label: 'Services', icon: '🛠️' },
  { value: 'perfumes', label: 'Perfumes', icon: '🧴' },
  { value: 'hair', label: 'Hair', icon: '💇' },
  { value: 'beverages', label: 'Beverages', icon: '🥤' },
  { value: 'other', label: 'Other', icon: '📦' },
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
