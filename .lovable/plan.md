

## Fix Player Team Matching in Best Bets

### The Bug

The current code (lines 64-94 in `BestBets.tsx`) tries to determine a player's opponent by scanning their recent game opponents and fuzzy-matching against `home_team` / `away_team` from the API. This is unreliable because:

- Team names from the API (e.g., "Memphis Grizzlies") don't match the short names in the Excel data (e.g., "Grizzlies")
- The matching logic can flip which team is the player's team vs. their opponent
- Jaylen Wells plays FOR the Grizzlies, but the code incorrectly assigns him as playing AGAINST them

### The Fix

Replace the entire opponent-guessing block with a direct lookup using `gameData.player_teams`, which already maps every player to their team from the uploaded Excel file.

**File: `src/pages/BestBets.tsx`** (lines 60-99)

Replace the opponent detection logic with:

```typescript
// Look up the player's team from the Excel data
const playerTeam = gameData.player_teams[matchedName];
if (!playerTeam) continue;

// Match player's team against home/away to determine opponent
const playerIsHome =
  homeTeam.toLowerCase().includes(playerTeam.toLowerCase()) ||
  playerTeam.toLowerCase().includes(homeTeam.toLowerCase());
const playerIsAway =
  awayTeam.toLowerCase().includes(playerTeam.toLowerCase()) ||
  playerTeam.toLowerCase().includes(awayTeam.toLowerCase());

let opponent = "";
if (playerIsHome) {
  // Player is on home team, opponent is away team
  opponent = gameData.teams.find(t =>
    awayTeam.toLowerCase().includes(t.toLowerCase()) ||
    t.toLowerCase().includes(awayTeam.toLowerCase())
  ) || awayTeam;
} else if (playerIsAway) {
  // Player is on away team, opponent is home team
  opponent = gameData.teams.find(t =>
    homeTeam.toLowerCase().includes(t.toLowerCase()) ||
    t.toLowerCase().includes(homeTeam.toLowerCase())
  ) || homeTeam;
} else {
  continue; // Can't determine matchup, skip
}
```

This also fixes the spread sign logic (lines 101-109), since we now know definitively whether the player is home or away:

```typescript
// Spread is stored as home team's spread
// If the player is on the away team, flip the sign for their perspective
const playerSpread = prop.spread != null
  ? (playerIsAway ? -prop.spread : prop.spread)
  : undefined;
```

### Why This Works

- `gameData.player_teams` is populated directly from the "Team" column in the uploaded Excel file
- No fuzzy guessing or opponent-history scanning needed
- Correctly handles all cases: home team, away team, and spread direction

