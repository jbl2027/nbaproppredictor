

# NCAAB "Today's Games" Feature

## Overview
Create a daily automated pipeline that fetches NCAAB game odds from The Odds API, stores them in a new table, then build a frontend tab that runs simulations against each game and ranks edges (spread, total, moneyline).

## Architecture

```text
3 AM ET cron → Edge Function (fetch-ncaab-odds)
                  ↓
         ncaab_daily_odds table
                  ↓
Frontend "Today's Games" tab reads odds + ncaab_data
                  ↓
Runs simulation for each matchup, compares sim vs market
                  ↓
Ranked table: best edge → worst edge with pick recommendations
```

## 1. Database: New `ncaab_daily_odds` table

| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK, default gen_random_uuid() |
| event_id | text | Odds API event ID |
| home_team | text | |
| away_team | text | |
| commence_time | timestamptz | Game start time |
| spread_home | numeric | Home team spread |
| spread_away | numeric | Away team spread |
| total | numeric | Over/under line |
| home_ml | integer | Home moneyline odds |
| away_ml | integer | Away moneyline odds |
| bookmaker | text | Source book |
| fetched_at | timestamptz | When fetched |
| created_at | timestamptz | default now() |

RLS: Authenticated users can SELECT. Service role handles INSERT/DELETE (edge function).

## 2. Edge Function: `fetch-ncaab-odds`

- Sport: `basketball_ncaab` on The Odds API
- Markets: `spreads,totals,h2h` (h2h = moneyline)
- Uses `ODDS_API2` secret (same as NBA props)
- Clears old data, inserts fresh odds for all upcoming games
- Config: `verify_jwt = false` (cron-triggered)

## 3. Cron Job

Schedule at 3 AM ET (8 AM UTC): `0 8 * * *`
Calls the edge function via `net.http_post`.

## 4. Frontend: `TodaysGamesTab` component

**Team Name Matching**: The Odds API uses full names (e.g., "Duke Blue Devils") while our NCAAB data uses short names (e.g., "Duke"). Will build a fuzzy matching function to resolve API team names to internal team names.

**For each game with matched teams**:
- Run `runSimulation()` (1000 sims for speed) to get predicted spread, total, win probabilities
- Compare sim spread vs market spread → spread edge
- Compare sim total vs market total → total edge  
- Compare sim ML vs market ML → ML edge (implied probability difference)

**Edge Calculation**:
- Spread edge = sim spread - market spread (positive = value on the team)
- Total edge = sim total - market total (positive = value on over)
- ML edge = sim implied prob - market implied prob

**Display**: Single sorted table with columns:
- Game (Away @ Home), Time
- Market Spread / Sim Spread / Edge
- Market Total / Sim Total / Edge  
- Market ML / Sim ML / Edge
- Recommended Pick (largest edge per game)
- Confidence tier (High/Medium/Low based on edge magnitude)

Sorted by absolute edge size, best first.

**Premium gating**: Same as other NCAAB tabs — free users see blurred content.

## 5. Files to Create/Modify

- **Create**: `supabase/functions/fetch-ncaab-odds/index.ts`
- **Create**: `src/components/ncaab/TodaysGamesTab.tsx`
- **Modify**: `src/pages/NCAAB.tsx` — add "Today's Games" tab
- **Modify**: `supabase/config.toml` — add `verify_jwt = false` for new function
- **Migration**: Create `ncaab_daily_odds` table with RLS
- **SQL insert**: Schedule pg_cron job at 3 AM ET

