

## Default Sort: Confidence then Probability

Currently the table defaults to sorting by edge (descending). This change will make it sort by **confidence (high to low)** first, then by **probability (high to low)** within each confidence tier.

### Changes

**File: `src/components/BestBetsTable.tsx`**
- Change default `sortKey` from `"edge"` to `"confidence"`
- Update the sorting logic so that when sorting by confidence, ties are broken by probability (max of overProb/underProb, descending)

**File: `src/pages/BestBets.tsx`**
- Change the pre-sort in the `useMemo` from sorting by absolute edge to sorting by confidence (high > medium > low), then by probability descending — so the rows arrive in the correct default order

### Technical Detail
The confidence order map already exists (`{ high: 3, medium: 2, low: 1 }`). The sort comparator for the `"confidence"` key will become:
```text
1. Compare confidence tier (high=3, medium=2, low=1) descending
2. If tied, compare max(overProb, underProb) descending
```

No new files, no database changes, no new dependencies.
