export type SubscriptionTier = 'free' | 'pro' | 'premium';

export const TIERS = {
  pro: {
    product_id: 'prod_U2E39DTZE4nwDE',
    price_id: 'price_1T49auQzgIzACNV0IHntILXu',
    name: 'Pro',
    price: '$15.99',
    interval: 'month',
  },
  premium: {
    product_id: 'prod_U2E3bdGmyZ66xe',
    price_id: 'price_1T49bCQzgIzACNV0becLBhhD',
    name: 'Premium',
    price: '$29.99',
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

export function tierFromProductId(productId: string | null): SubscriptionTier {
  if (productId === TIERS.pro.product_id) return 'pro';
  if (productId === TIERS.premium.product_id) return 'premium';
  return 'free';
}
