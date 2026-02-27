import { useState } from "react";
import { useInjuries } from "@/hooks/useInjuries";
import { useSeasonExclusions } from "@/hooks/useSeasonExclusions";
import { format } from "date-fns";
import { toast } from "sonner";
import { Trash2, ChevronDown, ChevronUp, ClipboardPaste, Loader2, X, ShieldOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface ParsedPlayer {
  player_name: string;
  team: string;
  status: string;
  notes: string | null;
  selected: boolean;
}

interface Props {
  teams: string[];
}

// NBA short name -> full team name mapping
const TEAM_NAME_MAP: Record<string, string> = {
  "Hawks": "Atlanta Hawks", "Celtics": "Boston Celtics", "Nets": "Brooklyn Nets",
  "Hornets": "Charlotte Hornets", "Bulls": "Chicago Bulls", "Cavaliers": "Cleveland Cavaliers",
  "Mavericks": "Dallas Mavericks", "Nuggets": "Denver Nuggets", "Pistons": "Detroit Pistons",
  "Warriors": "Golden State Warriors", "Rockets": "Houston Rockets", "Pacers": "Indiana Pacers",
  "Clippers": "Los Angeles Clippers", "Lakers": "Los Angeles Lakers", "Grizzlies": "Memphis Grizzlies",
  "Heat": "Miami Heat", "Bucks": "Milwaukee Bucks", "Timberwolves": "Minnesota Timberwolves",
  "Pelicans": "New Orleans Pelicans", "Knicks": "New York Knicks", "Thunder": "Oklahoma City Thunder",
  "Magic": "Orlando Magic", "76ers": "Philadelphia 76ers", "Suns": "Phoenix Suns",
  "Trail Blazers": "Portland Trail Blazers", "Blazers": "Portland Trail Blazers",
  "Kings": "Sacramento Kings", "Spurs": "San Antonio Spurs", "Raptors": "Toronto Raptors",
  "Jazz": "Utah Jazz", "Wizards": "Washington Wizards",
};

// Build reverse lookup: lowercase short name and full name both map to full name
function buildTeamLookup(teamsFromProps: string[]): Map<string, string> {
  const lookup = new Map<string, string>();
  // Add all known short names
  for (const [short, full] of Object.entries(TEAM_NAME_MAP)) {
    lookup.set(short.toLowerCase(), full);
    lookup.set(full.toLowerCase(), full);
  }
  // Also add teams from props as-is
  for (const t of teamsFromProps) {
    lookup.set(t.toLowerCase(), t);
  }
  return lookup;
}

function parseStructuredReport(text: string, teamsFromProps: string[]): ParsedPlayer[] | null {
  const lookup = buildTeamLookup(teamsFromProps);
  const lines = text.split(/\r?\n/);
  const players: ParsedPlayer[] = [];
  let currentTeam: string | null = null;
  let foundAnyTeam = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    // Skip game headers like "ATL @ PHI" or "ATL vs PHI"
    if (/ @ /i.test(line) || / vs\.? /i.test(line)) continue;

    const teamMatch = lookup.get(line.toLowerCase());
    if (teamMatch) {
      currentTeam = teamMatch;
      foundAnyTeam = true;
      continue;
    }

    // If we have a current team, this line is a player name
    if (currentTeam) {
      players.push({
        player_name: line,
        team: currentTeam,
        status: "OUT",
        notes: null,
        selected: true,
      });
    }
  }

  // Only return results if we found at least one team header
  return foundAnyTeam && players.length > 0 ? players : null;
}

