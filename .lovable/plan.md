

## Optimize API Usage: Time-Aware Prop Fetching

### The Idea

Instead of always fetching today + tomorrow for every refresh, only include tomorrow's games in the later scans when users actually start researching the next day's slate.

### Proposed Schedule

| Scan Time (ET) | UTC Hour | Fetch Scope |
|----------------|----------|-------------|
| 10:00 AM | 15 | Today only |
| 12:00 PM | 17 | Today only |
| 2:00 PM | 19 | Today only |
| 4:00 PM | 21 | Today only |
| 5:30 PM | 22 | Today only |
| 6:30 PM | 23 | Today only |
| 7:30 PM | 0 | Today only |
| 9:00 PM | 2 | Today + Tomorrow |
| 10:30 PM | 3 | Today + Tomorrow |

The first 7 scans only fetch games tipping off today (saves ~50% of API calls on those runs). The last 2 scans expand to include tomorrow so users have next-day lines ready by morning.

### How It Works

The edge function already knows the current UTC hour. We just add a simple check:

- If the current UTC hour is before 2 AM UTC (before 9 PM ET), set the cutoff to end-of-today
- If it's 2 AM UTC or later (9 PM ET+), set the cutoff to end-of-tomorrow

This is clean because we don't need to change the cron jobs at all -- the function itself decides what to fetch based on when it runs.

### Technical Change

**File: `supabase/functions/fetch-player-props/index.ts`** (lines 117-124)

Replace the static "tomorrow" cutoff with a dynamic one:

```typescript
// Determine fetch window based on time of day
// Before 9 PM ET (2 AM UTC next day): today's games only
// 9 PM ET onward: include tomorrow's games too
const utcHour = now.getUTCHours();
const includeTomorrow = utcHour >= 2 && utcHour < 15; 
// UTC 2-14 = ET 9PM-9AM (evening + overnight)
// UTC 15-1 = ET 10AM-8PM (daytime, today only)

const cutoff = new Date(now);
if (includeTomorrow) {
  cutoff.setUTCDate(cutoff.getUTCDate() + 2);
} else {
  cutoff.setUTCDate(cutoff.getUTCDate() + 1);
}
cutoff.setUTCHours(23, 59, 59, 999);

const eventsToFetch = eventIds.filter((id: string) => {
  const event = futureEvents.find((e: any) => e.id === id);
  return event && new Date(event.commence_time) <= cutoff;
});
```

### Impact

- Saves roughly 50% of per-event API calls on 7 out of 9 daily runs
- Tomorrow's lines still appear by 9 PM ET, giving users overnight to research
- No cron job changes needed -- the logic is self-contained in the function
- Game line data (spreads/totals) for all future events is still fetched every run since that's a single cheap API call

