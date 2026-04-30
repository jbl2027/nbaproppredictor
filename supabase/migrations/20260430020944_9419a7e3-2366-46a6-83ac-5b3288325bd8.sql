DROP POLICY IF EXISTS "Admins can delete mlb_pick_log" ON public.mlb_pick_log;
CREATE POLICY "Authenticated can delete mlb_pick_log"
ON public.mlb_pick_log
FOR DELETE
TO authenticated
USING (true);