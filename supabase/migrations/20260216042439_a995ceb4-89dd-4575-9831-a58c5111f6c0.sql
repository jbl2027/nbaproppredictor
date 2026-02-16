
-- Create daily_props table to cache API-fetched prop lines and game lines
CREATE TABLE public.daily_props (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id TEXT NOT NULL,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  commence_time TIMESTAMP WITH TIME ZONE NOT NULL,
  player_name TEXT,
  stat_type TEXT,
  line NUMERIC,
  over_odds NUMERIC,
  under_odds NUMERIC,
  bookmaker TEXT,
  spread NUMERIC,
  total NUMERIC,
  prop_type TEXT NOT NULL DEFAULT 'player_prop',
  fetched_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.daily_props ENABLE ROW LEVEL SECURITY;

-- Authenticated users can read
CREATE POLICY "Authenticated users can read daily_props"
  ON public.daily_props
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Service role (edge function) handles inserts/deletes via service_role key
-- No insert/delete policies needed for anon/authenticated since edge function uses service_role

-- Index for fast lookups
CREATE INDEX idx_daily_props_commence ON public.daily_props (commence_time);
CREATE INDEX idx_daily_props_fetched ON public.daily_props (fetched_at);
