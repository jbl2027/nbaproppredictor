
-- 1. mlb_game_weather: drop permissive insert/update
DROP POLICY IF EXISTS "Service role can insert mlb_game_weather" ON public.mlb_game_weather;
DROP POLICY IF EXISTS "Service role can update mlb_game_weather" ON public.mlb_game_weather;

-- 2. referral_sources: drop always-true insert
DROP POLICY IF EXISTS "Service role can insert referral_sources" ON public.referral_sources;

-- 3. simulation_usage: remove user UPDATE, add unique constraint, add SECURITY DEFINER RPCs
DROP POLICY IF EXISTS "Users can update own usage" ON public.simulation_usage;

-- Deduplicate any existing duplicates before adding unique constraint
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id, usage_date ORDER BY created_at) AS rn
  FROM public.simulation_usage
)
DELETE FROM public.simulation_usage WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

ALTER TABLE public.simulation_usage
  ADD CONSTRAINT simulation_usage_user_date_unique UNIQUE (user_id, usage_date);

CREATE OR REPLACE FUNCTION public.increment_nba_sim_count()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_today date := CURRENT_DATE;
  v_count integer;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO public.simulation_usage (user_id, usage_date, sim_count)
  VALUES (v_user, v_today, 1)
  ON CONFLICT (user_id, usage_date)
  DO UPDATE SET sim_count = public.simulation_usage.sim_count + 1
  RETURNING sim_count INTO v_count;

  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_ncaab_sim_count()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_today date := CURRENT_DATE;
  v_count integer;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO public.simulation_usage (user_id, usage_date, ncaab_sim_count)
  VALUES (v_user, v_today, 1)
  ON CONFLICT (user_id, usage_date)
  DO UPDATE SET ncaab_sim_count = public.simulation_usage.ncaab_sim_count + 1
  RETURNING ncaab_sim_count INTO v_count;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_nba_sim_count() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.increment_ncaab_sim_count() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_nba_sim_count() TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_ncaab_sim_count() TO authenticated;

-- 4. Make results bucket private (signed URLs required)
UPDATE storage.buckets SET public = false WHERE id = 'results';
