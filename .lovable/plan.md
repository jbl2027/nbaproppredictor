

## Adjust Minutes Blend: 70% Recency-Weighted / 30% Season Average

### Change
Update the minutes blending formula in `src/lib/simulation.ts` from the current 50/50 split to 70% recency-weighted last 5 games and 30% season average.

### Technical Details

**File: `src/lib/simulation.ts`**

Change line ~237 from:
```typescript
estMins = 0.5 * baseMins + 0.5 * recentMins;
```
to:
```typescript
estMins = 0.3 * baseMins + 0.7 * recentMins;
```

Single line change, no other files affected.

