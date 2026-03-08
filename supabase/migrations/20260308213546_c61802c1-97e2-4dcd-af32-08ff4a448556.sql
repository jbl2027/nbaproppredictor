
CREATE TABLE public.ncaab_data (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  data jsonb NOT NULL,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ncaab_data ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read ncaab_data" ON public.ncaab_data FOR SELECT USING (true);
CREATE POLICY "Admins can insert ncaab_data" ON public.ncaab_data FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete ncaab_data" ON public.ncaab_data FOR DELETE USING (has_role(auth.uid(), 'admin'));
