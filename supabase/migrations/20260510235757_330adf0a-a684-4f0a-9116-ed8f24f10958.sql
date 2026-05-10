CREATE TABLE public.mlb_statcast_data (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  data JSONB NOT NULL,
  uploaded_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.mlb_statcast_data ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read mlb_statcast_data"
  ON public.mlb_statcast_data FOR SELECT USING (true);

CREATE POLICY "Admins can insert mlb_statcast_data"
  ON public.mlb_statcast_data FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete mlb_statcast_data"
  ON public.mlb_statcast_data FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));