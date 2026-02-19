

## Auto-Parse NBA Injury Report in Admin Injuries Tab

### Overview
Add a "Paste Injury Report" section to the Injuries tab where you can copy-paste the text from the NBA injury report PDF. A backend function powered by AI will parse it, extract only players marked **OUT**, and display them for review before saving to the database.

### How It Works

1. You open the NBA injury report PDF, select all text, copy it
2. Paste into a large text area in the Injuries tab
3. Click "Parse Report" -- it sends the text to a backend function
4. The backend function uses Lovable AI (Gemini Flash) to extract structured data: player name, team, status, and reason
5. Only **OUT** players are returned and displayed in a preview list
6. You review the list, remove any you don't want, then click "Import All" to save them to the database
7. The simulation automatically picks up the new injuries

### Changes

**1. New edge function: `supabase/functions/parse-injury-report/index.ts`**
- Receives the pasted text in the request body
- Calls Gemini 2.5 Flash (via Lovable AI -- no API key needed) with a prompt that instructs it to extract only OUT players
- Returns structured JSON array: `[{ player_name, team, status: "OUT", notes }]`
- Validates auth token so only logged-in admins can use it

**2. `src/components/AdminInjuriesTab.tsx` -- Add paste-and-parse UI**
- New collapsible section at top: "Paste Injury Report"
- Large textarea for pasting the PDF text
- "Parse Report" button that calls the edge function
- Shows a preview table of parsed OUT players with checkboxes
- "Import Selected" button that bulk-inserts checked players into `injury_reports`
- Existing manual add form stays below as a fallback

**3. `src/hooks/useInjuries.ts` -- Add bulk insert mutation**
- New `addBulkInjuries` mutation that inserts multiple rows at once
- Deduplicates against existing injuries for today (same player + team = skip)

### Technical Details

**AI prompt structure:**
```
Extract all players with status "Out" from this NBA injury report.
Return JSON array with: player_name, team (full team name), reason.
Only include players marked as "Out", skip "Questionable", "Doubtful", "Probable", "GTD".
```

**Edge function uses Lovable AI endpoint** -- no external API key required. Uses `LOVABLE_API_KEY` secret which is already configured.

**Deduplication:** Before importing, the frontend checks existing injuries for today and filters out duplicates so you can safely re-paste an updated report without creating duplicate entries.

### Files Changed
- New: `supabase/functions/parse-injury-report/index.ts`
- Edit: `src/components/AdminInjuriesTab.tsx` (paste UI + preview table)
- Edit: `src/hooks/useInjuries.ts` (bulk insert mutation)

