CREATE TABLE public.mlb_alt_hit_odds (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id text NOT NULL,
  home_team text NOT NULL,
  away_team text NOT NULL,
  commence_time timestamptz,
  player_name text NOT NULL,
  line numeric NOT NULL,
  over_odds integer,
  bookmaker text,
  fetched_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.mlb_alt_hit_odds TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mlb_alt_hit_odds TO authenticated;
GRANT ALL ON public.mlb_alt_hit_odds TO service_role;

ALTER TABLE public.mlb_alt_hit_odds ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read mlb_alt_hit_odds"
  ON public.mlb_alt_hit_odds FOR SELECT USING (true);

CREATE POLICY "Admins can insert mlb_alt_hit_odds"
  ON public.mlb_alt_hit_odds FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete mlb_alt_hit_odds"
  ON public.mlb_alt_hit_odds FOR DELETE
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Twice-daily fetch of 1+ hit alternate odds (12pm ET / 16 UTC and 4pm ET / 20 UTC)
DO $$ BEGIN
  PERFORM cron.unschedule('fetch-mlb-alt-hit-odds-midday');
EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule(
  'fetch-mlb-alt-hit-odds-midday',
  '0 16 * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_URL' LIMIT 1) || '/functions/v1/fetch-mlb-alt-hit-odds',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1)
    ),
    body := '{}'::jsonb
  );
  $$
);

DO $$ BEGIN
  PERFORM cron.unschedule('fetch-mlb-alt-hit-odds-afternoon');
EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule(
  'fetch-mlb-alt-hit-odds-afternoon',
  '0 20 * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_URL' LIMIT 1) || '/functions/v1/fetch-mlb-alt-hit-odds',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1)
    ),
    body := '{}'::jsonb
  );
  $$
);