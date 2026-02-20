

## Tiered Injury Minute Redistribution

### The Problem

Currently, the injury boost logic has a hard cutoff at 30+ minutes -- only players averaging 30+ min/game are considered when redistributing minutes. This means:

- 4 players out who each average 22 minutes = **0 boost** (all ignored)
- 1 player out averaging 30 minutes = **full boost applied**

This creates inflated probabilities for bench players when multiple mid-rotation guys are out, because the system either gives full weight or nothing.

### The Fix

Replace the binary 30-minute threshold with a **tiered absorption rate** based on how important the absent player is:

| Absent Player's Avg Minutes | Absorption Rate | Logic |
|------------------------------|-----------------|-------|
| 30+ min (starter) | 65% of their minutes redistributed | High-usage player, teammates absorb a lot |
| 24-29 min (rotation) | 45% of their minutes redistributed | Mid-rotation, less impact on teammates |
| 18-23 min (role player) | 25% of their minutes redistributed | Role player, minimal redistribution |
| Under 18 min | 0% (ignored) | Deep bench, replacement-level |

This means 4 role players averaging 22 min each would free up `4 x 22 x 0.25 = 22 freed minutes` spread across the team, compared to 1 starter at 30 min freeing `30 x 0.65 = 19.5 minutes`. The starter still has more per-player impact, but multiple absences stack proportionally.

### Technical Details

**File: `src/lib/simulation.ts`** -- `getInjuryMinuteBoost` function (lines 119-161)

1. Remove the `p.avg.min >= 30` filter (line 138) and replace with `p.avg.min >= 18` to include role players

2. Replace the flat `rawFreedMinutes * 0.65` calculation (lines 143-147) with a per-player tiered absorption:

```typescript
function getAbsorptionRate(avgMin: number): number {
  if (avgMin >= 30) return 0.65;  // starter
  if (avgMin >= 24) return 0.45;  // rotation
  if (avgMin >= 18) return 0.25;  // role player
  return 0;                        // deep bench, ignored
}

const freedMinutes = teamOutPlayers.reduce((sum, inj) => {
  const p = data.players[inj.player_name];
  if (!p) return sum;
  return sum + p.avg.min * getAbsorptionRate(p.avg.min);
}, 0);
```

3. Keep the existing per-player cap of 4 minutes and team cap of 42 total minutes unchanged -- these already prevent runaway projections.

### Impact

- Starters being out still has the strongest effect (65% absorption)
- Multiple mid-rotation absences now stack but at a discounted rate
- Deep bench players (under 18 min) are still ignored to avoid noise
- Existing safeguards (4-min individual cap, 42-min team cap) remain in place
