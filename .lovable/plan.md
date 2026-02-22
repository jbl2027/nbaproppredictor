

## Replace Disclaimers with Injury Alert Notice

### What Changes

1. **Remove the "Disclaimers & Responsible Use" section** from `InfoModalContent.tsx` (lines 64-82) -- the entire bottom section with the four bullet points about research tool, injury/news limitation, gambling risk, and paid features.

2. **Replace the Info icon with an AlertTriangle icon** on both the Predictor (`Index.tsx`) and Best Bets (`BestBets.tsx`) pages. Change the icon from `Info` to `AlertTriangle` (from lucide-react) and style it with a warning amber/yellow color so it stands out.

3. **Change the modal content** to show a focused injury-awareness alert instead of the full how-it-works guide. The modal will display:
   - A clear heading like "Injury Report Notice"
   - A message explaining that injuries are now tracked and updated throughout the day on the app
   - A warning that the NBA does not release its official final injury report until 5:00 PM ET each day
   - A reminder to do your own injury research before 5 PM or at least be aware that the injury data may be incomplete until then

4. **Keep the how-to-use sections** in the InfoModalContent (Best Bets guide and Manual Predictor guide) -- only the disclaimers section at the bottom gets removed.

### Files Modified

- `src/components/InfoModalContent.tsx` -- Remove lines 64-82 (the disclaimers section)
- `src/pages/Index.tsx` -- Swap `Info` icon import for `AlertTriangle`, add a separate alert modal with the injury notice, keep the info modal for the how-it-works content (or combine into just the alert)
- `src/pages/BestBets.tsx` -- Same icon and modal changes

### Technical Details

**Icon change** in both `Index.tsx` and `BestBets.tsx`:
- Import `AlertTriangle` from `lucide-react` instead of (or alongside) `Info`
- Style the button with `text-amber-500 hover:text-amber-400` to make it look like a warning/alert
- Change the aria-label to "Injury notice"

**New alert modal content** (replaces the disclaimers, shown when clicking the alert icon):
- Title: "Injury Report Notice"
- Body: Short, clear message about injuries being updated throughout the day, the NBA's 5 PM ET final report, and a reminder to supplement with your own research

**InfoModalContent.tsx** cleanup:
- Delete the divider and entire "Disclaimers & Responsible Use" section (lines 64-82)
- The how-to-use guides remain untouched

