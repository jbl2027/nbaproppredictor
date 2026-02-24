

## Full Stripe Subscription and Pricing System

This plan adds a three-tier subscription model (Free, Pro, Premium), a landing page, pricing page, simulation limits, and gated Best Bets access.

---

### Phase 1: Stripe Products and Prices

Create the following in Stripe using the tool:

| Product | Price | Type |
|---------|-------|------|
| Pro Plan | $15.99/month | Subscription |
| Premium Plan | $29.99/month | Subscription |
| 25 Extra Sims | $4.99 | One-time |
| 50 Extra Sims | $9.99 | One-time |

The product and price IDs will be stored as constants in a new `src/lib/subscription.ts` file.

---

### Phase 2: Database Changes

**New table: `simulation_usage`**
- `id` (uuid, PK)
- `user_id` (uuid, not null)
- `usage_date` (date, default CURRENT_DATE)
- `sim_count` (integer, default 0)
- `bonus_sims` (integer, default 0)
- `created_at` (timestamptz, default now())
- Unique constraint on (user_id, usage_date)
- RLS: users can read/update their own rows, insert their own rows

This tracks daily simulation usage and any purchased bonus sims.

**New table: `user_subscriptions`** (cache of Stripe subscription state)
- `id` (uuid, PK)
- `user_id` (uuid, not null, unique)
- `stripe_customer_id` (text)
- `subscription_tier` (text, default 'free') -- 'free', 'pro', 'premium'
- `stripe_subscription_id` (text)
- `current_period_end` (timestamptz)
- `updated_at` (timestamptz, default now())
- RLS: users can read their own row

This acts as a local cache so the app doesn't call Stripe on every page load. It gets refreshed by the `check-subscription` edge function.

---

### Phase 3: Edge Functions

**1. `check-subscription`**
- Authenticates the user, looks up their Stripe customer by email
- Checks for active subscriptions, determines tier (free/pro/premium) by matching the product ID
- Upserts into `user_subscriptions` table
- Returns `{ subscribed, tier, subscription_end }`

**2. `create-checkout`**
- Accepts `priceId` in the request body
- Creates a Stripe Checkout Session (mode: subscription or payment depending on the price)
- Returns the checkout URL

**3. `customer-portal`**
- Creates a Stripe Customer Portal session for the authenticated user
- Returns the portal URL for managing billing

---

### Phase 4: Subscription Context (Frontend)

**New file: `src/hooks/useSubscription.ts`**
- Calls `check-subscription` on login and every 60 seconds
- Exposes: `tier` ('free' | 'pro' | 'premium'), `loading`, `refreshSubscription()`
- Stores the tier mapping with product/price IDs

**New file: `src/lib/subscription.ts`**
- Constants for Stripe product/price IDs and tier definitions
- Helper: `canAccessFeature(tier, feature)` for gating logic

---

### Phase 5: Simulation Usage Tracking

**Modified: `src/pages/Index.tsx` (Predictor page)**
- Before running a simulation, check the user's tier
- If free tier: query `simulation_usage` for today, check if `sim_count < 5 + bonus_sims`
- Show counter: "Sims remaining today: X"
- On limit hit, show a modal with upgrade buttons and extra sim purchase options
- Pro/Premium: unlimited, no counter

**Modified: `src/hooks/useSimulationUsage.ts`** (new)
- Query and increment `simulation_usage` for the current user/day
- Track bonus sims from one-time purchases

---

### Phase 6: Best Bets Access Gating

**Modified: `src/components/BestBetsTable.tsx`**
- Accept a `tier` prop
- **Free tier**: Show rank #1 row fully visible. All other rows render but with CSS blur + an "Upgrade to unlock" overlay
- **Pro tier**: Show all Medium + Low confidence bets fully visible. Show only the top 1 High confidence bet (others hidden entirely, not blurred). Show an "Upgrade to see all High Confidence Bets" button linking to pricing
- **Premium tier**: Full access, no restrictions

