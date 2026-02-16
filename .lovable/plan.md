

# Best Bets Dashboard -- Updated Plan

## Key Change: "Next Available Games" Instead of "Today Only"

The Odds API returns **upcoming events by default**, not just today's games. So if there are no games today (e.g., All-Star break, off day), the API still returns the next scheduled games with available lines. The dashboard will display whatever upcoming pre-game lines are available, grouped by game date.

## How Refreshing Works

- The edge function caches fetched data with a timestamp
- On page load, if cached data is older than ~6 hours, it re-fetches (allowing ~3 refreshes per day)
- If all cached games have already started, it forces a re-fetch to grab the next set of upcoming games
- ~9 API requests per refresh cycle (events + game lines + player props), staying well within 500/month

## What Gets Built

### Backend

1. **Database table: `daily_props`** -- caches fetched lines with game date, commence time, player, stat, line, odds, spread, total, and fetch timestamp

2. **Edge function: `fetch-player-props`**
   - Calls The Odds API for upcoming NBA events (not just today)
   - Filters out games that have already started using `commence_time > now()`
   - Fetches game lines (spread/total) and player prop lines for remaining games
   - Caches everything in `daily_props`
   - Returns cached data if fresh enough AND at least some games haven't started yet

### Frontend

3. **`src/pages/BestBets.tsx`** -- Main dashboard page
   - Groups props by game date (e.g., "Today", "Tomorrow", "Wed Feb 18")
   - For each prop, runs `runSimulation()` with auto-filled spread/total
   - Displays ranked table sorted by edge size
   - Filters: stat type, minimum confidence, minimum edge

4. **`src/components/BestBetsTable.tsx`** -- Sortable results table
   - Columns: Player, Game, Date, Stat, Line, Projected, Edge, Over%, Confidence, Direction
   - Color-coded rows for quick scanning

5. **`src/components/AppNavigation.tsx`** -- Tab navigation between "Predictor" and "Best Bets"

6. **`src/hooks/useDailyProps.ts`** -- Fetches props from edge function

7. **`src/lib/nameMatching.ts`** -- Fuzzy player name matching between API names and your Excel data

### Modified Files

- **`src/App.tsx`** -- Add `/best-bets` route (protected)
- **`src/pages/Index.tsx`** -- Add navigation component

## Cache Refresh Logic

```text
User opens Best Bets
        |
        v
Check daily_props cache
        |
        +-- Has fresh data (<6hrs) with unstarted games? --> Return cached
        |
        +-- Data is stale OR all games started? --> Re-fetch from API
                |
                v
        Fetch upcoming events (not just today)
        Filter: commence_time > now()
        Fetch game lines + player props
        Cache in daily_props
        Return to frontend
```

## Technical Notes

- The Odds API `GET /v4/sports/basketball_nba/odds` returns upcoming events by default -- no special parameter needed to go beyond today
- Games are displayed grouped by date so users can see "no games today, but here are tomorrow's best bets"
- The `ODDS_API` secret is already configured in the backend, so no additional setup is needed from you
- Spread and total from game lines are automatically fed into `runSimulation()` for accurate pace/blowout adjustments

