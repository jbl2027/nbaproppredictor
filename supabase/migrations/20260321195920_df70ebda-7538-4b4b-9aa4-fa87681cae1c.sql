-- Table to track uploaded result files
CREATE TABLE public.daily_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  result_date date NOT NULL DEFAULT CURRENT_DATE,
  file_path text NOT NULL,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.daily_results ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read daily_results"
  ON public.daily_results FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Public can read daily_results"
  ON public.daily_results FOR SELECT TO anon
  USING (true);

CREATE POLICY "Admins can insert daily_results"
  ON public.daily_results FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete daily_results"
  ON public.daily_results FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

INSERT INTO storage.buckets (id, name, public)
VALUES ('results', 'results', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read results" ON storage.objects
  FOR SELECT USING (bucket_id = 'results');

CREATE POLICY "Admins upload results" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'results' AND public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins delete results" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'results' AND public.has_role(auth.uid(), 'admin'::app_role));