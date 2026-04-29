CREATE TABLE public.mlb_pick_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  pick_date DATE NOT NULL DEFAULT CURRENT_DATE,
  player_name TEXT NOT NULL,
  player_team TEXT,
  opp_team TEXT,
  game TEXT,
  prop_category TEXT NOT NULL,
  stat_type TEXT NOT NULL,
  line NUMERIC NOT NULL,
  projected NUMERIC NOT NULL,
  edge NUMERIC NOT NULL,
  over_prob NUMERIC NOT NULL,
  under_prob NUMERIC NOT NULL,
  confidence TEXT NOT NULL,
  direction TEXT NOT NULL,
  over_odds INTEGER,
  under_odds INTEGER,
  actual_result NUMERIC,
  pick_won BOOLEAN,
  graded_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.mlb_pick_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read mlb_pick_log" ON public.mlb_pick_log FOR SELECT USING (true);
CREATE POLICY "Authenticated can insert mlb_pick_log" ON public.mlb_pick_log FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated can update mlb_pick_log" ON public.mlb_pick_log FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Admins can delete mlb_pick_log" ON public.mlb_pick_log FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_mlb_pick_log_date ON public.mlb_pick_log (pick_date);
CREATE INDEX idx_mlb_pick_log_graded ON public.mlb_pick_log (graded_at);