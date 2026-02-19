

## Tune Injury Boost to Be More Realistic

### Problem
The current logic is too aggressive: it considers any OUT player averaging 25+ minutes as significant, redistributes 100% of their minutes to teammates, and has no per-player cap. This inflates projections across the board, creating too many "high confidence" bets.

### Changes (all in `src/lib/simulation.ts`, function `getInjuryMinuteBoost`)

**1. Raise the minute threshold from 25 to 30**
Only players averaging 30+ minutes trigger a boost. This limits the feature to genuine starter-level absences rather than every rotation player.

**2. Redistribute only 65% of freed minutes**
Currently all freed minutes are distributed. Change to multiply `freedMinutes` by 0.65 before distributing. The other 35% represents minutes absorbed by deep bench players not in the dataset, coaching adjustments, and pace changes.

**3. Cap individual boost at 4 minutes**
Add `Math.min(playerShare, 4)` so no single player gains more than 4 extra projected minutes from teammate injuries. This prevents unrealistic spikes for high-usage players.

### Exact Code Changes

Line 132: Change threshold comment and filter
```
// Before
return p && p.avg.min >= 25;

// After  
return p && p.avg.min >= 30;
```

Line 143-146: Apply redistribution discount
```
// Before
const freedMinutes = teamOutPlayers.reduce(...);

// After
const rawFreedMinutes = teamOutPlayers.reduce(...);
const freedMinutes = rawFreedMinutes * 0.65;
```

Line 155: Cap the per-player boost
```
// Before
const playerShare = (currentPlayer.avg.min / totalEligibleMins) * freedMinutes;

// After
const playerShare = Math.min(
  (currentPlayer.avg.min / totalEligibleMins) * freedMinutes,
  4
);
```

### Impact
- Fewer players will receive any injury boost at all (only when a 30+ min player is OUT)
- Boosts will be smaller (65% redistribution + 4-min cap)
- This should meaningfully reduce the number of inflated high-confidence picks
- No re-upload needed -- this is pure simulation logic, not data parsing

