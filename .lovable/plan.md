

## Fix Opponent Matching Bug in Best Bets

The Best Bets page incorrectly determines which team is the opponent for each player, causing wrong defensive modifiers and skewed projections compared to the Predictor.

### Root Cause

In `src/pages/BestBets.tsx` (lines 55-79), the opponent matching loop iterates over both `homeTeam` and `awayTeam`, overwriting the `opponent` variable each time a match is found in the dataset's team list. This means the last matched team wins -- often the player's own team rather than the actual opponent. The `homeInRecent` / `awayInRecent` variables (lines 61-66) are computed but never used.

### Fix

Replace the current opponent-detection block with logic that:

1. Uses the player's recent game opponents (`player.recent`) to determine which team the player is on
2. If the player's recent opponents include one of the two game teams, that team is the opponent
3. If neither matches (rare), falls back to a simple heuristic

### File Changed

**`src/pages/BestBets.tsx`** -- Replace lines ~55-79 (the opponent detection block) with:

```typescript
// Determine opponent by checking which game team appears
// in the player's recent opponents list
const recentOpps = (player.recent?.slice(0, 10) || []).map(g => g.opp.toLowerCase());

const homeMatches = recentOpps.some(opp =>
  homeTeam.toLowerCase().includes(opp) || opp.includes(homeTeam.toLowerCase())
);
const awayMatches = recentOpps.some(opp =>
  awayTeam.toLowerCase().includes(opp) || opp.includes(awayTeam.toLowerCase())
);

let opponent = "";
// If a game team appears as a recent opponent, that team IS the opponent
if (homeMatches && !awayMatches) {
  // Player has faced the home team recently -> home team is opponent
  opponent = gameData.teams.find(t =>
    t.toLowerCase().includes(homeTeam.toLowerCase()) ||
    homeTeam.toLowerCase().includes(t.toLowerCase())
  ) || homeTeam;
} else if (awayMatches && !homeMatches) {
  opponent = gameData.teams.find(t =>
    t.toLowerCase().includes(awayTeam.toLowerCase()) ||
    awayTeam.toLowerCase().includes(t.toLowerCase())
  ) || awayTeam;
} else {
  // Ambiguous -- try both teams in the dataset, pick whichever exists
  for (const teamCandidate of [homeTeam, awayTeam]) {
    const found = gameData.teams.find(t =>
      t.toLowerCase() === teamCandidate.toLowerCase() ||
      teamCandidate.toLowerCase().includes(t.toLowerCase()) ||
      t.toLowerCase().includes(teamCandidate.toLowerCase())
    );
    if (found) { opponent = found; break; }
  }
}
```

This also removes the unused `homeInRecent` / `awayInRecent` / `teams` variables and the old loop.

### No other files changed

The simulation engine (`src/lib/simulation.ts`) is correct -- it just receives the wrong opponent from Best Bets. Fixing the caller is sufficient.

