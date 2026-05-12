import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface BatterGameLog {
  name: string;
  date: string;
  opponent: string;
  team: string;
  pa: number;
  ab: number;
  hits: number;
  doubles: number;
  triples: number;
  homeRuns: number;
  tb: number;
  so: number;
  bb: number;
  rbi: number;
  runs: number;
  season: number;
}

export function useMLBBatterGameLogs() {
  return useQuery({
    queryKey: ["mlb-batter-game-logs"],
    queryFn: async (): Promise<BatterGameLog[]> => {
      const { data, error } = await (supabase as any)
        .from("mlb_batter_game_logs")
        .select("data")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return (data?.[0]?.data as BatterGameLog[]) || [];
    },
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
