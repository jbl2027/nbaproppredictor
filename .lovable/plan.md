

# +EV Mode for Best Bets

## Overview
Add a toggle switch labeled "+EV Mode" to the Best Bets page. When enabled, the table gains four new columns (Fair Odds, Book Odds, Book Implied Prob, EV%) and re-sorts by EV descending. A small toggle lets users switch between American and Decimal odds format.

## Data Available
The `daily_props` table already stores `over_odds` and `under_odds` (sportsbook odds in American format). These are fetched but not currently passed to the table — no new API calls needed.

## Changes

### 1. Extend `BestBetRow` type (`BestBetsTable.tsx`)
Add two new fields:
- `overOdds: number | null` — sportsbook American odds for over
- `underOdds: number | null` — sportsbook American odds for under

### 2. Pass odds through in both data sources
In `src/pages/BestBets.tsx` and `src/components/nba/BestBetsContent.tsx`, when building the `results` array, include `prop.over_odds` and `prop.under_odds` in each `BestBetRow`.

### 3. Add +EV Mode UI and columns (`BestBetsTable.tsx`)
- Add `evMode` boolean state and an American/Decimal odds format toggle
- Add helper functions:
  - `probToAmericanOdds(prob)` — converts probability to fair American odds
  - `probToDecimalOdds(prob)` — converts probability to decimal odds
  - `americanToImpliedProb(odds)` — converts American sportsbook odds to implied probability
  - `americanToDecimal(odds)` — converts American to decimal
  - `calcEV(modelProb, bookOdds)` — computes EV% = (modelProb × decimalPayout - 1) × 100
- When `evMode` is on:
  - Show 4 extra columns after "Prob": **Fair Odds**, **Book Odds**, **Book Impl.**, **EV%**
  - Fair Odds = model probability converted to American (or Decimal) odds for the pick direction
  - Book Odds = the sportsbook over/under odds (matching pick direction) in American or Decimal
  - Book Impl. = sportsbook odds converted to implied probability %
  - EV% = (modelProb / bookImpliedProb - 1) × 100, colored green when positive
  - Default sort changes to EV% descending
- The switch sits in the filter bar area (or above the table for free users)

### 4. Props update
Add `evMode` and `oddsFormat` as props or keep them internal to `BestBetsTable`. Since the toggle lives visually near the table, keeping state internal to the table component is cleanest — but the toggle UI should also appear for the BestBets page version. Both `BestBets.tsx` and `BestBetsContent.tsx` already render `BestBetsTable`, so the toggle can live inside the table component itself (above the table, below filters).

## Technical Details

**Odds conversion formulas:**
- Prob → American: if prob > 0.5 → `-(prob / (1 - prob)) × 100`, else → `((1 - prob) / prob) × 100`
- American → Implied: if negative → `|odds| / (|odds| + 100)`, if positive → `100 / (odds + 100)`
- American → Decimal: if negative → `1 + 100 / |odds|`, if positive → `1 + odds / 100`
- EV% = `(modelProb × decimalPayout - 1) × 100`

**Sort behavior:** When +EV mode is active, default sort key becomes "ev" descending. Users can still click other column headers.

