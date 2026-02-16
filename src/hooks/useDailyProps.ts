import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface DailyProp {
  id: string;
  event_id: string;
  home_team: string;
  away_team: string;
  commence_time: string;
  player_name: string | null;
  stat_type: string | null;
  line: number | null;
  over_odds: number | null;
  under_odds: number | null;
  bookmaker: string | null;
  spread: number | null;
  total: number | null;
  prop_type: string;
  fetched_at: string;
}

export function useDailyProps() {
  return useQuery({
    queryKey: ["daily-props"],
    queryFn: async (): Promise<{ props: DailyProp[]; lastUpdated: string | null }> => {
      const now = new Date().toISOString();

      // Read player props directly from cache table — only future games
      const { data: props, error } = await supabase
        .from("daily_props")
        .select("*")
        .eq("prop_type", "player_prop")
        .gt("commence_time", now)
        .order("commence_time", { ascending: true });

      if (error) throw error;

      // Get last fetched timestamp
      const { data: latest } = await supabase
        .from("daily_props")
        .select("fetched_at")
        .order("fetched_at", { ascending: false })
        .limit(1);

      const lastUpdated = latest?.[0]?.fetched_at ?? null;

      return {
        props: (props as DailyProp[]) || [],
        lastUpdated,
      };
    },
    staleTime: 2 * 60 * 1000, // 2 min
    retry: 1,
  });
}
