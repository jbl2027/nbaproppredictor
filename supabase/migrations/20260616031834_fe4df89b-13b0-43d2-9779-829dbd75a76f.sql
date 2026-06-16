ALTER TABLE public.mlb_daily_props
  ADD COLUMN IF NOT EXISTS market_consensus_prob float8,
  ADD COLUMN IF NOT EXISTS best_over_odds float8,
  ADD COLUMN IF NOT EXISTS best_over_book text,
  ADD COLUMN IF NOT EXISTS book_count int NOT NULL DEFAULT 0;