import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { NBAData } from "@/lib/types";

export function useGameData() {
  return useQuery({
    queryKey: ["game-data"],
    queryFn: async (): Promise<NBAData | null> => {
      const { data, error } = await supabase
        .from("game_data")
        .select("data")
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (error) {
        if (error.code === "PGRST116") return null; // no rows
        throw error;
      }

      return data.data as unknown as NBAData;
    },
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
