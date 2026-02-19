

## Manual Injury Reports with Teammate Minute Boost

### Overview
Add a new "Injuries" tab in the Admin panel where you can manually enter players confirmed OUT for the day. When a high-impact player is OUT, the simulation automatically boosts projected minutes (and therefore stats) for their teammates.

### How It Works

**Identifying teammates:** The Excel data has each player's opponents and dates but not their team name. The parser will derive a player-to-team mapping by grouping players who faced the same opponent on the same date -- those players are teammates. This mapping gets stored as a `rosters` field in the NBAData object.

**Impact threshold:** Only players averaging 25+ minutes (core/strong rotation) trigger adjustments when marked OUT. A bench player being OUT has minimal impact and won't change projections.

**Minute redistribution logic:**
- The OUT player's average minutes represent a pool to redistribute
- Teammates in the same rotation tier get a proportional boost:
  - Core starters (30+ min): get ~40% of redistributed minutes
  - Strong rotation (26-30 min): get ~35%
  - Bench (under 26 min): get ~25%
- The boost is capped so no player exceeds 42 minutes projected
- Multiple OUT players stack (e.g., 2 starters out = larger boost for remaining players)

**Stat scaling:** The minute boost translates directly to stat projections since the simulation uses per-minute rates multiplied by estimated minutes. More minutes = proportionally more stats.

### Changes

**1. New database table: `injury_reports`**
- Columns: `id`, `player_name`, `team`, `status` (OUT/GTD), `game_date`, `notes`, `created_by`, `created_at`
- RLS: admins can insert/update/delete, authenticated users can read
- Only rows with `status = 'OUT'` and `game_date = today` affect simulations

**2. `src/lib/excelParser.ts` -- Derive team rosters**
- After processing all players, group by shared (date, opponent) pairs to determine which players are on the same team
- Add a `rosters: Record<string, string[]>` field to NBAData (team name to player names)
- Add a `player_teams: Record<string, string>` field (player name to team name) for quick lookup

**3. `src/lib/types.ts` -- Update NBAData type**
- Add `rosters` and `player_teams` fields to the NBAData interface

**4. `src/pages/Admin.tsx` -- New "Injuries" tab**
- Third tab alongside "Upload Data" and "Users"
- Simple form: select team from dropdown, type player name, set status (OUT or GTD), set game date (defaults to today)
- Shows current active injuries in a table with delete buttons
- Fetches from and writes to the `injury_reports` table

**5. `src/hooks/useInjuries.ts` -- New hook**
- Fetches today's injury reports from the database
- Returns active OUT players grouped by team
- Used by both the Admin page and the simulation flow

**6. `src/lib/simulation.ts` -- Apply injury boost**
- New function `getInjuryMinuteBoost()` that:
  - Takes the current player, their team, and list of OUT players on that team
  - Calculates how many "freed" minutes exist from OUT players
  - Returns a multiplier (e.g., 1.08 for an 8% minute boost)
- Applied to `estMins` after blowout adjustment, before pace multiplier
- The boost appears in the simulation result as `injuryBoost` for transparency

**7. `src/components/SimulationResults.tsx` -- Show injury context**
- If an injury boost was applied, show a small note like "Minutes boosted: J. Embiid (OUT)" in the projection breakdown

### Technical Details

Roster derivation pseudo-code:
```text
for each player:
  for each game in their logs:
    key = date + "|" + opponent
    groupBy[key].push(playerName)

// Players sharing the most keys are teammates
// Use the opponent from their games as the "other team"
// The player's team = whichever team appears most as their "home" side
```

Minute redistribution formula:
```text
freedMinutes = sum of avg minutes of all OUT players on team
eligiblePlayers = teammates still active (not OUT)
totalEligibleMinutes = sum of avg minutes of eligible players

playerShare = (thisPlayer.avgMin / totalEligibleMinutes) * freedMinutes
boostedMinutes = min(thisPlayer.estMins + playerShare, 42)
```

### Files Changed
- New migration for `injury_reports` table
- `src/lib/types.ts` (add rosters, player_teams, injuryBoost to types)
- `src/lib/excelParser.ts` (derive rosters from game logs)
- `src/lib/simulation.ts` (injury boost logic)
- `src/hooks/useInjuries.ts` (new hook)
- `src/pages/Admin.tsx` (new Injuries tab)
- `src/components/SimulationResults.tsx` (display injury context)
- `src/pages/Index.tsx` (pass injuries to simulation)

