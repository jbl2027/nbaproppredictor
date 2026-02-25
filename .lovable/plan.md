

## Limit Injury Minute Boosts to Short-Term Absences

### Problem
Currently, the simulation engine applies an injury-based minute boost whenever a teammate is marked OUT, regardless of how long they've been absent. For players who have already missed 3+ games, the team's rotation has likely adjusted, and the recent minute averages for remaining players already reflect the new workload. Applying a boost on top of that double-counts the effect.

### Solution
In the `getInjuryMinuteBoost` function in `src/lib/simulation.ts`, before applying a boost for each OUT teammate, check how many consecutive games that teammate has already missed. If they've missed more than 2 games, skip them -- the rotation adjustment is already baked into recent averages.

### How Consecutive Missed Games Are Determined
Since we have each player's game logs with dates, we can compare the OUT player's most recent played game (with minutes > 0) to today's date. In the NBA regular season, teams play roughly every other day, so:
- 1-2 missed games corresponds to roughly 2-5 days since last played
- 3+ missed games corresponds to roughly 6+ days since last played

A threshold of **6 days** will be used to distinguish short-term (1-2 games) from longer absences (3+).

### Technical Details

**File: `src/lib/simulation.ts`**

Modify the `getInjuryMinuteBoost` function (around lines 152-159) to add a check on each OUT teammate's game logs:

```typescript
const teamOutPlayers = injuries.filter(inj => {
  if (inj.status !== "OUT") return false;
  if (!teamsMatch(inj.team, playerTeam)) return false;
  if (inj.player_name === playerName) return false;
  if (seasonExcludedNames.has(inj.player_name.toLowerCase())) return false;
  const p = data.players[inj.player_name];
  if (!p || p.avg.min < 18) return false;

  // Only boost if teammate has missed 2 or fewer consecutive games
  // (~5 days). If absent longer, recent averages already reflect it.
  const playedGames = (p.recent || []).filter(g => g.min > 0);
  if (playedGames.length > 0) {
    const lastPlayedDate = parseGameDate(playedGames[0].d);
    if (lastPlayedDate) {
      const daysSincePlayed = differenceInDays(new Date(), lastPlayedDate);
      if (daysSincePlayed > 5) return false; // 3+ games missed
    }
  }

  return true;
});
```

This is the only change needed. The rest of the boost calculation (absorption rates, sharing, caps) remains the same.

