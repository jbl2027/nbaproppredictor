ALTER TABLE public.mlb_statcast_data ADD COLUMN IF NOT EXISTS validated boolean NOT NULL DEFAULT false;
UPDATE public.mlb_statcast_data SET validated = true WHERE validated = false;