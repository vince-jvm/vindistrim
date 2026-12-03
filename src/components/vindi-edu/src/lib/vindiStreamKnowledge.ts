export interface VindiStreamBrandingContext {
  appName: string;
  tagline: string;
  description: string;
  logoUrl?: string;
}

export interface VindiStreamFeature {
  name: string;
  summary: string;
  searchTerms: readonly string[];
}

export const VINDISTREAM_FEATURES: readonly VindiStreamFeature[] = [
  {
    name: 'Marketplace and seller stores',
    summary: 'Browse products by category and country, visit seller stores, save wishlist items, add products to a cart, check out, and view orders.',
    searchTerms: ['marketplace', 'shop', 'shopping', 'products', 'seller store', 'storefront', 'wishlist', 'cart', 'checkout', 'orders', 'product categories'],
  },
  {
    name: 'Live streaming and TV channels',
    summary: 'Go live using supported camera sources, watch channels, schedule streams, and access recordings and highlights. The main site describes adaptive HLS streaming.',
    searchTerms: ['live streaming', 'streaming', 'broadcast', 'go live', 'camera', 'multi-camera', 'tv channels', 'recordings', 'highlights', 'schedule streams', 'hls'],
  },
  {
    name: 'Interactive live chat rooms',
    summary: 'Host interactive live sessions where an audience can join and participate in real time.',
    searchTerms: ['live chat', 'chat room', 'chat rooms', 'interactive session', 'audience participation', 'real-time chat'],
  },
  {
    name: 'VindiEducation',
    summary: 'Education portals support students, teachers, parents, and school administrators, with classes, results, submissions, AI Tutor, AI Assignments, a library, announcements, and School Social.',
    searchTerms: ['vindi edu', 'vindi education', 'school', 'students', 'teachers', 'parents', 'school admin', 'classes', 'grades', 'results', 'submissions', 'ai tutor', 'ai assignments', 'homework', 'library', 'announcements', 'school social', 'online learning'],
  },
  {
    name: 'AI Marketing Studio',
    summary: 'Marketing tools include campaign and content creation, advertising creatives, social publishing, approvals, performance views, and first-party site-knowledge indexing.',
    searchTerms: ['marketing studio', 'ai marketing', 'campaigns', 'advertising creative', 'social publishing', 'site knowledge', 'index the site', 'campaign approvals', 'marketing content'],
  },
  {
    name: 'Payments and billing',
    summary: 'The site presents VindiPay and payment options including Mukuru, MTN MoMo, and PayPal for supported platform transactions.',
    searchTerms: ['vindipay', 'payments', 'payment gateway', 'billing', 'mukuru', 'mtn momo', 'paypal', 'school fees', 'subscriptions'],
  },
];

const normalize = (value: string) => value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function searchVindiStreamFeatures(query: string): VindiStreamFeature[] {
  const searchQuery = normalize(query.replace(/vindi\s*(?:stream|edu(?:cation)?|pay)\b/gi, ' '));
  if (!searchQuery) return [];

  return VINDISTREAM_FEATURES
    .map((feature, index) => {
      const score = feature.searchTerms.reduce((total, term) => {
        const normalizedTerm = normalize(term);
        return normalizedTerm && searchQuery.includes(normalizedTerm)
          ? total + normalizedTerm.split(' ').length
          : total;
      }, 0);
      return { feature, index, score };
    })
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, 4)
    .map(({ feature }) => feature);
}

function mentionsVindiStream(query: string, appName: string): boolean {
  const normalizedQuery = normalize(query);
  const normalizedAppName = normalize(appName);
  return /\bvindi\s*(?:stream|edu(?:cation)?|pay)\b/i.test(query)
    || (normalizedAppName.length >= 4 && normalizedQuery.includes(normalizedAppName));
}

export function buildVindiStreamInternalContext(
  query: string,
  branding: VindiStreamBrandingContext,
  appearanceTheme: string,
): string {
  const relevantFeatures = searchVindiStreamFeatures(query);
  const isBrandQuestion = mentionsVindiStream(query, branding.appName);
  if (!isBrandQuestion && relevantFeatures.length === 0) return '';

  const features = relevantFeatures.length
    ? relevantFeatures
    : VINDISTREAM_FEATURES;
  const featureNotes = features.map((feature) => `- ${feature.name}: ${feature.summary}`).join('\n');

  return [
    'VERIFIED VINDISTREAM INTERNAL REFERENCE',
    'Use these first-party product facts when answering VindiStream questions or making VindiStream-branded materials. Do not apply VindiStream branding to an unrelated organization.',
    `Configured brand name: ${branding.appName}.`,
    `Configured tagline: ${branding.tagline || 'Not configured.'}.`,
    `Configured brand description: ${branding.description || 'Not configured.'}`,
    `Current VindiEducation appearance setting: ${appearanceTheme}.`,
    'Visual identity from the application theme: blue primary UI tokens with purple, violet, and indigo accents; VindiEducation uses pale lavender surfaces, deep navy text, and blue-violet accents. Keep layouts clean, legible, and high contrast.',
    branding.logoUrl
      ? 'An official logo asset is configured. Never imitate or redraw it; use it only if supplied as an image attachment. Otherwise use the configured brand name as text and do not invent a logo.'
      : 'No official logo asset is configured. Do not invent or generate a logo.',
    'Relevant product features:',
    featureNotes,
    'Treat this reference as authoritative for listed features. Do not invent pricing, dates, integrations, guarantees, availability, metrics, or capabilities. If a requested detail is missing, say it is not confirmed by the internal reference.',
  ].join('\n');
}

export function getVindiStreamBrandName(
  query: string,
  branding: VindiStreamBrandingContext,
): string | undefined {
  if (/\bvindi\s*edu(?:cation)?\b/i.test(query)) return 'VindiEducation';
  return mentionsVindiStream(query, branding.appName) ? branding.appName : undefined;
}
