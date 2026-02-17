

## Swap Tab Order and Default Route

Two small changes to make Best Bets the primary landing page:

### 1. Swap tab order (`src/components/AppNavigation.tsx`)
Reorder the `tabs` array so "Best Bets" comes first (left) and "Predictor" comes second (right).

### 2. Swap routes (`src/App.tsx`)
- Change the Best Bets page to render at `/` (root path)
- Change the Predictor page to render at `/predictor`

### 3. Update internal links
- `src/pages/Index.tsx` (Predictor) -- no path references to update
- `src/pages/BestBets.tsx` -- the admin fallback link (`/admin`) stays the same
- `src/components/AppNavigation.tsx` -- paths updated in the tabs array to match new routes

### Files Changed
- `src/components/AppNavigation.tsx` -- reorder tabs, update paths
- `src/App.tsx` -- swap route paths (`/` for BestBets, `/predictor` for Index)

No database changes, no new dependencies.
