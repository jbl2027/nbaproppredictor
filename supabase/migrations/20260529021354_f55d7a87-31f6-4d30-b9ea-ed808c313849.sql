-- Cached World Cup odds (written by the fetch-worldcup-odds edge function)
CREATE TABLE public.worldcup_odds (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id text NOT NULL,
  home_team text NOT NULL,
  away_team text NOT NULL,
  commence_time timestamp with time zone NOT NULL,
  bookmaker text,
  home_decimal numeric,
  draw_decimal numeric,
  away_decimal numeric,
  over_decimal numeric,
  under_decimal numeric,
  total_point numeric,
  btts_yes_decimal numeric,
  btts_no_decimal numeric,
  fetched_at timestamp with time zone NOT NULL DEFAULT now(),
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT ON public.worldcup_odds TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.worldcup_odds TO authenticated;
GRANT ALL ON public.worldcup_odds TO service_role;

ALTER TABLE public.worldcup_odds ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read worldcup_odds"
ON public.worldcup_odds FOR SELECT USING (true);

CREATE POLICY "Admins can insert worldcup_odds"
ON public.worldcup_odds FOR INSERT TO authenticated
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update worldcup_odds"
ON public.worldcup_odds FOR UPDATE TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete worldcup_odds"
ON public.worldcup_odds FOR DELETE TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- Per-match host advantage toggle (persists across odds refreshes; keyed by event_id)
CREATE TABLE public.worldcup_match_settings (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id text NOT NULL UNIQUE,
  host_advantage boolean NOT NULL DEFAULT false,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT ON public.worldcup_match_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.worldcup_match_settings TO authenticated;
GRANT ALL ON public.worldcup_match_settings TO service_role;

ALTER TABLE public.worldcup_match_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read worldcup_match_settings"
ON public.worldcup_match_settings FOR SELECT USING (true);

CREATE POLICY "Admins can insert worldcup_match_settings"
ON public.worldcup_match_settings FOR INSERT TO authenticated
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update worldcup_match_settings"
ON public.worldcup_match_settings FOR UPDATE TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete worldcup_match_settings"
ON public.worldcup_match_settings FOR DELETE TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));
