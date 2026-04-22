CREATE POLICY "Service role can insert referral_sources"
  ON public.referral_sources
  FOR INSERT
  WITH CHECK (true);