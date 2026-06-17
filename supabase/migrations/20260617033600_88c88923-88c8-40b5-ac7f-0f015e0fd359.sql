ALTER TABLE public.mlb_daily_props
  ADD COLUMN IF NOT EXISTS avg_over_odds float8,
  ADD COLUMN IF NOT EXISTS book_odds jsonb;