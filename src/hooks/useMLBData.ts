import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { MLBPitcherData, MLBTeamKRates, GameLog } from "@/lib/mlb/types";

export function useMLBPitcherData() {
  return useQuery({
    queryKey: ["mlb-pitcher-data"],
    queryFn: async (): Promise<MLBPitcherData | null> => {
      const { data, error } = await (supabase as any)
        .from("mlb_pitcher_data")
        .select("data")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return (data?.[0]?.data as MLBPitcherData) || null;
    },
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}

function parseTeamRates(raw: any): { kRates: Record<string, number>; hRates: Record<string, number> } {
  const kRates: Record<string, number> = {};
  const hRates: Record<string, number> = {};
  for (const [team, val] of Object.entries(raw || {})) {
    if (typeof val === "number") {
      kRates[team] = val; // legacy format
    } else if (val && typeof val === "object") {
      const v = val as { kRate?: number; hRate?: number };
      if (v.kRate != null) kRates[team] = v.kRate;
      if (v.hRate != null) hRates[team] = v.hRate;
    }
  }
  return { kRates, hRates };
}

export function useMLBTeamBatting() {
  return useQuery({
    queryKey: ["mlb-team-batting"],
    queryFn: async (): Promise<{ kRates: Record<string, number>; hRates: Record<string, number> } | null> => {
      const { data, error } = await (supabase as any)
        .from("mlb_team_batting")
        .select("data")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      const raw = data?.[0]?.data;
      return raw ? parseTeamRates(raw) : null;
    },
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}

const ABBREV_FIXES: Record<string, string> = {
  "KC": "KCR", "CWS": "CHW", "SD": "SDP", "SF": "SFG", "TB": "TBR", "WSH": "WSN"
};

function normalizeGameLogs(logs: GameLog[]): GameLog[] {
  return logs.map(log => ({
    ...log,
    team: ABBREV_FIXES[log.team] || log.team,
    opponent: ABBREV_FIXES[log.opponent] || log.opponent,
  }));
}

export function useMLBGameLogs() {
  return useQuery({
    queryKey: ["mlb-game-logs"],
    queryFn: async (): Promise<GameLog[] | null> => {
      const { data, error } = await (supabase as any)
        .from("mlb_game_logs")
        .select("data")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      const raw = (data?.[0]?.data as GameLog[]) || null;
      return raw ? normalizeGameLogs(raw) : null;
    },
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
