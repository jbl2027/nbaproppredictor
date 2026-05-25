import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { NCAAB_FREE_DAILY_SIMS } from "@/lib/subscription";

export function useNCAABSimulationUsage() {
  const [ncaabSimCount, setNcaabSimCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const remaining = Math.max(0, NCAAB_FREE_DAILY_SIMS - ncaabSimCount);

  const fetchUsage = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const today = new Date().toISOString().split('T')[0];
    const { data } = await supabase
      .from('simulation_usage')
      .select('ncaab_sim_count')
      .eq('user_id', user.id)
      .eq('usage_date', today)
      .maybeSingle();

    setNcaabSimCount(data?.ncaab_sim_count ?? 0);
    setLoading(false);
  }, []);

  useEffect(() => { fetchUsage(); }, [fetchUsage]);

  const increment = useCallback(async (): Promise<boolean> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const { data, error } = await supabase.rpc('increment_ncaab_sim_count');
    if (error) return false;
    if (typeof data === 'number') setNcaabSimCount(data);
    return true;
  }, []);

  return { ncaabSimCount, remaining, loading, increment, refetch: fetchUsage };
}
