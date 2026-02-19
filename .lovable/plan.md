
## Fix Spread Sign for Player's Team in Best Bets

### The Root Cause

The `fetch-player-props` edge function stores the **home team's spread** in the `daily_props.spread` column (e.g., `+3.5` if the home team is the underdog). This single value is used for every player in that game, regardless of whether the player is on the home or away team.

In `BestBets.tsx`, this raw `prop.spread` is passed directly into `runSimulation()`. The simulation engine interprets a **negative spread as "player is on the favorite"** and a **positive spread as "player is on the underdog"** — which is only correct for home team players. Away team players get the wrong sign, causing the spread adjustment to push the projection in the wrong direction.

When users manually enter a spread in the Predictor tab, they naturally enter it from their player's perspective (e.g., `-4.5` if their player's team is favored), so that always works correctly. This is the source of the discrepancy.

### Example

- Game: Indiana Pacers (away) @ Washington Wizards (home)
- Stored spread: `+3.5` (Wizards are home underdogs)
- A Wizards player gets `+3.5` — correct, they're the underdog
- A Pacers player also gets `+3.5` — **wrong**, Pacers are the favorite and should get `-3.5`

### The Fix

In `BestBets.tsx`, after determining which team the player is on (home or away), **flip the spread sign** if the player is on the **away team**, because the stored spread is always the home team's point.

**Step 1: Determine player's team** — The opponent-detection logic already figures out which team is the opponent. So the player's own team is the *other* team in the game.

**Step 2: Calculate player-perspective spread** — If the player is on the away team, negate the home team's spread. If on the home team, use it as-is.

```
// prop.spread = home team's spread (e.g., +3.5 = home team is underdog)
// If player is on the HOME team → use prop.spread directly
// If player is on the AWAY team → use -prop.spread (flip it)
```

**Step 3: Also store the home/away identifier on each `BestBetRow`** (optional for display, but good for debugging)

### Files Changed

**`src/pages/BestBets.tsx`**

After the opponent detection block (lines ~54–97), add logic to determine if the player is a home or away team player:

```tsx
// Determine if the player's team is home or away
// "opponent" is the team the player is NOT on
// So we compare opponent against homeTeam/awayTeam to figure out which side the player is on

const isPlayerOnAwayTeam = gameData.teams.some(t =>
  (t.toLowerCase() === awayTeam.toLowerCase() ||
   awayTeam.toLowerCase().includes(t.toLowerCase()) ||
   t.toLowerCase().includes(awayTeam.toLowerCase())) &&
  t !== opponent
);

// prop.spread is always the home team's spread
// If player is on away team, flip the sign
const playerSpread = prop.spread != null
  ? (isPlayerOnAwayTeam ? -prop.spread : prop.spread)
  : undefined;
```

Then pass `playerSpread` instead of `prop.spread` into `runSimulation()`:

```tsx
const simResult = runSimulation(
  gameData,
  matchedName,
  opponent,
  stat,
  prop.line,
  playerSpread,      // ← was: prop.spread ?? undefined
  prop.total ?? undefined
);
```

And also store it in the row for reference:
```tsx
spread: playerSpread ?? null,   // ← store the corrected spread
```

### Why This Works

The opponent detection logic identifies which team is the *opponent* of the player. Since each game has exactly two teams (`home_team` and `away_team`), if the opponent matched is the home team, then the player is on the away team — and vice versa. We can determine the player's side and apply the correct spread sign.

### No Edge Function Changes Required

The stored `spread` value (home team's perspective) is fine to keep as-is since it can be algorithmically corrected client-side. No database schema changes needed.

### No Changes to Predictor Tab (Index.tsx)

The manual Predictor tab is unaffected — users already enter the spread from the player's own team's perspective, so it works correctly.
