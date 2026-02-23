
-- Season exclusions table
CREATE TABLE public.season_exclusions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_name text NOT NULL,
  team text NOT NULL,
  reason text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.season_exclusions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read season_exclusions"
  ON public.season_exclusions FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can insert season_exclusions"
  ON public.season_exclusions FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete season_exclusions"
  ON public.season_exclusions FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Daily exclusions table
CREATE TABLE public.daily_exclusions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_name text NOT NULL,
  reason text,
  exclusion_date date NOT NULL DEFAULT CURRENT_DATE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.daily_exclusions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read daily_exclusions"
  ON public.daily_exclusions FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can insert daily_exclusions"
  ON public.daily_exclusions FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete daily_exclusions"
  ON public.daily_exclusions FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));
