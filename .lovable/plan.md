
## Blowout Risk: Spread-Based Minute Projection Improvement

### What This Solves

Currently, the spread only adjusts a `paceMultiplier` (a small ±10% cap on the overall stat projection). It does not account for **blowout risk** — the most important game-script effect a large spread creates: starters getting pulled early while bench players log unexpected minutes.

This change replaces the crude pace adjustment with a smarter, player-role-aware minute adjustment that scales continuously with spread size.

---

### How It Works: The Two-Layer Logic

**Layer 1 — Classify the Player's Role**

Since there's no lineup data, role is inferred algorithmically from two signals in the dataset:

| Tier | Label | Criteria |
|---|---|---|
| Core Rotation | "Starter-level" | avg minutes ≥ 30 AND recent mins ≥ 28 |
| Strong Rotation | "Key bench" | avg minutes 26–29 |
| Bench / Secondary | "Bench" | avg minutes < 26 |

Both season `avg.min` and recent L5 `recentMins` are factored in so a player who has recently been pulled back gets classified correctly.

**Layer 2 — Apply Spread-Scaled Minute Adjustment**

The spread passed into `runSimulation` is always from the player's team's perspective (already correctly signed after the prior fix):
- **Negative spread** = player's team is the **favorite**
- **Positive spread** = player's team is the **underdog**

The blowout adjustment multiplier is computed as a smooth continuous function of spread size (no binary cutoffs):

```text
absSpread = |spread|

For FAVORITES (spread < 0):
  Core Rotation:   mild reduction starting at |spread| ≥ 8, scaling to -12% at |spread| = 20
  Strong Rotation: smaller reduction, max -6% at |spread| = 20
  Bench:           increase in minutes, up to +10% at |spread| = 20 (garbage time)

For UNDERDOGS (spread > 0):
  Core Rotation:   slight reduction starting at |spread| ≥ 10, max -6% at |spread| = 20
  Strong Rotation: no change or very slight reduction (-3% max)
  Bench:           no change (underdogs rarely have clean garbage time runs)
```

The adjustment is a smooth linear ramp (not binary thresholds) clamped at the limits above, so a spread of -12 produces more adjustment than -8 but less than -15.

**Example formulas (favorites):**
```ts
// Core rotation on a -15 favorite:
// blowoutAdj = 1 - clamp((15 - 7) / 13, 0, 1) * 0.12  →  ~0.926 (−7.4% minutes)

// Bench on a -15 favorite:
// blowoutAdj = 1 + clamp((15 - 7) / 13, 0, 1) * 0.10  →  ~1.062 (+6.2% minutes)
```

The adjusted minutes are then used to drive the stat projection, since all stats flow through `blendedRate * estMins`.

---

### Files Changed

**`src/lib/simulation.ts`** — Core logic

1. Add a helper function `classifyRotationTier(baseMins, recentMins)` that returns `"core" | "strong" | "bench"`.

2. Add a helper function `getBlowoutMinuteMultiplier(tier, spread)` that:
   - Returns `1` if no spread or spread is small (< 7 points)
   - For favorites (negative spread): smoothly reduces core/strong minutes, boosts bench
   - For large underdogs (positive spread ≥ 10): mildly reduces core minutes
   - All values are clamped within safe bounds (never goes below 0.85x or above 1.15x)

3. In `runSimulation`, apply the blowout multiplier **directly to `estMins`** (before the rate × minutes calculation), so all stat projections scale naturally:
   ```ts
   const tier = classifyRotationTier(baseMins, recentMins);
   const blowoutMultiplier = spread !== undefined
     ? getBlowoutMinuteMultiplier(tier, spread)
     : 1;
   estMins *= blowoutMultiplier;
   ```

4. The existing `paceMultiplier` spread adjustment (the crude 0.3%/pt one) is **removed** — the new blowout logic replaces it for the spread component. The game total adjustment is kept as-is since it's unrelated.

5. Add `rotationTier` and `blowoutMultiplier` to the `SimulationResult` return object so the breakdown UI can show it.

**`src/lib/types.ts`** — Add new fields to `SimulationResult`

```ts
rotationTier: "core" | "strong" | "bench";
blowoutMultiplier: number;
```

**`src/components/SimulationResults.tsx`** — Show it in the breakdown table

Add two new rows to the Projection Breakdown table:
- **Rotation Tier** — e.g. "Core (30+ min avg)"
- **Blowout Adj** — e.g. "−7.4%" (colored red for reduction, green for increase)

The `InfoChip` row also gets the tier label so it's visible at a glance.

---

### Design Decisions

- **No binary thresholds**: All adjustments ramp linearly so a -13 spread gets a meaningfully different result than a -8 or -18. This avoids cliff-edge behaviors.
- **Separate favorite vs underdog logic**: A -15 favorite gets aggressively reduced (blowout very likely), while a +15 underdog gets mildly reduced (may be down big, starters pulled). Bench players only benefit from garbage time on the **favorite** side.
- **Stays within existing architecture**: `runSimulation` signature is unchanged. The new parameters are derived internally from the data already available (`avg.min`, `recentMins`, `spread`). No callers need to change.
- **Visible in UI**: Both the Predictor tab breakdown and the Best Bets table will reflect the adjustment, making it transparent and debuggable.

---

### Spread Adjustment Reference Table

| Abs Spread | Core (Fav) | Strong (Fav) | Bench (Fav) | Core (Dog) |
|---|---|---|---|---|
| < 7 | ±0% | ±0% | ±0% | ±0% |
| 8 | −0.9% | −0.5% | +0.7% | ±0% |
| 10 | −2.8% | −1.4% | +2.3% | −0.8% |
| 12 | −4.6% | −2.3% | +3.8% | −1.5% |
| 15 | −7.4% | −3.7% | +6.2% | −2.5% |
| 18 | −10.2% | −5.1% | +8.5% | −3.5% |
| 20+ | −12% (cap) | −6% (cap) | +10% (cap) | −6% (cap) |
