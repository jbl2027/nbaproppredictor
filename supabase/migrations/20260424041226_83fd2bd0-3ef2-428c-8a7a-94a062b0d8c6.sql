CREATE TABLE public.mlb_batter_game_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  data JSONB NOT NULL,
  uploaded_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.mlb_batter_game_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read mlb_batter_game_logs"
ON public.mlb_batter_game_logs
FOR SELECT
USING (true);

CREATE POLICY "Admins can insert mlb_batter_game_logs"
ON public.mlb_batter_game_logs
FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete mlb_batter_game_logs"
ON public.mlb_batter_game_logs
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));