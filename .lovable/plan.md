

## Fix: Injury Boost Not Working (Missing Team Data)

### Root Cause
The game data currently stored in the database was uploaded before the roster-derivation logic was added to the Excel parser. As a result, the `player_teams` and `rosters` fields are missing from the stored data. The injury boost function checks for a player's team first -- when it's missing, it returns zero boost and skips all calculations.

### Solution
Add a runtime fallback in the simulation so injury boosts work even when `player_teams`/`rosters` are missing from the stored game data. This way it works immediately without needing a re-upload.

### How the fallback works
When `data.player_teams` is missing, derive the player's team by checking which team in the injury report matches the player's game log opponents. If a player has never played against "Pacers", they're likely on the Pacers. This uses the same logic the Excel parser uses, just applied on-the-fly for the specific player being simulated.

### Changes

**1. `src/lib/simulation.ts` -- Add team derivation fallback**
- In `getInjuryMinuteBoost()`, if `data.player_teams` is missing or doesn't have the player, derive the team from the player's game logs (the team they never face as an opponent)
- Same approach for finding eligible teammates: if `data.rosters` is missing, scan all players in the dataset to find others on the same derived team

**2. Re-upload reminder**
- After the fix, the injury boost will work immediately
- Re-uploading the Excel file will also permanently fix this since the parser now generates the team mappings

### Files Changed
- `src/lib/simulation.ts` (add fallback team derivation in `getInjuryMinuteBoost`)
