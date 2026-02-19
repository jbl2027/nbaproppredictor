

## Fix Injury Boost: Broken Team Name Assignment in Excel Parser

### Root Cause (Confirmed via Database Query)

The Excel parser's roster derivation produces wrong team names. Querying the database shows:

- `player_teams['Jarace Walker']` = "Team_1" (should be "Pacers")
- Only 6 rosters exist out of 30 teams, one named "Team_1"
- Injury reports use correct names like "Pacers"
- The mismatch means `inj.team !== playerTeam` always evaluates to true, filtering out all OUT teammates, resulting in zero boost

The UI display code is correct -- it already shows injury boost when the value is non-zero.

### What's Broken in the Parser

In `src/lib/excelParser.ts` (lines 260-280), the roster derivation:

1. Clusters players using BFS on co-occurrence (players who share game dates + opponents)
2. For each cluster, finds teams from `teamsSet` that the cluster never faced as opponents
3. **Bug**: Mid-season, most clusters have NOT faced all 29 opponents, so `possibleTeams` has multiple entries
4. The code just picks `possibleTeams[0]` (arbitrary/wrong) or falls back to "Team_X"

### Fix: Global Team Assignment with Elimination

Replace the naive "pick first" logic with a two-pass global assignment:

**Pass 1**: For each cluster, collect ALL candidate teams (teams the cluster never faced). Some clusters will have exactly 1 candidate -- assign those immediately.

**Pass 2**: For remaining unassigned clusters, remove already-assigned teams from their candidate lists. Repeat until all clusters are assigned or no more progress can be made.

This is a constraint-propagation approach that resolves ambiguity by process of elimination. It works because:
- Each of the 30 NBA teams maps to exactly one cluster
- As we assign certain teams, other clusters' candidate lists shrink
- Eventually each cluster narrows to exactly 1 candidate

### Changes

**File: `src/lib/excelParser.ts`** (lines ~235-280)

Replace the current team assignment block with:

```text
1. Build clusters as before (BFS on co-occurrence)
2. For each cluster, compute candidateTeams = teamsSet minus cluster's opponents
3. Loop:
   a. Find any cluster with exactly 1 candidate -- assign it
   b. Remove that team from all other clusters' candidate lists
   c. Repeat until all assigned or stuck
4. For any remaining unassigned clusters, pick the candidate 
   with highest overlap in game dates (fallback)
```

**File: `src/lib/simulation.ts`**

No changes needed. The `getInjuryMinuteBoost` function already correctly:
- Looks up `data.player_teams[playerName]`
- Matches against `inj.team`
- Computes boost from `data.rosters[playerTeam]`

It just needs correct data, which the parser fix will provide.

### After Implementation

The user must re-upload the Excel file on the Admin page. The new parser will produce correct team names (e.g., "Pacers" instead of "Team_1"), and injury boosts will work immediately since the matching logic in the simulation engine is already correct.

