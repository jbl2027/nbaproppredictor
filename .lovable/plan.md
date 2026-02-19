

## Injury Return / Minutes Restriction Adjustment (Revised)

### Key Change from Previous Plan

The earlier version only detected return risk by comparing gaps between two already-played games (`recent[0]` vs `recent[1]`). That misses the most important scenario: **a player whose last game was 3 weeks ago and is playing today**. There's no "return game" in the logs yet.

The revised plan detects absence using **two methods**, whichever triggers first:

1. **Pre-game detection** (new): Compare `recent[0].d` (last game played) against **today's date**. If the gap is 10+ days, the player is flagged as returning from absence — even though they haven't played yet.
2. **Post-game detection** (original): Compare `recent[0].d` vs `recent[1].d`. If the gap was 10+ days, the most recent game was their return game, and we use its actual minutes as a strong signal.

---

### Detection Logic

```text
Case A — Player hasn't played yet (pre-game):
  daysSinceLastGame = today - recent[0].d
  If >= 10 days -> Return Risk = true
  No return game minutes available yet

Case B — Player already played a return game:
  daysSinceLastGame = recent[0].d - recent[1].d
  If >= 10 days -> Return Risk = true
  Return game minutes available from recent[0]
```

---

### Minute Baseline: Two Modes

**Mode 1 — No return game yet (Case A)**

The player hasn't played since the absence. There are no return-game minutes to anchor on, so the baseline comes entirely from pre-absence data:

- Compute **preAbsenceMins**: median minutes from `recent[0]` through `recent[4]` (up to 5 most recent games, which are all pre-absence).
- Apply a **ramp-down** to model expected restriction:
  ```text
  returnBaseline = preAbsenceMins * 0.80
  ```
  This 80% factor reflects the typical minutes restriction coaches impose on returning players. It's then further adjusted by the absence-length haircut below.

**Mode 2 — Return game already happened (Case B)**

The return game is in the logs at `recent[0]`:

- **returnGameMins** = `recent[0].min`
- **preAbsenceMins** = median minutes from `recent[1]` through `recent[5]`
- Weighted baseline:
  ```text
  returnBaseline = 0.60 * returnGameMins + 0.40 * preAbsenceMins
  ```

**Both modes then apply the absence-length haircut:**

```text
absenceWeeks = daysSinceLastGame / 7
absenceHaircut = clamp(1 - (absenceWeeks - 1) * 0.025, 0.88, 1.0)
```

| Absence Length | Haircut |
|---|---|
| 10-13 days | ~1-2.3% |
| 14 days (2 wk) | ~2.5% |
| 21 days (3 wk) | ~5% |
| 28 days (4 wk) | ~7.5% |
| 42+ days | 12% (cap) |

Final: `estMins = returnBaseline * absenceHaircut`

The blowout multiplier is still applied on top of this.

---

### Variance Boost

Return games have higher uncertainty. When Return Risk is true, the simulation's standard deviation is inflated by 20%:
```text
std *= 1.2
```

---

### UI Updates

- **Warning chip**: An amber "Return Risk (Xd absence)" chip appears in the projection breakdown when flagged.
- **Breakdown table rows**:
  - "Return Risk" — e.g., "Yes (28d absence)" or "No"
  - "Absence Haircut" — e.g., "-7.5%" (shown only when flagged, colored red)

---

### Technical Details

**Files changed:**

**`src/lib/simulation.ts`**
1. Add `detectReturnRisk(recent: GameLog[])` helper:
   - First checks `today - recent[0].d` (pre-game detection)
   - If that's < 10 days and there are 2+ games, checks `recent[0].d - recent[1].d` (post-game detection)
   - Returns `{ returnRisk, daysSinceLastGame, hasReturnGame }` where `hasReturnGame` distinguishes Case A from Case B

2. Add `computeReturnBaseline(recent: GameLog[], hasReturnGame: boolean)` helper:
   - Case A (no return game): median of `recent[0..4]` minutes, multiplied by 0.80
   - Case B (return game exists): 60/40 blend of return game and pre-absence median

3. In `runSimulation`, after computing `baseMins` and `recentMins`, insert the return risk check before `estMins` assignment. If flagged, use the return baseline instead of the normal 50/50 blend.

4. After variance calculation, if `returnRisk`, multiply `std` by 1.2.

5. Add `returnRisk`, `daysSinceLastGame`, and `returnMinsMult` to the returned result object.

**`src/lib/types.ts`**
- Add to `SimulationResult`:
  - `returnRisk: boolean`
  - `daysSinceLastGame: number`
  - `returnMinsMult: number`

**`src/components/SimulationResults.tsx`**
- Add amber warning chip when `returnRisk` is true
- Add "Return Risk" and "Absence Haircut" rows to the projection breakdown table

