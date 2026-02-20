

## Fix Overly Aggressive Opponent Adjustments

### Problem 1: Small sample history trusted too much

**Current behavior (line 243-248):**
- Threshold is `n >= 2` (allows 2-game samples)
- Weight ramps as `n / 8`, capped at 0.4 -- so 2 games already gets 25% weight, which is far too high for such a tiny sample

**Fix:**
- Raise the minimum threshold to `n >= 3` (ignore 1-2 game samples entirely)
- Change the weight formula to ramp more slowly: `Math.min((oppData.n - 2) / 10, 0.30)`
  - 3 games = 10% weight
  - 5 games = 30% weight (cap)
  - This keeps small samples at minimal influence while still allowing meaningful weight once you have 5+ matchups
- Reduce max weight from 0.40 to 0.30

### Problem 2: Two adjustments stacking without a cap

**Current behavior (lines 240-254):**
- Player-vs-opponent history multiplies into `oppModifier`
- League-wide defense rating multiplies into `oppModifier` on top
- No bounds on the combined result -- both can push in the same direction indefinitely

**Fix:**
- After both adjustments are applied, clamp the final `oppModifier` to the range `[0.85, 1.15]`
- This means the total opponent adjustment can never move a projection more than 15% in either direction
- 15% is a reasonable cap: even the best/worst defensive matchups in the NBA rarely shift a player's output by more than ~15% on average

### Exact Changes (all in `src/lib/simulation.ts`)

**Line 243:** Change threshold from `>= 2` to `>= 3`
```
if (oppData && oppData.n >= 3) {
```

**Line 246:** Slow the weight ramp and lower the cap
```
const oppWeight = Math.min((oppData.n - 2) / 10, 0.30);
```

**Line 254 (after league defense block):** Add hard clamp
```
oppModifier = clamp(oppModifier, 0.85, 1.15);
```

### Impact
- 2-game opponent histories will be completely ignored
- 3-game histories will have only ~10% influence instead of the current ~37%
- The combined opponent effect can never shift a projection more than 15% up or down
- This should reduce the number of extreme outlier projections driven by noisy matchup data
