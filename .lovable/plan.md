

## Fix Return Risk: Clear After 2 Games

### Problem
The current `detectReturnRisk` function only checks the gap between the most recent game and today (Case A) or between the two most recent games (Case B). It doesn't account for a gap that exists deeper in the history -- e.g., a player returned 3 games ago from a long absence, but the flag persists because filtered DNP games create artificial gaps.

### Solution
Rewrite `detectReturnRisk` in `src/lib/simulation.ts` to scan through all consecutive played-game pairs looking for a 10+ day gap. If found, only flag return risk if the player has played **2 or fewer** games since that gap (i.e., the gap is at index 0, 1, or between indices 0-1 and 1-2).

### Changes

**File: `src/lib/simulation.ts` -- `detectReturnRisk` function (lines ~53-78)**

Replace the current logic with:

1. **Case A (pre-game)**: Keep checking last played game vs today. If 10+ days gap, flag return risk with `hasReturnGame: false`.
2. **Case B (post-game)**: Loop through `recentPlayed[i]` vs `recentPlayed[i+1]` for `i = 0, 1, ...`. On finding a 10+ day gap:
   - If `i <= 1` (player has played 0-1 games after the gap), flag return risk with `hasReturnGame: true` and `daysSinceLastGame` = the gap.
   - If `i >= 2`, the player has re-established their rhythm -- do NOT flag return risk.
   - Break after finding the first gap either way.

This ensures that once a player has played 2 games after returning from absence, the return risk flag and its associated minute reduction and variance inflation are removed.

No other files need changes -- the return value shape stays the same.

