
-- Create injury_reports table
CREATE TABLE public.injury_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_name text NOT NULL,
  team text NOT NULL,
  status text NOT NULL DEFAULT 'OUT',
  game_date date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.injury_reports ENABLE ROW LEVEL SECURITY;

-- Admins can manage injury reports
CREATE POLICY "Admins can insert injury reports"
ON public.injury_reports FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update injury reports"
ON public.injury_reports FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete injury reports"
ON public.injury_reports FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Authenticated users can read
CREATE POLICY "Authenticated users can read injury reports"
ON public.injury_reports FOR SELECT
TO authenticated
USING (auth.uid() IS NOT NULL);
