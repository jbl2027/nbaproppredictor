import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface AltHitOdds {
  player_name: string;
  home_team: string;
  away_team: string;
  line: number;
  over_odds: number | null;
  bookmaker: string | null;
}

export interface AltHitOddsResult {
  // Keyed by `${playerNameLower}|${away} @ ${home}` and also by playerNameLower alone (fallback)
  byKey: Record<string, AltHitOdds>;
  byName: Record<string, AltHitOdds>;
  lastUpdated: string | null;
}

export function useMLBAltHitOdds() {
  return useQuery({
    queryKey: ["mlb-alt-hit-odds"],
    queryFn: async (): Promise<AltHitOddsResult> => {
      const { data, error } = await (supabase as any)
        .from("mlb_alt_hit_odds")
        .select("player_name, home_team, away_team, line, over_odds, bookmaker, fetched_at")
        .order("fetched_at", { ascending: false });
      if (error) throw error;

      const byKey: Record<string, AltHitOdds> = {};
      const byName: Record<string, AltHitOdds> = {};
      let lastUpdated: string | null = null;
      for (const row of (data || []) as any[]) {
        if (!lastUpdated && row.fetched_at) lastUpdated = row.fetched_at;
        const entry: AltHitOdds = {
          player_name: row.player_name,
          home_team: row.home_team,
          away_team: row.away_team,
          line: Number(row.line),
          over_odds: row.over_odds,
          bookmaker: row.bookmaker,
        };
        const nameKey = row.player_name.toLowerCase();
        const gameKey = `${nameKey}|${row.away_team} @ ${row.home_team}`;
        if (!byKey[gameKey]) byKey[gameKey] = entry;
        if (!byName[nameKey]) byName[nameKey] = entry;
      }
      return { byKey, byName, lastUpdated };
    },
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
