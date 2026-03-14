

## Simulation Engine Tuning — 7 Changes

All changes are in `src/lib/simulation.ts`. No other files affected.

### Change 1: Dial back injury minute boost
- **Lines 123-128**: Lower absorption rates to 0.50 / 0.35 / 0.18
- **Lines 193-196**: Cap playerShare at 4 instead of 6
- **Line 257**: Discount boost to 75% effectiveness: `estMins + injuryBoostMins * 0.75`

### Change 2: Shrink projection toward betting line
- After line 302 (`projectedStat = Math.max(projectedStat, 0)`), insert line-shrinkage block using adaptive shrink factor (12-20% blend toward line, scaling with disagreement)

### Change 3: More weight to recent games
- **Line 277**: Change denominator from `+ 10` to `+ 20` in Bayesian blend

### Change 4: Widen opponent defense range
- **Line 299**: Change clamp from `(0.85, 1.15)` to `(0.78, 1.18)`

### Change 5: Scale uncertainty floor by stat magnitude
- **Line 310**: Replace flat `0.5` floor with magnitude-proportional floor (`statMagnitude * 0.04`)

### Change 6: Inflate uncertainty when model disagrees with line
- Before line 316 (`const NUM_SIMS`), insert edge-ratio-based std inflation block

### Change 7: Redefine confidence tiers
- **Lines 349-362**: Replace edge-based confidence with consistency-based logic using `seasonRecentAgreement` and `signalStrength`

