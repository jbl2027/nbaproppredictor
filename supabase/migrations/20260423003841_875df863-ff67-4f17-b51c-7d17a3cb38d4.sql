
-- 1. Create batter data table
CREATE TABLE public.mlb_batter_data (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  data JSONB NOT NULL,
  fetched_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.mlb_batter_data ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read mlb_batter_data"
  ON public.mlb_batter_data FOR SELECT USING (true);

CREATE POLICY "Admins can insert mlb_batter_data"
  ON public.mlb_batter_data FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete mlb_batter_data"
  ON public.mlb_batter_data FOR DELETE
  USING (has_role(auth.uid(), 'admin'::app_role));

-- 2. Daily batter stats cron (10:30am ET / 14:30 UTC)
DO $$ BEGIN
  PERFORM cron.unschedule('fetch-mlb-batter-stats-daily');
EXCEPTION WHEN OTHERS THEN NULL; END $$;

SELECT cron.schedule(
  'fetch-mlb-batter-stats-daily',
  '30 14 * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_URL' LIMIT 1) || '/functions/v1/fetch-mlb-batter-stats',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1)
    ),
    body := '{}'::jsonb
  );
  $$
);

-- 3. Three additional fetch-mlb-props cron schedules to catch batter lines as they're posted
-- 11pm ET previous day (3am UTC) — overnight batter lines
DO $$ BEGIN
  PERFORM cron.unschedule('fetch-mlb-props-evening');
EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule(
  'fetch-mlb-props-evening',
  '0 3 * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_URL' LIMIT 1) || '/functions/v1/fetch-mlb-props',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1)
    ),
    body := '{}'::jsonb
  );
  $$
);

-- 12pm ET (4pm UTC) — late morning refresh
DO $$ BEGIN
  PERFORM cron.unschedule('fetch-mlb-props-midday');
EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule(
  'fetch-mlb-props-midday',
  '0 16 * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_URL' LIMIT 1) || '/functions/v1/fetch-mlb-props',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1)
    ),
    body := '{}'::jsonb
  );
  $$
);

-- 4pm ET (8pm UTC) — final pre-game refresh
DO $$ BEGIN
  PERFORM cron.unschedule('fetch-mlb-props-afternoon');
EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule(
  'fetch-mlb-props-afternoon',
  '0 20 * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_URL' LIMIT 1) || '/functions/v1/fetch-mlb-props',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1)
    ),
    body := '{}'::jsonb
  );
  $$
);
