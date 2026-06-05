export type SubscriptionTier = 'free' | 'pro' | 'premium';

export const TIERS = {
  pro: {
    product_id: 'prod_U30ZuMlXNvONBx',
    price_id: 'price_1T4uYPQzgIzACNV0krDpdAqu',
    name: 'Pro',
    price: '$9.99',
    interval: 'month',
  },
  premium: {
    product_id: 'prod_U30ZLvUgMC5HBn',
    price_id: 'price_1T4uYgQzgIzACNV0qDVBetx5',
    name: 'Premium',
    price: '$19.99',
    interval: 'month',
  },
} as const;

export const EXTRA_SIMS = {
  25: {
    product_id: 'prod_U2E3I3V2qd9zAU',
    price_id: 'price_1T49baQzgIzACNV0jFq06J6D',
    name: '25 Extra Sims',
    price: '$4.99',
  },
  50: {
    product_id: 'prod_U2E3KgxG2gV3qj',
    price_id: 'price_1T49brQzgIzACNV03MuKpxLm',
    name: '50 Extra Sims',
    price: '$9.99',
  },
} as const;

export const FREE_DAILY_SIMS = 5;
export const NCAAB_FREE_DAILY_SIMS = 3;
export const MLB_FREE_DAILY_SIMS = 3;

export function tierFromProductId(productId: string | null): SubscriptionTier {
  if (productId === TIERS.pro.product_id) return 'pro';
  if (productId === TIERS.premium.product_id) return 'premium';
  return 'free';
}
