

## Plan: Refactor Subscription System — Supabase as Source of Truth

### Problem
The `check-subscription` edge function calls the Stripe API on every page load. For manually granted users (no Stripe customer), this can cause crashes, slow loads, and redirect loops when Stripe responses are inconsistent.

### Architecture Change

```text
BEFORE:  Frontend → check-subscription → Stripe API → upsert Supabase → return tier
AFTER:   Frontend → check-subscription → read Supabase → return tier
         Stripe → webhook → stripe-webhook → upsert Supabase
```

### Changes

**1. Simplify `check-subscription` edge function**
- Remove all Stripe API calls (no more `stripe.customers.list`, `stripe.subscriptions.list`)
- Authenticate user, query `user_subscriptions` table by `user_id`, return `subscription_tier`
- If no row exists, return `free` (and optionally insert a free row)
- Return `subscription_tier` directly instead of `product_id` — eliminates the product-to-tier translation on the frontend

**2. Create `stripe-webhook` edge function**
- New file: `supabase/functions/stripe-webhook/index.ts`
- Set `verify_jwt = false` in `config.toml` (webhooks come from Stripe, not authenticated users)
- Verify Stripe webhook signature using a new `STRIPE_WEBHOOK_SECRET` secret
- Handle events:
  - `customer.subscription.created` / `customer.subscription.updated` — look up user by Stripe customer email, upsert `user_subscriptions` with tier, stripe IDs, period end
  - `customer.subscription.deleted` — set `subscription_tier = 'free'`, clear stripe subscription fields
- Map product IDs to tiers using existing constants (`prod_U30ZuMlXNvONBx` → pro, `prod_U30ZLvUgMC5HBn` → premium)

**3. Update `supabase/config.toml`**
- Add `[functions.stripe-webhook]` with `verify_jwt = false`

**4. Update frontend `useSubscription` hook**
- Instead of translating `product_id` via `tierFromProductId`, read `subscription_tier` directly from the response
- Keep admin role check as-is
- Keep the 60-second polling (now much cheaper since it only hits Supabase, not Stripe)

**5. New secret required: `STRIPE_WEBHOOK_SECRET`**
- You will need to configure a Stripe webhook endpoint pointing to your `stripe-webhook` function URL and add the signing secret

### What stays the same
- All existing `user_subscriptions` rows are untouched
- Manual subscriptions continue working (they're already in the table)
- `create-checkout` and `customer-portal` functions remain unchanged
- Admin role override in `useSubscription` stays
- Free tier sim limits stay

### Deployment sequence
1. Add `STRIPE_WEBHOOK_SECRET` secret
2. Deploy `stripe-webhook` function
3. Deploy simplified `check-subscription` function
4. Deploy frontend changes
5. Configure webhook URL in Stripe dashboard

