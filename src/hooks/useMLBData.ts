import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { MLBPitcherData, MLBTeamKRates, GameLog } from "@/lib/mlb/types";

export function useMLBPitcherData() {
  return useQuery({
    queryKey: ["mlb-pitcher-data"],
    queryFn: async (): Promise<MLBPitcherData | null> => {
      const { data, error } = await supabase
        .from("mlb_pitcher_data")
        .select("data")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return (data?.[0]?.data as unknown as MLBPitcherData) || null;
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useMLBTeamBatting() {
  return useQuery({
    queryKey: ["mlb-team-batting"],
    queryFn: async (): Promise<MLBTeamKRates | null> => {
      const { data, error } = await supabase
        .from("mlb_team_batting")
        .select("data")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return (data?.[0]?.data as unknown as MLBTeamKRates) || null;
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useMLBGameLogs() {
  return useQuery({
    queryKey: ["mlb-game-logs"],
    queryFn: async (): Promise<GameLog[] | null> => {
      const { data, error } = await supabase
        .from("mlb_game_logs")
        .select("data")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return (data?.[0]?.data as unknown as GameLog[]) || null;
    },
    staleTime: 5 * 60 * 1000,
  });
}
