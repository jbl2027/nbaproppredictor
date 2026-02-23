import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";

export interface DailyExclusion {
  id: string;
  player_name: string;
  reason: string | null;
  exclusion_date: string;
  created_at: string;
}

export function useDailyExclusions() {
  const today = format(new Date(), "yyyy-MM-dd");
  const queryClient = useQueryClient();

  const { data: exclusions = [], isLoading } = useQuery({
    queryKey: ["daily-exclusions", today],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("daily_exclusions")
        .select("*")
        .eq("exclusion_date", today)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as DailyExclusion[];
    },
  });

  const addExclusion = useMutation({
    mutationFn: async (entry: { player_name: string; reason?: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from("daily_exclusions").insert({
        ...entry,
        exclusion_date: today,
        created_by: user?.id,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["daily-exclusions"] }),
  });

  const removeExclusion = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("daily_exclusions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["daily-exclusions"] }),
  });

  const clearAll = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("daily_exclusions").delete().eq("exclusion_date", today);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["daily-exclusions"] }),
  });

  return { exclusions, isLoading, addExclusion, removeExclusion, clearAll };
}