**Modified: `src/pages/BestBets.tsx`**
- Pass the subscription tier to `BestBetsTable`
- For Pro: filter to show only 1 high-confidence row, plus all medium/low
- For Free: confidence filter and other filters hidden behind upgrade prompt

---

### Phase 7: Landing Page

**New file: `src/pages/Landing.tsx`**
- Shown to unauthenticated users at `/` instead of Best Bets
- Hero section: "Smarter bets start with better simulations" tagline with subtitle about Monte Carlo / Bayesian models
- Three pricing cards (Free, Pro, Premium) styled after the uploaded HTML design
  - Dark card backgrounds matching the app's existing dark theme
  - "MOST POPULAR" badge on Pro
  - Feature bullet points for each tier
  - CTA buttons: "Continue Free" / "Upgrade to Pro" / "Upgrade to Premium"
- Clicking any plan goes to `/auth` with a `?plan=free|pro|premium` query param
- After signup + email verification, the user is redirected to checkout (for paid plans) or straight to the app (free)

---

### Phase 8: Pricing Page

**New file: `src/pages/Pricing.tsx`**
- Same pricing cards as the landing page but available to logged-in users
- Highlights the user's current plan with a "Your Plan" badge and green border
- Pro/Premium buttons trigger `create-checkout` and redirect to Stripe
- Route: `/pricing`

---

### Phase 9: Navigation Updates

**Modified: `src/components/AppNavigation.tsx`**
- Add "Pricing" tab to the navigation

**New: Account Settings dropdown** (in the header area)
- User avatar/icon button in the top-right
- Dropdown with: "Manage Billing" (calls `customer-portal`), "Logout"
- Visible on all authenticated pages

---

### Phase 10: Auth Flow Update

**Modified: `src/pages/Auth.tsx`**
- Read `?plan=` from URL
- After successful signup/login, if plan is pro/premium, invoke `create-checkout` and redirect to Stripe
- If plan is free or no plan, redirect to app

**Modified: `src/App.tsx`**
- Add routes: `/pricing`, `/landing`
- Root `/` shows Landing for unauthenticated users, Best Bets for authenticated
- Existing users default to 'free' tier automatically (no subscription record = free)

**Modified: `src/components/ProtectedRoute.tsx`**
- No changes to auth gating -- subscription gating happens inside the page components, not at the route level

---

### Phase 11: Extra Sim Purchases

- When a free user hits the 5-sim limit, a modal appears with:
  - "Upgrade to Pro" and "Upgrade to Premium" buttons
  - "Buy 25 More Sims -- $4.99" and "Buy 50 More Sims -- $9.99" (one-time payment via `create-checkout` with mode: payment)
- After successful payment, the success page increments `bonus_sims` in `simulation_usage` for today

---

### Summary of New/Modified Files

**New files:**
- `src/lib/subscription.ts` -- tier constants, price/product IDs
- `src/hooks/useSubscription.ts` -- subscription state hook
- `src/hooks/useSimulationUsage.ts` -- daily sim counter
- `src/pages/Landing.tsx` -- landing page for unauthenticated users
- `src/pages/Pricing.tsx` -- pricing page
- `src/components/AccountMenu.tsx` -- account settings dropdown
- `src/components/SimLimitModal.tsx` -- modal when free user hits limit
- `supabase/functions/check-subscription/index.ts`
- `supabase/functions/create-checkout/index.ts`
- `supabase/functions/customer-portal/index.ts`

**Modified files:**
- `src/App.tsx` -- new routes, conditional landing page
- `src/pages/Auth.tsx` -- plan-aware signup flow
- `src/pages/BestBets.tsx` -- pass tier for gating
- `src/pages/Index.tsx` -- simulation counter + limit enforcement
- `src/components/BestBetsTable.tsx` -- blur/lock rows by tier
- `src/components/AppNavigation.tsx` -- add Pricing tab + account menu

**Database migration:**
- Create `simulation_usage` and `user_subscriptions` tables with RLS policies

