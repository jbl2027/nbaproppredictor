import { useState } from "react";
import { useDailyExclusions } from "@/hooks/useDailyExclusions";
import { toast } from "sonner";
import { Trash2, X } from "lucide-react";
import { format } from "date-fns";

export function AdminExclusionsTab() {
  const { exclusions, isLoading, addExclusion, removeExclusion, clearAll } = useDailyExclusions();
  const [playerName, setPlayerName] = useState("");
  const [reason, setReason] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const handleAdd = async () => {
    if (!playerName.trim()) return toast.error("Enter a player name");
    try {
      await addExclusion.mutateAsync({
        player_name: playerName.trim(),
        reason: reason.trim() || undefined,
      });
      toast.success(`Excluded ${playerName.trim()} from Best Bets today`);
      setPlayerName("");
      setReason("");
    } catch (err: any) {
      toast.error("Failed: " + err.message);
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await removeExclusion.mutateAsync(id);
      toast.success("Removed exclusion");
    } catch (err: any) {
      toast.error("Failed: " + err.message);
    }
  };

  const handleClearAll = async () => {
    try {
      await clearAll.mutateAsync();
      toast.success("Cleared all daily exclusions");
      setConfirmClear(false);
    } catch (err: any) {
      toast.error("Failed: " + err.message);
    }
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-7">
      <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-5">
        Daily Best Bets Exclusions — {format(new Date(), "MMM d, yyyy")}
      </div>

      <p className="text-sm text-text2 mb-4">
        Hide specific players from the Best Bets table for today. Useful when qualitative factors are messing with projections.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
        <input
          value={playerName}
          onChange={(e) => setPlayerName(e.target.value)}
          placeholder="Player name"
          onKeyDown={(e) => e.key === "Enter" && handleAdd()}
          className="sm:col-span-1 bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm"
        />
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Reason (optional)"
          onKeyDown={(e) => e.key === "Enter" && handleAdd()}
          className="sm:col-span-1 bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm"
        />
        <button
          onClick={handleAdd}
          disabled={addExclusion.isPending}
          className="py-3 border-none rounded-xl text-sm font-semibold cursor-pointer bg-gradient-to-br from-primary to-primary/80 text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none"
        >
          {addExclusion.isPending ? "Adding..." : "Exclude"}
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10">
          <div className="w-6 h-6 border-[3px] border-border border-t-primary rounded-full animate-spin" />
        </div>
      ) : exclusions.length === 0 ? (
        <p className="text-sm text-text3 text-center py-8">No players excluded today.</p>
      ) : (
        <>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs text-text3 font-semibold">
              {exclusions.length} excluded today
            </span>
            {!confirmClear ? (
              <button
                onClick={() => setConfirmClear(true)}
                className="text-xs text-text3 hover:text-nba-red transition-colors bg-transparent border-none cursor-pointer"
              >
                Clear All
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-nba-red font-medium">Are you sure?</span>
                <button
                  onClick={handleClearAll}
                  disabled={clearAll.isPending}
                  className="text-xs text-nba-red font-semibold bg-transparent border-none cursor-pointer hover:underline"
                >
                  {clearAll.isPending ? "Clearing..." : "Yes, clear all"}
                </button>
                <button
                  onClick={() => setConfirmClear(false)}
                  className="text-xs text-text3 bg-transparent border-none cursor-pointer hover:underline"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2">
            {exclusions.map((ex) => (
              <div
                key={ex.id}
                className="flex items-center justify-between bg-surface2 rounded-xl px-4 py-3"
              >
                <div>
                  <span className="text-foreground font-medium text-sm">{ex.player_name}</span>
                  {ex.reason && (
                    <span className="text-text3 text-xs ml-2">— {ex.reason}</span>
                  )}
                </div>
                <button
                  onClick={() => handleRemove(ex.id)}
                  className="text-text3 hover:text-nba-red transition-colors bg-transparent border-none cursor-pointer p-1"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
