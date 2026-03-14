
CREATE TABLE public.ncaab_daily_odds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL,
  home_team text NOT NULL,
  away_team text NOT NULL,
  commence_time timestamptz NOT NULL,
  spread_home numeric,
  spread_away numeric,
  total numeric,
  home_ml integer,
  away_ml integer,
  bookmaker text,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ncaab_daily_odds ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read ncaab_daily_odds"
  ON public.ncaab_daily_odds
  FOR SELECT
  TO authenticated
  USING (auth.uid() IS NOT NULL);
