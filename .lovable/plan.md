

## Fix: derivePlayerTeam Returns Null for Most Players

### Root Cause
The `derivePlayerTeam` function finds all 30 NBA teams the player has never faced as an opponent, then only returns a result if there is exactly 1 such team. Mid-season, players have typically faced only 15-20 unique teams, so there are 10-15 candidates -- the function returns `null` and the entire injury boost is skipped.

### Solution
Instead of requiring exactly 1 candidate out of all 30 teams, narrow candidates to only teams that have OUT players in the current injury report. This makes the logic much more targeted: if Jarace Walker has never played against "Pacers" and the injury report lists Pacers players as OUT, he is almost certainly on the Pacers.

### Changes

**`src/lib/simulation.ts`**

1. Update `derivePlayerTeam` to accept an optional list of "relevant teams" (teams from the injury report) and filter candidates against those first. If that narrows to exactly 1, return it.

2. Additionally, use `player.vs_opp` keys (which cover the entire season, not just the last 20 games) instead of just `player.recent` for opponent detection -- this gives broader coverage.

3. In `getInjuryMinuteBoost`, pass the set of unique injury-report teams into the derivation so the function can narrow candidates effectively.

4. Same improvement for the teammate-derivation loop: use injury teams to help identify which team each player belongs to.

### Why This Works
- The injury report already tells us which teams have OUT players (e.g., Pacers)
- A player who has never faced "Pacers" all season and plays in a game involving the Pacers is on the Pacers
- By intersecting "teams never faced" with "teams in injury report," we reliably get exactly 1 match

### Files Changed
- `src/lib/simulation.ts` (fix `derivePlayerTeam` logic + callers)

