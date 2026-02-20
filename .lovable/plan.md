

## Link Best Bet Rows to Predictor with Auto-Run

### Overview
Each row in the Best Bets table will become clickable, linking to the Predictor page with all inputs pre-filled and the simulation auto-run on page load.

### Changes

**1. `src/components/BestBetsTable.tsx`** -- Make rows clickable links
- Import `useNavigate` from `react-router-dom`
- Build a URL like `/predictor?player=Jayson Tatum&opponent=Celtics&stat=pts&line=24.5&spread=-4.5&total=224.5` for each row
- Wrap each `TableRow` in navigation logic (onClick + cursor-pointer styling)
- Use `playerName` (the matched dataset name) for the player param since that's what the predictor uses

**2. `src/pages/Index.tsx`** -- Read URL params and auto-run simulation
- Import `useSearchParams` from `react-router-dom`
- On mount, read query params (`player`, `opponent`, `stat`, `line`, `spread`, `total`)
- If all required params are present, populate the form fields and automatically trigger `handleRun`
- Use a `useEffect` that fires once when `gameData` is loaded and URL params exist

### User Experience
- Clicking any row on the Best Bets page navigates to the Predictor
- The Predictor loads with all fields pre-filled and the simulation results already showing
- Users can then tweak inputs and re-run if they want
- The row will have a subtle hover effect to indicate it's clickable

### Technical Details
- Query params are URL-encoded to handle spaces in player names
- The `spread` and `total` params are optional (only included if non-null in the bet row)
- The opponent value comes from the matched dataset team name, which aligns with the predictor's team dropdown
- Auto-run uses a `useEffect` watching `gameData` to ensure data is loaded before simulating

