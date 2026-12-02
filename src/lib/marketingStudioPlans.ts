export const MARKETING_STUDIO_PLANS = {
  starter: { name: 'Starter Pack', priceUsd: 9.99, videos: 20, posters: 30, text: 100 },
  pro: { name: 'Pro', priceUsd: 29.99, videos: 100, posters: 300, text: 1000 },
  premium: { name: 'Premium', priceUsd: 99.99, videos: 300, posters: 500, text: 1000 },
  enterprise: { name: 'Enterprise', priceUsd: 300, videos: null, posters: null, text: null },
} as const;

export type MarketingStudioPlan = keyof typeof MARKETING_STUDIO_PLANS;