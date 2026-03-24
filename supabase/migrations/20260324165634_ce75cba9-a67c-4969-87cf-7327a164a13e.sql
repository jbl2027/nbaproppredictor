
-- MLB Pitcher Data (season stats CSV uploads)
CREATE TABLE public.mlb_pitcher_data (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  data JSONB NOT NULL,
  uploaded_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.mlb_pitcher_data ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read mlb_pitcher_data" ON public.mlb_pitcher_data FOR SELECT USING (true);
CREATE POLICY "Admins can insert mlb_pitcher_data" ON public.mlb_pitcher_data FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete mlb_pitcher_data" ON public.mlb_pitcher_data FOR DELETE USING (has_role(auth.uid(), 'admin'));

-- MLB Team Batting (team K rates CSV uploads)
CREATE TABLE public.mlb_team_batting (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  data JSONB NOT NULL,
  uploaded_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.mlb_team_batting ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read mlb_team_batting" ON public.mlb_team_batting FOR SELECT USING (true);
CREATE POLICY "Admins can insert mlb_team_batting" ON public.mlb_team_batting FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete mlb_team_batting" ON public.mlb_team_batting FOR DELETE USING (has_role(auth.uid(), 'admin'));

-- MLB Game Logs (pitcher game logs CSV uploads)
CREATE TABLE public.mlb_game_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  data JSONB NOT NULL,
  uploaded_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.mlb_game_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read mlb_game_logs" ON public.mlb_game_logs FOR SELECT USING (true);
CREATE POLICY "Admins can insert mlb_game_logs" ON public.mlb_game_logs FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete mlb_game_logs" ON public.mlb_game_logs FOR DELETE USING (has_role(auth.uid(), 'admin'));

-- MLB Daily Props (fetched from Odds API)
CREATE TABLE public.mlb_daily_props (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id TEXT NOT NULL,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  commence_time TIMESTAMP WITH TIME ZONE NOT NULL,
  pitcher_name TEXT,
  stat_type TEXT,
  line NUMERIC,
  over_odds NUMERIC,
  under_odds NUMERIC,
  bookmaker TEXT,
  prop_type TEXT NOT NULL DEFAULT 'pitcher_prop',
  fetched_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.mlb_daily_props ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can read mlb_daily_props" ON public.mlb_daily_props FOR SELECT USING (auth.uid() IS NOT NULL);
