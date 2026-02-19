

## Filter Out 0-Minute (DNP) Games From Calculations

### Problem
Games where a player logged 0 minutes (last-minute DNPs, inactive but listed) are dragging down season averages, recent form, variance, and opponent history. A single 0/0/0/0 game significantly skews projections downward.

### Solution
Filter out all games with `min === 0` from every statistical calculation while keeping them visible in the Recent Games display so users can see the DNP occurred.

### Changes

**`src/lib/excelParser.ts`** -- Filter at the data layer

After collecting all games per player and sorting by date, filter to `min > 0` before computing:
- Season averages (`avg`)
- Variance
- Vs-opponent averages (`vs_opp`)
- League averages
- Opponent defense averages

The `recent` array (used for UI display) will still include 0-min games so users can see DNPs in the game log table. The game count (`n`) will only reflect games actually played.

**`src/lib/simulation.ts`** -- Filter at the simulation layer

At the top of `runSimulation`, filter the `recent` array to `min > 0` before using it for:
- `recentGames` (L5 for stat/minute calculations)
- `recentMins` average
- `detectReturnRisk` (date gap detection -- 0-min games should not reset the absence counter)
- `computeReturnBaseline` (pre-absence minutes)

The unfiltered `recent` is still returned in the result for UI display.

### Technical Detail

In `excelParser.ts`, the key change is:
```ts
// After sorting games by date
const playedGames = games.filter(g => g.min > 0);
const n = playedGames.length;
if (n === 0) continue; // skip players with only DNPs

// Use playedGames for avg, variance, vs_opp
// Use games (unfiltered) for recent display
players[name] = { avg, variance, recent: games.slice(0, 20), vs_opp };
```

In `simulation.ts`, one line near the top:
```ts
const recentPlayed = recent.filter(g => g.min > 0);
```
Then use `recentPlayed` everywhere instead of `recent` for calculations, while still returning the original `recent` for the UI.

### What Does NOT Change
- The Recent Games table in the UI still shows 0-min games (useful context)
- Return risk date detection skips over DNPs correctly (a DNP is not a "return game")
- No changes to types, UI components, or simulation signature

