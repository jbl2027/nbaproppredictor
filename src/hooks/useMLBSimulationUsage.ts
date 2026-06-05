import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { MLB_FREE_DAILY_SIMS } from "@/lib/subscription";

export function useMLBSimulationUsage() {
  const [mlbSimCount, setMlbSimCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const remaining = Math.max(0, MLB_FREE_DAILY_SIMS - mlbSimCount);

  const fetchUsage = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const today = new Date().toISOString().split('T')[0];
    const { data } = await supabase
      .from('simulation_usage')
      .select('mlb_sim_count')
      .eq('user_id', user.id)
      .eq('usage_date', today)
      .maybeSingle();

    setMlbSimCount((data as any)?.mlb_sim_count ?? 0);
    setLoading(false);
  }, []);

  useEffect(() => { fetchUsage(); }, [fetchUsage]);

  const increment = useCallback(async (): Promise<boolean> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const { data, error } = await (supabase as any).rpc('increment_mlb_sim_count');
    if (error) return false;
    if (typeof data === 'number') setMlbSimCount(data);
    return true;
  }, []);

  return { mlbSimCount, remaining, loading, increment, refetch: fetchUsage };
}
