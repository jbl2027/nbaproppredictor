import { useState } from "react";
import { useInjuries } from "@/hooks/useInjuries";
import { format } from "date-fns";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

interface Props {
  teams: string[];
}

export function AdminInjuriesTab({ teams }: Props) {
  const today = format(new Date(), "yyyy-MM-dd");
  const { injuries, isLoading, addInjury, removeInjury } = useInjuries(today);

  const [playerName, setPlayerName] = useState("");
  const [team, setTeam] = useState("");
  const [status, setStatus] = useState("OUT");
  const [notes, setNotes] = useState("");

  const handleAdd = async () => {
    if (!playerName.trim() || !team) return toast.error("Enter player name and team");
    try {
      await addInjury.mutateAsync({
        player_name: playerName.trim(),
        team,
        status,
        game_date: today,
        notes: notes.trim() || undefined,
      });
      toast.success(`Added ${playerName.trim()} as ${status}`);
      setPlayerName("");
      setNotes("");
    } catch (err: any) {
      toast.error("Failed: " + err.message);
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await removeInjury.mutateAsync(id);
      toast.success("Removed");
    } catch (err: any) {
      toast.error("Failed: " + err.message);
    }
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-7">
      <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-5">
        Injury Reports — {format(new Date(), "MMM d, yyyy")}
      </div>

      <p className="text-sm text-text2 mb-4">
        Mark players as <span className="text-nba-red font-semibold">OUT</span> to boost teammate minutes in simulations.
        Only players averaging 25+ min will trigger adjustments.
      </p>

      {/* Add form */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
        <input
          value={playerName}
          onChange={(e) => setPlayerName(e.target.value)}
          placeholder="Player name (e.g. Joel Embiid)"
          className="bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm"
        />
        <select
          value={team}
          onChange={(e) => setTeam(e.target.value)}
          className="bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm"
        >
          <option value="">Select team...</option>
          {teams.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm"
        >
          <option value="OUT">OUT</option>
          <option value="GTD">Game-Time Decision</option>
        </select>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes (optional)"
          className="bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm"
        />
      </div>

      <button
        onClick={handleAdd}
        disabled={addInjury.isPending}
        className="w-full py-3 border-none rounded-xl text-sm font-semibold cursor-pointer bg-gradient-to-br from-nba-red to-[hsl(0,70%,35%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(0,70%,40%,0.3)] disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none mb-6"
      >
        {addInjury.isPending ? "Adding..." : "Add Injury Report"}
      </button>

      {/* Active injuries */}
      {isLoading ? (
        <div className="flex justify-center py-10">
          <div className="w-6 h-6 border-[3px] border-border border-t-primary rounded-full animate-spin" />
        </div>
      ) : injuries.length === 0 ? (
        <p className="text-sm text-text3 text-center py-8">No injury reports for today.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left text-text3 font-medium pb-3 pr-4">Player</th>
                <th className="text-left text-text3 font-medium pb-3 pr-4">Team</th>
                <th className="text-left text-text3 font-medium pb-3 pr-4">Status</th>
                <th className="text-left text-text3 font-medium pb-3 pr-4">Notes</th>
                <th className="text-right text-text3 font-medium pb-3"></th>
              </tr>
            </thead>
            <tbody>
              {injuries.map((inj) => (
                <tr key={inj.id} className="border-b border-border/40 last:border-0">
                  <td className="py-3 pr-4 text-foreground font-medium">{inj.player_name}</td>
                  <td className="py-3 pr-4 text-text2">{inj.team}</td>
                  <td className="py-3 pr-4">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                      inj.status === "OUT" ? "bg-nba-red/15 text-nba-red" : "bg-nba-yellow/15 text-nba-yellow"
                    }`}>
                      {inj.status}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-text3 text-xs">{inj.notes || "—"}</td>
                  <td className="py-3 text-right">
                    <button
                      onClick={() => handleRemove(inj.id)}
                      className="text-text3 hover:text-nba-red transition-colors bg-transparent border-none cursor-pointer p-1"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
