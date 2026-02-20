import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { InjuryReport } from "@/lib/types";
import { format } from "date-fns";

export function useInjuries(dateStr?: string) {
  const today = dateStr || format(new Date(), "yyyy-MM-dd");
  const queryClient = useQueryClient();

  const { data: injuries = [], isLoading } = useQuery({
    queryKey: ["injuries", today],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("injury_reports")
        .select("*")
        .eq("game_date", today);
      if (error) throw error;
      return (data || []) as InjuryReport[];
    },
  });

  const addInjury = useMutation({
    mutationFn: async (report: { player_name: string; team: string; status: string; game_date: string; notes?: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from("injury_reports").insert({
        ...report,
        created_by: user?.id,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["injuries"] }),
  });

  const removeInjury = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("injury_reports").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["injuries"] }),
  });

  const addBulkInjuries = useMutation({
    mutationFn: async (reports: { player_name: string; team: string; status: string; game_date: string; notes?: string }[]) => {
      const { data: { user } } = await supabase.auth.getUser();
      // Deduplicate against existing
      const existingKeys = new Set(injuries.map((i) => `${i.player_name.toLowerCase()}|${i.team.toLowerCase()}`));
      const newReports = reports.filter(
        (r) => !existingKeys.has(`${r.player_name.toLowerCase()}|${r.team.toLowerCase()}`)
      );
      if (newReports.length === 0) return 0;
      const { error } = await supabase.from("injury_reports").insert(
        newReports.map((r) => ({ ...r, created_by: user?.id } as any))
      );
      if (error) throw error;
      return newReports.length;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["injuries"] }),
  });

  const removeAllInjuries = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("injury_reports").delete().eq("game_date", today);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["injuries"] }),
  });

  return { injuries, isLoading, addInjury, removeInjury, addBulkInjuries, removeAllInjuries };
}
