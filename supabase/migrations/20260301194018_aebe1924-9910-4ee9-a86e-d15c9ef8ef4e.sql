
CREATE TABLE public.referral_sources (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  source text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.referral_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can insert own referral" ON public.referral_sources
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can read own referral" ON public.referral_sources
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Admins can read all referrals" ON public.referral_sources
  FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));
