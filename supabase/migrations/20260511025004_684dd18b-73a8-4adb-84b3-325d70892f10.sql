CREATE TABLE public.mlb_game_weather (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  game_date DATE NOT NULL,
  home_team TEXT NOT NULL,
  temp_f NUMERIC,
  humidity NUMERIC,
  is_dome BOOLEAN NOT NULL DEFAULT false,
  fetched_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(game_date, home_team)
);

ALTER TABLE public.mlb_game_weather ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read mlb_game_weather"
  ON public.mlb_game_weather FOR SELECT USING (true);

CREATE POLICY "Service role can insert mlb_game_weather"
  ON public.mlb_game_weather FOR INSERT WITH CHECK (true);

CREATE POLICY "Service role can update mlb_game_weather"
  ON public.mlb_game_weather FOR UPDATE USING (true);

CREATE INDEX idx_mlb_game_weather_date ON public.mlb_game_weather(game_date);