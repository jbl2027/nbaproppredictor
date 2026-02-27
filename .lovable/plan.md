

## Treat Doubtful Players as Out in Injury System

### Overview
Currently, the app only processes players with "Out" status from injury reports. This change will also include "Doubtful" players, treating them identically to "Out" players in simulations and best bets (minute redistribution, etc.).

### Changes Required

**1. AI Injury Parser (Edge Function)**
- File: `supabase/functions/parse-injury-report/index.ts`
- Update the system prompt to extract both "Out" AND "Doubtful" players from pasted injury reports
- Tag extracted Doubtful players with status "DOUBTFUL" (or "OUT" directly -- see below)

**2. Simulation Engine**
- File: `src/lib/simulation.ts`
- Update the `getInjuryMinuteBoost` function to treat "DOUBTFUL" the same as "OUT":
  - Line 153: Change `if (inj.status !== "OUT")` to `if (inj.status !== "OUT" && inj.status !== "DOUBTFUL")`
  - Line 183: Update the `outNames` filter similarly to include DOUBTFUL players
- This ensures minute redistribution happens for both statuses

**3. Admin Injuries Tab (Manual Entry)**
- File: `src/components/AdminInjuriesTab.tsx`
- Add "DOUBTFUL" as a selectable status option in the manual injury entry form (if not already present)

### Technical Details

The key principle: everywhere in `simulation.ts` that checks `inj.status === "OUT"` or `inj.status !== "OUT"`, we expand it to also match `"DOUBTFUL"`. This makes Doubtful players trigger the same minute absorption logic, blowout adjustments, and teammate redistribution as Out players -- which aligns with the conservative approach of treating likely-absent players as absent.

No database changes needed -- the `injury_reports` table already has a free-text `status` column that can store "DOUBTFUL".

