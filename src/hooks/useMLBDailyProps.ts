import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { MLBDailyProp } from "@/lib/mlb/types";

export function useMLBDailyProps() {
  return useQuery({
    queryKey: ["mlb-daily-props"],
    queryFn: async (): Promise<{
      props: MLBDailyProp[];
      pitcherProps: MLBDailyProp[];
      batterProps: MLBDailyProp[];
      lastUpdated: string | null;
    }> => {
      const now = new Date().toISOString();

      const [{ data: props, error }, { data: latest }] = await Promise.all([
        (supabase as any)
          .from("mlb_daily_props")
          .select("*")
          .in("prop_type", ["pitcher_prop", "batter_prop"])
          .gt("commence_time", now)
          .order("commence_time", { ascending: true }),
        (supabase as any)
          .from("mlb_daily_props")
          .select("fetched_at")
          .order("fetched_at", { ascending: false })
          .limit(1),
      ]);

      if (error) throw error;

      const all = (props as MLBDailyProp[]) || [];
      return {
        props: all,
        pitcherProps: all.filter((p) => p.prop_type === "pitcher_prop"),
        batterProps: all.filter((p) => p.prop_type === "batter_prop"),
        lastUpdated: latest?.[0]?.fetched_at ?? null,
      };
    },
    staleTime: 60 * 1000,
    refetchInterval: 60 * 1000,
    retry: 1,
  });
}
