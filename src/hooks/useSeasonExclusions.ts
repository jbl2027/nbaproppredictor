import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface SeasonExclusion {
  id: string;
  player_name: string;
  team: string;
  reason: string | null;
  created_at: string;
}

export function useSeasonExclusions() {
  const queryClient = useQueryClient();

  const { data: exclusions = [], isLoading } = useQuery({
    queryKey: ["season-exclusions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("season_exclusions")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as SeasonExclusion[];
    },
  });

  const addExclusion = useMutation({
    mutationFn: async (entry: { player_name: string; team: string; reason?: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from("season_exclusions").insert({
        ...entry,
        created_by: user?.id,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["season-exclusions"] }),
  });

  const removeExclusion = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("season_exclusions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["season-exclusions"] }),
  });

  return { exclusions, isLoading, addExclusion, removeExclusion };
}
