ALTER TABLE public.simulation_usage ADD COLUMN IF NOT EXISTS mlb_sim_count integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.increment_mlb_sim_count()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_today date := CURRENT_DATE;
  v_count integer;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO public.simulation_usage (user_id, usage_date, mlb_sim_count)
  VALUES (v_user, v_today, 1)
  ON CONFLICT (user_id, usage_date)
  DO UPDATE SET mlb_sim_count = public.simulation_usage.mlb_sim_count + 1
  RETURNING mlb_sim_count INTO v_count;

  RETURN v_count;
END;
$function$;