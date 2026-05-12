import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { MLBBatterData } from "@/lib/mlb/batterTypes";

export function useMLBBatterData() {
  return useQuery({
    queryKey: ["mlb-batter-data"],
    queryFn: async (): Promise<MLBBatterData | null> => {
      const { data, error } = await (supabase as any)
        .from("mlb_batter_data")
        .select("data")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return (data?.[0]?.data as MLBBatterData) || null;
    },
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
