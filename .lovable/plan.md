

## Switch to New API Key and Expand to 9 Daily Refreshes

### 1. Update Edge Function to Use `ODDS_API2`

In `supabase/functions/fetch-player-props/index.ts`, change the secret name from `ODDS_API` to `ODDS_API2` on line 33.

### 2. Replace 3 Cron Jobs with 9

Remove the existing 3 cron jobs (IDs 1, 2, 3) and create 9 new ones. Here are the recommended times, optimized around the NBA schedule (most games tip off between 7-10 PM ET):

| # | Time (ET) | UTC Cron | Why |
|---|-----------|----------|-----|
| 1 | 10:00 AM | `0 15 * * *` | Morning lines posted overnight |
| 2 | 12:00 PM | `0 17 * * *` | Midday update, early injury news |
| 3 | 2:00 PM | `0 19 * * *` | Afternoon movement |
| 4 | 4:00 PM | `0 21 * * *` | Pre-game, shootaround reports in |
| 5 | 5:30 PM | `30 22 * * *` | Key pre-game window |
| 6 | 6:30 PM | `30 23 * * *` | Final lines before first tipoffs |
| 7 | 7:30 PM | `30 0 * * *` | Just after early games tip |
| 8 | 9:00 PM | `0 2 * * *` | Late-slate pre-game |
| 9 | 10:30 PM | `30 3 * * *` | West coast game lines |

This gives strong coverage: 3 refreshes in the morning/early afternoon for research, 3 in the critical pre-game window (4-6:30 PM), and 3 during the evening for live-slate games.

### 3. Update UI Text

The Best Bets page currently says lines refresh at "12:00 PM, 5:30 PM, and 9:00 PM ET." Update this to reflect the new 9x schedule with a simpler message like "Lines refresh every 1-2 hours from 10 AM to 10:30 PM ET."

### Technical Steps

1. Edit `supabase/functions/fetch-player-props/index.ts` -- change `ODDS_API` to `ODDS_API2`
2. Deploy the updated edge function
3. Run SQL to delete old cron jobs (IDs 1, 2, 3)
4. Run SQL to create 9 new cron jobs
5. Update the schedule text in `src/pages/BestBets.tsx`

