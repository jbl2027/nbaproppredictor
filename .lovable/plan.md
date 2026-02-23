

## Two New Admin Features: Season-Out List and Daily Best Bets Exclusions

### Feature 1: Season-Out Exclusion List

An ongoing list of players who are out for the season. These players are excluded from the injury minute redistribution logic because their teams have already adjusted.

**Database**: New `season_exclusions` table with columns:
- `id` (uuid, primary key)
- `player_name` (text, not null)
- `team` (text, not null)
- `reason` (text, nullable) -- e.g. "ACL tear"
- `created_by` (uuid, nullable)
- `created_at` (timestamptz, default now())

RLS: Admins can insert/delete, authenticated users can read.

**Simulation change**: In `getInjuryMinuteBoost` in `simulation.ts`, filter out any injury report entries whose player name matches someone on the season exclusion list. The exclusion data will be fetched via a new hook `useSeasonExclusions` and passed into `runSimulation`.

**Admin UI**: A new section in the Injuries tab (or a new sub-section below the current injury content) with:
- A simple form to add a player name, team, and optional reason
- A persistent list showing all season-excluded players with a delete button on each
- This list persists across days (no date scoping)

### Feature 2: Daily Best Bets Player Exclusions

Lets you hide specific players from the Best Bets table for the current day when you think qualitative factors are affecting their projections.

**Database**: New `daily_exclusions` table with columns:
- `id` (uuid, primary key)
- `player_name` (text, not null)
- `reason` (text, nullable) -- optional note
- `exclusion_date` (date, not null, default CURRENT_DATE)
- `created_by` (uuid, nullable)
- `created_at` (timestamptz, default now())

RLS: Admins can insert/delete, authenticated users can read.

**Best Bets change**: In `BestBets.tsx`, fetch today's `daily_exclusions` and filter out any matching player names from the results before rendering.

**Admin UI**: A new tab or section in Admin (likely a new "Exclusions" tab alongside Upload/Injuries/Users) with:
- A text input to type a player name + optional reason, with an "Exclude" button
- A list of today's excluded players with delete buttons
- A "Clear All" button for daily reset

### Technical Details

**New files:**
- `src/hooks/useSeasonExclusions.ts` -- query/mutate `season_exclusions`
- `src/hooks/useDailyExclusions.ts` -- query/mutate `daily_exclusions`

**Modified files:**
- `src/lib/simulation.ts` -- accept optional `seasonExclusions` param in `runSimulation` and `getInjuryMinuteBoost`; skip injury entries matching season-excluded players
- `src/pages/BestBets.tsx` -- fetch daily exclusions, filter rows; pass season exclusions to `runSimulation`
- `src/pages/Index.tsx` -- pass season exclusions to `runSimulation` (if used there too)
- `src/components/AdminInjuriesTab.tsx` -- add Season-Out list section at the bottom
- `src/pages/Admin.tsx` -- add "Exclusions" tab for daily best bets exclusions (or integrate into existing tabs)

**Database migration**: Creates both tables with appropriate RLS policies in a single migration.

