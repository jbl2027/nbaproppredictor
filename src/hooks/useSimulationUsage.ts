import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FREE_DAILY_SIMS } from "@/lib/subscription";

export function useSimulationUsage() {
  const [simCount, setSimCount] = useState(0);
  const [bonusSims, setBonusSims] = useState(0);
  const [loading, setLoading] = useState(true);

  const remaining = Math.max(0, FREE_DAILY_SIMS + bonusSims - simCount);

  const fetchUsage = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const today = new Date().toISOString().split('T')[0];
    const { data } = await supabase
      .from('simulation_usage')
      .select('sim_count, bonus_sims')
      .eq('user_id', user.id)
      .eq('usage_date', today)
      .maybeSingle();

    if (data) {
      setSimCount(data.sim_count);
      setBonusSims(data.bonus_sims);
    } else {
      setSimCount(0);
      setBonusSims(0);
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchUsage(); }, [fetchUsage]);

  const increment = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const today = new Date().toISOString().split('T')[0];

    // Upsert: insert or update
    const { data: existing } = await supabase
      .from('simulation_usage')
      .select('id, sim_count')
      .eq('user_id', user.id)
      .eq('usage_date', today)
      .maybeSingle();

    if (existing) {
      await supabase
        .from('simulation_usage')
        .update({ sim_count: existing.sim_count + 1 })
        .eq('id', existing.id);
      setSimCount(existing.sim_count + 1);
    } else {
      await supabase
        .from('simulation_usage')
        .insert({ user_id: user.id, usage_date: today, sim_count: 1 });
      setSimCount(1);
    }
    return true;
  }, []);

  return { simCount, bonusSims, remaining, loading, increment, refetch: fetchUsage };
}
