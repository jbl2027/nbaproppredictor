
## Add 90% Probability Cap to Best Bets

Simple one-line guard in `src/pages/BestBets.tsx`. After the simulation runs and before pushing to `results`, skip any row where the winning probability is 90% or higher.

### File Changed

**`src/pages/BestBets.tsx`** -- Inside the `try` block, after `runSimulation` returns `simResult`, add:

```typescript
if (simResult.overProb >= 0.90 || simResult.underProb >= 0.90) continue;
```

This filters out any prop where the model is 90%+ confident in one direction -- these are almost certainly data artifacts (near-zero variance, sparse game logs, etc.) rather than genuine edges.

No changes to the simulation engine or any other file.
