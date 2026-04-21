CREATE TABLE public.mlb_lineup_data (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  data JSONB NOT NULL,
  fetched_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.mlb_lineup_data ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read mlb_lineup_data" ON public.mlb_lineup_data FOR SELECT USING (true);
CREATE POLICY "Admins can insert mlb_lineup_data" ON public.mlb_lineup_data FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can update mlb_lineup_data" ON public.mlb_lineup_data FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can delete mlb_lineup_data" ON public.mlb_lineup_data FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));