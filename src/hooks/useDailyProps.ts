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
    queryFn: async (): Promise<{ props: DailyProp[]; fromCache: boolean }> => {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error("Not authenticated");

      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/fetch-player-props`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `HTTP ${res.status}`);
      }

      return res.json();
    },
    staleTime: 5 * 60 * 1000, // 5 min before refetch
    retry: 1,
  });
}
