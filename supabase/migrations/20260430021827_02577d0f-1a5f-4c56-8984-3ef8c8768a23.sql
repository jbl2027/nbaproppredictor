DO $$ BEGIN PERFORM cron.unschedule('grade-mlb-picks-daily'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
DROP TABLE IF EXISTS public.mlb_pick_log;