import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface WeatherEntry {
  temp_f: number | null;
  humidity: number | null;
  is_dome: boolean;
}

export type WeatherLookup = Record<string, WeatherEntry>;

function todayET(): string {
  const et = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
  const y = et.getFullYear();
  const m = String(et.getMonth() + 1).padStart(2, "0");
  const d = String(et.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function useMLBWeather() {
  const date = todayET();
  return useQuery({
    queryKey: ["mlb-weather", date],
    queryFn: async (): Promise<WeatherLookup> => {
      const { data, error } = await (supabase as any)
        .from("mlb_game_weather")
        .select("home_team, temp_f, humidity, is_dome")
        .eq("game_date", date);
      if (error) {
        console.warn("Weather table empty/missing — running without weather data", error);
        return {};
      }
      const out: WeatherLookup = {};
      for (const row of data || []) {
        out[row.home_team] = {
          temp_f: row.temp_f,
          humidity: row.humidity,
          is_dome: row.is_dome,
        };
      }
      return out;
    },
    staleTime: 30 * 60 * 1000,
    retry: false,
  });
}
