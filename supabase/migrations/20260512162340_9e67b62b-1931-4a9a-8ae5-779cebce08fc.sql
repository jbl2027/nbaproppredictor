CREATE TABLE public.mlb_pitcher_statcast (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  data jsonb NOT NULL,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.mlb_pitcher_statcast ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read mlb_pitcher_statcast" ON public.mlb_pitcher_statcast FOR SELECT USING (true);
CREATE POLICY "Admins can insert mlb_pitcher_statcast" ON public.mlb_pitcher_statcast FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can delete mlb_pitcher_statcast" ON public.mlb_pitcher_statcast FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));