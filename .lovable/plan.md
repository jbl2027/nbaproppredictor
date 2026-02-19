

## Client-Side Injury Report Parser

### Problem
The current "Paste Injury Report" feature sends text to a backend AI function, which is slow and unnecessary when the input is already structured as team headers followed by player names.

### Solution
Add a fast, client-side parser that detects the structured format you're using and parses it instantly -- no backend call needed. The AI parser remains as a fallback for unstructured PDF text.

### How the parser works

Your input follows a clear pattern:
```text
ATL @ PHI        <-- game header (ignored)
                 <-- blank line
Hawks            <-- team name (matches known NBA teams)
RayJ Dennis      <-- player (OUT)
Caleb Houstan    <-- player (OUT)
...
76ers            <-- next team
Joel Embiid      <-- player (OUT)
```

The parser will:
1. Split the text into lines
2. Skip blank lines and game headers (lines containing " @ " or " vs ")
3. When a line matches a known NBA team name, set that as the current team
4. All other non-blank lines are treated as player names under the current team
5. Every player is marked as OUT with their team

This produces the same preview table you already have, letting you review, deselect, and import.

### Changes

**1. `src/components/AdminInjuriesTab.tsx`**
- Add a `parseStructuredReport()` function that does client-side parsing using the team list from props
- Update `handleParse` to first try client-side parsing (if team names are detected in the text), and only fall back to the AI edge function for unstructured text
- Result: instant parsing for your format, AI fallback for messy PDF dumps

**2. No other files change** -- the preview table, import flow, deduplication, and simulation boost all work exactly the same once players are parsed.

### Technical Details

Team matching will use a lookup map of all known team names (full names like "Philadelphia 76ers" and short names like "76ers", "Hawks", etc.) to identify team header lines vs player name lines. The map is built from the `teams` prop already passed to the component.

The NBA team short-to-full name mapping (e.g., "Hawks" to "Atlanta Hawks") will be included so the `team` field stored in the database uses full team names, matching what the simulation engine expects.

