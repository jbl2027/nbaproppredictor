

## Update Injury Minute Redistribution Rates and Cap

### Changes

**File: `src/lib/simulation.ts`**

1. **Update absorption rates** in `getAbsorptionRate` function (lines 119-124):
   - 30+ min (starter): 65% → **75%**
   - 24-29 min (rotation): 45% → **52%**
   - 18-23 min (role player): 25% → **28%**

2. **Increase per-player minute cap** from 4 → **6** in `getInjuryMinuteBoost` (line 155, the `Math.min(..., 4)` call)

No other files affected. The 42-minute team cap remains unchanged.

