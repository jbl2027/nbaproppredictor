import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface LineupBatter {
  name: string;
  kRate: number;
  batSide: "L" | "R" | "S";
}

export interface LineupInfo {
  confirmed: boolean;
  lineupKRate: number | null;
  leftyCount: number;
  rightyCount: number;
  batters: LineupBatter[];
}

export interface PitcherSplits {
  vsLeft: { kPerBF: number; hPerBF: number; bf: number };
  vsRight: { kPerBF: number; hPerBF: number; bf: number };
}

export interface GameLineupData {
  gameDate: string;
  homeTeam: string;
  awayTeam: string;
  homePitcher: string | null;
  awayPitcher: string | null;
  homePitcherHand: "L" | "R" | null;
  awayPitcherHand: "L" | "R" | null;
  homeLineup: LineupInfo | null;
  awayLineup: LineupInfo | null;
  homePitcherSplits: PitcherSplits | null;
  awayPitcherSplits: PitcherSplits | null;
  fetchedAt: string;
}

export type MLBLineupDataMap = Record<string, GameLineupData>;

export function useMLBLineupData() {
  return useQuery({
    queryKey: ["mlb-lineup-data"],
    queryFn: async (): Promise<MLBLineupDataMap | null> => {
      const { data, error } = await (supabase as any)
        .from("mlb_lineup_data")
        .select("data")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return (data?.[0]?.data as MLBLineupDataMap) || null;
    },
    staleTime: 3 * 60 * 1000,
    retry: 1,
  });
}
