

## Recency-Weighted Minutes for Last 5 Games

### Problem
Currently, projected minutes use a flat average of the last 5 games, treating each game equally. More recent games should carry more weight since they better reflect current rotation and usage patterns.

### Solution
Replace the flat average on lines 222-224 of `src/lib/simulation.ts` with a recency-weighted average using weights: 33%, 27%, 20%, 13%, 7% (most recent first).

### Technical Details

**File: `src/lib/simulation.ts`**

Replace the `recentMins` calculation (lines 222-224):

```typescript
// Current (flat average):
const recentMins = recentGames.length > 0
  ? recentGames.reduce((s, g) => s + g.min, 0) / recentGames.length
  : baseMins;

// New (recency-weighted):
const RECENCY_WEIGHTS = [0.33, 0.27, 0.20, 0.13, 0.07];
const recentMins = recentGames.length > 0
  ? (() => {
      const weights = RECENCY_WEIGHTS.slice(0, recentGames.length);
      const totalWeight = weights.reduce((a, b) => a + b, 0);
      return recentGames.reduce((s, g, i) => s + g.min * (weights[i] / totalWeight), 0);
    })()
  : baseMins;
```

When fewer than 5 games are available, the weights are sliced and renormalized so they still sum to 1. The 50/50 blend with season average (`estMins = 0.5 * baseMins + 0.5 * recentMins`) remains unchanged.

This is a single-location change -- no other files affected.
