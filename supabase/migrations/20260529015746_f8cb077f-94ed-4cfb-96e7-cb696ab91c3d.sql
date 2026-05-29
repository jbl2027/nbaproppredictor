CREATE TABLE public.worldcup_teams (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  team TEXT NOT NULL,
  attack NUMERIC,
  defense NUMERIC,
  matches_used INTEGER,
  in_world_cup BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT ON public.worldcup_teams TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.worldcup_teams TO authenticated;
GRANT ALL ON public.worldcup_teams TO service_role;

ALTER TABLE public.worldcup_teams ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read worldcup_teams"
ON public.worldcup_teams
FOR SELECT
USING (true);

CREATE POLICY "Admins can insert worldcup_teams"
ON public.worldcup_teams
FOR INSERT
TO authenticated
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update worldcup_teams"
ON public.worldcup_teams
FOR UPDATE
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete worldcup_teams"
ON public.worldcup_teams
FOR DELETE
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));