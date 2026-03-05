
-- Remove admin role from rrashawn89
DELETE FROM public.user_roles WHERE user_id = 'c7e1549f-cd12-4af8-82ed-70944fb46a17' AND role = 'admin';

-- Give them premium subscription instead
INSERT INTO public.user_subscriptions (user_id, subscription_tier, current_period_end)
VALUES ('c7e1549f-cd12-4af8-82ed-70944fb46a17', 'premium', '2099-12-31T23:59:59Z')
ON CONFLICT (user_id) DO UPDATE SET subscription_tier = 'premium', current_period_end = '2099-12-31T23:59:59Z', updated_at = now();
