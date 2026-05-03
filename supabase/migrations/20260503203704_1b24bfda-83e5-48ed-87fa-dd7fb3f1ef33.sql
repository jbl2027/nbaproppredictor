CREATE TABLE public.mlb_pick_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pick_date date NOT NULL DEFAULT CURRENT_DATE,
  player_name text NOT NULL,
  player_type text NOT NULL,
  team text,
  opponent text,
  game_label text,
  stat_type text NOT NULL,
  line numeric NOT NULL,
  direction text NOT NULL,
  projected numeric,
  edge numeric,
  win_prob numeric,
  confidence text,
  over_odds numeric,
  under_odds numeric,
  result text,
  actual_value numeric,
  graded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);

ALTER TABLE public.mlb_pick_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read mlb_pick_log"
  ON public.mlb_pick_log FOR SELECT
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can insert mlb_pick_log"
  ON public.mlb_pick_log FOR INSERT
  TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update mlb_pick_log"
  ON public.mlb_pick_log FOR UPDATE
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete mlb_pick_log"
  ON public.mlb_pick_log FOR DELETE
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_mlb_pick_log_date ON public.mlb_pick_log(pick_date DESC);