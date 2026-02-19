

## Simplify Injury Boost: Use Team Column from Excel

### What Changed
Your new Excel includes a team name column for each player. This means we can **delete ~100 lines** of complex clustering/derivation code and just read the team directly.

### Changes

**File: `src/lib/excelParser.ts`**

1. Add "Team" to the `COLUMN_MAP` (mapping whatever the Excel column is called, e.g. `"teamName"` or similar -- we'll auto-detect it)
2. Read the Team value from each row alongside Player, Opponent, etc.
3. Build `playerTeamMap` and `rosters` directly from the Team column -- just group players by their team name
4. **Delete** all the complex code (lines 213-315): BFS clustering, co-occurrence counting, constraint propagation, fallback logic -- none of it is needed anymore
5. The `teamsSet` will still be populated from opponents (for the `teams` array and `opp_defense`)

The parser output shape stays identical (`player_teams`, `rosters`, `players`, `teams`, etc.), so nothing downstream breaks.

**File: `src/lib/simulation.ts`**

1. **Delete** the `derivePlayerTeam` function entirely (~20 lines) -- no more runtime guessing
2. Simplify `getInjuryMinuteBoost`: just do `data.player_teams[playerName]` lookup. If missing, return zero boost. Remove the `opponent` parameter since derivation is gone.
3. Update `runSimulation` call to match the simplified signature

### Why This Will Work
- The team name from Excel will match the team name in injury reports (e.g., both say "Pacers")
- Direct string comparison -- no clustering, no guessing, no ambiguity
- The rest of the injury boost logic (finding OUT teammates, redistributing minutes) is already correct and stays unchanged

### What You Need To Do
- After the code change, re-upload the Excel on the Admin page (the one with team names)
- Verify an injury boost shows up for a player whose teammate is marked OUT

### Technical Note
We need to identify the exact column name for the team in your Excel. The parser will check for common names like "Team", "teamName", "playerTeamName", etc. If it doesn't match automatically, a quick tweak to `COLUMN_MAP` will fix it.