export function AdminInjuriesTab({ teams }: Props) {
  const today = format(new Date(), "yyyy-MM-dd");
  const { injuries, isLoading, addInjury, removeInjury, addBulkInjuries, removeAllInjuries } = useInjuries(today);
  const { exclusions: seasonExclusions, isLoading: seasonLoading, addExclusion: addSeasonExclusion, removeExclusion: removeSeasonExclusion } = useSeasonExclusions();
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  // Manual form state
  const [playerName, setPlayerName] = useState("");
  const [team, setTeam] = useState("");
  const [status, setStatus] = useState("OUT");
  const [notes, setNotes] = useState("");

  // Season exclusion form state
  const [sePlayerName, setSePlayerName] = useState("");
  const [seTeam, setSeTeam] = useState("");
  const [seReason, setSeReason] = useState("");

  // Paste & parse state
  const [pasteOpen, setPasteOpen] = useState(true);
  const [reportText, setReportText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parsedPlayers, setParsedPlayers] = useState<ParsedPlayer[]>([]);
  const [importing, setImporting] = useState(false);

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

  const handleParse = async () => {
    if (reportText.trim().length < 20) return toast.error("Paste a longer injury report text");
    setParsing(true);
    setParsedPlayers([]);

    // Try client-side structured parsing first
    const structured = parseStructuredReport(reportText, teams);
    if (structured) {
      setParsedPlayers(structured);
      toast.success(`Parsed ${structured.length} OUT/DOUBTFUL player(s) instantly`);
      setParsing(false);
      return;
    }

    // Fallback to AI parsing for unstructured text
    try {
      const { data, error } = await supabase.functions.invoke("parse-injury-report", {
        body: { reportText: reportText.trim() },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const players: ParsedPlayer[] = (data.players || []).map((p: any) => ({
        ...p,
        selected: true,
      }));
      if (players.length === 0) {
        toast.info("No OUT/DOUBTFUL players found in the report");
      } else {
        toast.success(`Found ${players.length} OUT/DOUBTFUL player(s)`);
      }
      setParsedPlayers(players);
    } catch (err: any) {
      toast.error("Parse failed: " + (err.message || "Unknown error"));
    } finally {
      setParsing(false);
    }
  };

  const togglePlayer = (idx: number) => {
    setParsedPlayers((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, selected: !p.selected } : p))
    );
  };

  const removeFromParsed = (idx: number) => {
    setParsedPlayers((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleImportSelected = async () => {
    const selected = parsedPlayers.filter((p) => p.selected);
    if (selected.length === 0) return toast.error("No players selected");
    setImporting(true);
    try {
      const count = await addBulkInjuries.mutateAsync(
        selected.map((p) => ({
          player_name: p.player_name,
          team: p.team,
          status: p.status || "OUT",
          game_date: today,
          notes: p.notes || undefined,
        }))
      );
      if (count === 0) {
        toast.info("All selected players already exist for today");
      } else {
        toast.success(`Imported ${count} injury report(s)`);
      }
      setParsedPlayers([]);
      setReportText("");
    } catch (err: any) {
      toast.error("Import failed: " + err.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Paste Injury Report Section */}
      <div className="bg-card border border-border rounded-2xl p-7">
        <button
          onClick={() => setPasteOpen(!pasteOpen)}
          className="flex items-center justify-between w-full bg-transparent border-none cursor-pointer p-0"
        >
          <div className="flex items-center gap-2">
            <ClipboardPaste size={16} className="text-primary" />
            <span className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3">
              Paste Injury Report
            </span>
          </div>
          {pasteOpen ? <ChevronUp size={16} className="text-text3" /> : <ChevronDown size={16} className="text-text3" />}
        </button>

        {pasteOpen && (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-text2">
              Copy all text from the NBA injury report PDF and paste it below. The AI will extract <span className="text-nba-red font-semibold">OUT</span> and <span className="text-amber-500 font-semibold">DOUBTFUL</span> players.
            </p>

            <textarea
              value={reportText}
              onChange={(e) => setReportText(e.target.value)}
              placeholder="Paste the full NBA injury report text here..."
              rows={8}
              className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm resize-y font-mono"
            />

            <button
              onClick={handleParse}
              disabled={parsing || reportText.trim().length < 20}
              className="w-full py-3 border-none rounded-xl text-sm font-semibold cursor-pointer bg-gradient-to-br from-primary to-primary/80 text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)] disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center gap-2"
            >
              {parsing ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Parsing Report...
                </>
              ) : (
                "Parse Report"
              )}
            </button>

            {/* Parsed results preview */}
            {parsedPlayers.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-foreground">
                    {parsedPlayers.filter((p) => p.selected).length} of {parsedPlayers.length} selected
                  </span>
                  <button
                    onClick={() =>
                      setParsedPlayers((prev) => {
                        const allSelected = prev.every((p) => p.selected);
                        return prev.map((p) => ({ ...p, selected: !allSelected }));
                      })
                    }
                    className="text-xs text-primary bg-transparent border-none cursor-pointer hover:underline"
                  >
                    {parsedPlayers.every((p) => p.selected) ? "Deselect All" : "Select All"}
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left text-text3 font-medium pb-3 pr-2 w-8"></th>
                        <th className="text-left text-text3 font-medium pb-3 pr-4">Player</th>
                        <th className="text-left text-text3 font-medium pb-3 pr-4">Team</th>
                        <th className="text-left text-text3 font-medium pb-3 pr-4">Reason</th>
                        <th className="text-right text-text3 font-medium pb-3 w-8"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedPlayers.map((p, idx) => (
                        <tr key={idx} className="border-b border-border/40 last:border-0">
                          <td className="py-3 pr-2">
                            <input
                              type="checkbox"
                              checked={p.selected}
                              onChange={() => togglePlayer(idx)}
                              className="accent-primary cursor-pointer"
                            />
                          </td>
                          <td className="py-3 pr-4 text-foreground font-medium">{p.player_name}</td>
                          <td className="py-3 pr-4 text-text2">{p.team}</td>
                          <td className="py-3 pr-4 text-text3 text-xs">{p.notes || "—"}</td>
                          <td className="py-3 text-right">
                            <button
                              onClick={() => removeFromParsed(idx)}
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

                <button
                  onClick={handleImportSelected}
                  disabled={importing || parsedPlayers.filter((p) => p.selected).length === 0}
                  className="w-full py-3 border-none rounded-xl text-sm font-semibold cursor-pointer bg-gradient-to-br from-nba-red to-[hsl(0,70%,35%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(0,70%,40%,0.3)] disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center gap-2"
                >
                  {importing ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Importing...
                    </>
                  ) : (
                    `Import ${parsedPlayers.filter((p) => p.selected).length} Selected`
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Manual Add Section */}
      <div className="bg-card border border-border rounded-2xl p-7">
        <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-5">
          Manual Entry — {format(new Date(), "MMM d, yyyy")}
        </div>

        <p className="text-sm text-text2 mb-4">
          Mark players as <span className="text-nba-red font-semibold">OUT</span> or <span className="text-amber-500 font-semibold">DOUBTFUL</span> to boost teammate minutes in simulations.
          Only players averaging 25+ min will trigger adjustments.
        </p>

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
            <option value="DOUBTFUL">DOUBTFUL</option>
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
          <>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs text-text3 font-semibold">
                {injuries.length} report{injuries.length !== 1 ? "s" : ""} today
              </span>
              {!confirmDeleteAll ? (
                <button
                  onClick={() => setConfirmDeleteAll(true)}
                  className="text-xs text-text3 hover:text-nba-red transition-colors bg-transparent border-none cursor-pointer"
                >
                  Delete All
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-nba-red font-medium">Are you sure?</span>
                  <button
                    onClick={async () => {
                      try {
                        await removeAllInjuries.mutateAsync();
                        toast.success("All injury reports cleared");
                        setConfirmDeleteAll(false);
                      } catch (err: any) {
                        toast.error("Failed: " + err.message);
                      }
                    }}
                    disabled={removeAllInjuries.isPending}
                    className="text-xs text-nba-red font-semibold bg-transparent border-none cursor-pointer hover:underline"
                  >
                    {removeAllInjuries.isPending ? "Deleting..." : "Yes, delete all"}
                  </button>
                  <button
                    onClick={() => setConfirmDeleteAll(false)}
                    className="text-xs text-text3 bg-transparent border-none cursor-pointer hover:underline"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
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
          </>
        )}
      </div>

      {/* Season-Out Exclusion List */}
      <div className="bg-card border border-border rounded-2xl p-7">
        <div className="flex items-center gap-2 mb-5">
          <ShieldOff size={16} className="text-primary" />
          <span className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3">
            Season-Out List
          </span>
        </div>

        <p className="text-sm text-text2 mb-4">
          Players out for the season whose absences are already baked into team rotations. These players are <span className="text-foreground font-medium">excluded from injury minute redistribution</span>.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-5">
          <input
            value={sePlayerName}
            onChange={(e) => setSePlayerName(e.target.value)}
            placeholder="Player name"
            className="bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm"
          />
          <select
            value={seTeam}
            onChange={(e) => setSeTeam(e.target.value)}
            className="bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm"
          >
            <option value="">Select team...</option>
            {teams.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <input
            value={seReason}
            onChange={(e) => setSeReason(e.target.value)}
            placeholder="Reason (optional)"
            className="bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm"
          />
          <button
            onClick={async () => {
              if (!sePlayerName.trim() || !seTeam) return toast.error("Enter player name and team");
              try {
                await addSeasonExclusion.mutateAsync({
                  player_name: sePlayerName.trim(),
                  team: seTeam,
                  reason: seReason.trim() || undefined,
                });
                toast.success(`Added ${sePlayerName.trim()} to season-out list`);
                setSePlayerName("");
                setSeReason("");
              } catch (err: any) {
                toast.error("Failed: " + err.message);
              }
            }}
            disabled={addSeasonExclusion.isPending}
            className="py-3 border-none rounded-xl text-sm font-semibold cursor-pointer bg-gradient-to-br from-primary to-primary/80 text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none"
          >
            {addSeasonExclusion.isPending ? "Adding..." : "Add"}
          </button>
        </div>

        {seasonLoading ? (
          <div className="flex justify-center py-6">
            <div className="w-6 h-6 border-[3px] border-border border-t-primary rounded-full animate-spin" />
          </div>
        ) : seasonExclusions.length === 0 ? (
          <p className="text-sm text-text3 text-center py-6">No season-out players listed.</p>
        ) : (
          <div className="space-y-2">
            {seasonExclusions.map((ex) => (
              <div
                key={ex.id}
                className="flex items-center justify-between bg-surface2 rounded-xl px-4 py-3"
              >
                <div>
                  <span className="text-foreground font-medium text-sm">{ex.player_name}</span>
                  <span className="text-text3 text-xs ml-2">({ex.team})</span>
                  {ex.reason && (
                    <span className="text-text3 text-xs ml-2">— {ex.reason}</span>
                  )}
                </div>
                <button
                  onClick={async () => {
                    try {
                      await removeSeasonExclusion.mutateAsync(ex.id);
                      toast.success("Removed from season-out list");
                    } catch (err: any) {
                      toast.error("Failed: " + err.message);
                    }
                  }}
                  className="text-text3 hover:text-nba-red transition-colors bg-transparent border-none cursor-pointer p-1"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
