import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useMLBBestBetRows } from "@/hooks/useMLBBestBetRows";
import { useMLBGameLogs } from "@/hooks/useMLBData";
import { useMLBBatterGameLogs } from "@/hooks/useMLBBatterGameLogs";
import { normalizeTeam } from "@/lib/mlb/constants";

type PickRow = {
  id: string;
  pick_date: string;
  player_name: string;
  player_type: string;
  team: string | null;
  opponent: string | null;
  game_label: string | null;
  stat_type: string;
  line: number;
  direction: string;
  projected: number | null;
  edge: number | null;
  win_prob: number | null;
  confidence: string | null;
  over_odds: number | null;
  under_odds: number | null;
  result: string | null;
  actual_value: number | null;
  graded_at: string | null;
  created_at: string;
};

const STAT_LABELS: Record<string, string> = {
  strikeouts: "Pitcher K's",
  hits_allowed: "Hits Allowed",
  batter_hits: "Hits",
  batter_total_bases: "Total Bases",
  batter_strikeouts: "Batter K's",
};

function todayET(): string {
  // ET-aware date (yyyy-MM-dd)
  const d = new Date();
  const opts: Intl.DateTimeFormatOptions = { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" };
  const parts = new Intl.DateTimeFormat("en-CA", opts).format(d); // yyyy-mm-dd
  return parts;
}

export function AdminMLBPerformanceTab() {
  const { user, isAdmin } = useAuth();
  const [pickDate, setPickDate] = useState(todayET());
  const [picks, setPicks] = useState<PickRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [grading, setGrading] = useState(false);

  const { rows: bestBets, isLoading: bestBetsLoading } = useMLBBestBetRows(isAdmin);
  const { data: pitcherLogs } = useMLBGameLogs();
  const { data: batterLogs } = useMLBBatterGameLogs();

  const fetchPicks = async () => {
    if (!isAdmin) return;
    setLoading(true);
    const { data, error } = await (supabase as any)
      .from("mlb_pick_log")
      .select("*")
      .eq("pick_date", pickDate)
      .order("created_at", { ascending: false });
    if (error) toast.error("Load failed: " + error.message);
    setPicks((data as PickRow[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    if (isAdmin) fetchPicks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, pickDate]);

  const handleAddAll = async () => {
    if (!isAdmin || !user) return;
    if (!bestBets.length) return toast.error("No props to add yet — let the Best Bets board load first.");
    setAdding(true);
    try {
      const inserts = bestBets.map(r => {
        // Best Bets UI displays Math.max(overProb, underProb) and the bet should
        // always be on the higher-prob side. r.direction can disagree with that
        // for skewed distributions (set from mean edge), so re-derive both here
        // so what gets stored matches exactly what the user sees on Best Bets.
        const storedDirection: "OVER" | "UNDER" = r.overProb >= r.underProb ? "OVER" : "UNDER";
        const storedWinProb = storedDirection === "OVER" ? r.overProb : r.underProb;
        return {
          pick_date: pickDate,
          player_name: r.pitcherName,
          player_type: r.propCategory || "pitcher",
          team: r.pitcherTeam,
          opponent: r.oppTeam,
          game_label: r.game,
          stat_type: r.stat,
          line: r.line,
          direction: storedDirection,
          projected: r.projected,
          edge: r.edge,
          win_prob: storedWinProb,
          confidence: r.confidence,
          over_odds: r.overOdds,
          under_odds: r.underOdds,
          created_by: user.id,
        };
      });
      const { error } = await (supabase as any).from("mlb_pick_log").insert(inserts);
      if (error) throw error;
      toast.success(`Added ${inserts.length} picks for ${pickDate}`);
      fetchPicks();
    } catch (err: any) {
      toast.error("Add failed: " + err.message);
    }
    setAdding(false);
  };

  const handleClearAll = async () => {
    if (!isAdmin) return;
    if (!confirm(`Delete ALL ${picks.length} picks for ${pickDate}?`)) return;
    const { error } = await (supabase as any).from("mlb_pick_log").delete().eq("pick_date", pickDate);
    if (error) return toast.error("Clear failed: " + error.message);
    toast.success("Cleared.");
    fetchPicks();
  };

  const handleDeleteOne = async (id: string) => {
    const { error } = await (supabase as any).from("mlb_pick_log").delete().eq("id", id);
    if (error) return toast.error("Delete failed: " + error.message);
    fetchPicks();
  };

  // ── Grading helpers ──
  // Normalizes a date string to "yyyy-MM-dd". Handles "M/D/YYYY", "MM/DD/YYYY",
  // ISO, and "yyyy-MM-dd" inputs.
  function normalizeDate(s: string | undefined | null): string {
    if (!s) return "";
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) {
      const [, mo, d, y] = m;
      return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
    return s;
  }

  function getActualForPick(p: PickRow): number | null {
    const playerLower = p.player_name.toLowerCase();
    const lastName = p.player_name.split(" ").pop()?.toLowerCase() || "";
    const oppAbbr = p.opponent ? normalizeTeam(p.opponent) : "";

    if (p.player_type === "pitcher") {
      if (!pitcherLogs) return null;
      const log = pitcherLogs.find(g => {
        const n = (g.name || "").toLowerCase();
        const dateMatch = normalizeDate(g.date) === p.pick_date;
        const oppMatch = !oppAbbr || normalizeTeam(g.opponent || "") === oppAbbr;
        return dateMatch && oppMatch && (n === playerLower || n.split(" ").pop() === lastName);
      });
      if (!log) return null;
      if (p.stat_type === "strikeouts") return log.so ?? null;
      if (p.stat_type === "hits_allowed") return log.hits ?? null;
      return null;
    } else {
      if (!batterLogs) return null;
      const log = batterLogs.find(g => {
        const n = (g.name || "").toLowerCase();
        const dateMatch = normalizeDate(g.date) === p.pick_date;
        const oppMatch = !oppAbbr || normalizeTeam(g.opponent || "") === oppAbbr;
        return dateMatch && oppMatch && (n === playerLower || n.split(" ").pop() === lastName);
      });
      if (!log) return null;
      if (p.stat_type === "batter_hits") return log.hits ?? null;
      if (p.stat_type === "batter_total_bases") return log.tb ?? null;
      if (p.stat_type === "batter_strikeouts") return log.so ?? null;
      return null;
    }
  }

  const handleGradeAll = async () => {
    if (!isAdmin) return;
    setGrading(true);
    try {
      const updates: { id: string; actual_value: number; result: string }[] = [];
      let unresolved = 0;
      for (const p of picks) {
        const actual = getActualForPick(p);
        if (actual == null) { unresolved++; continue; }
        let result: string;
        if (actual > p.line) result = p.direction === "OVER" ? "WIN" : "LOSS";
        else if (actual < p.line) result = p.direction === "UNDER" ? "WIN" : "LOSS";
        else result = "PUSH";
        updates.push({ id: p.id, actual_value: actual, result });
      }
      for (const u of updates) {
        await (supabase as any).from("mlb_pick_log").update({
          actual_value: u.actual_value,
          result: u.result,
          graded_at: new Date().toISOString(),
        }).eq("id", u.id);
      }
      toast.success(`Graded ${updates.length}. ${unresolved} unresolved (no game log yet).`);
      fetchPicks();
    } catch (err: any) {
      toast.error("Grade failed: " + err.message);
    }
    setGrading(false);
  };

  const stats = useMemo(() => {
    const graded = picks.filter(p => p.result);
    const wins = graded.filter(p => p.result === "WIN").length;
    const losses = graded.filter(p => p.result === "LOSS").length;
    const pushes = graded.filter(p => p.result === "PUSH").length;
    const wp = wins + losses > 0 ? (wins / (wins + losses)) * 100 : 0;
    // simple flat $100 unit profit using American odds for pickside
    let profit = 0;
    for (const p of graded) {
      if (p.result === "PUSH") continue;
      const odds = p.direction === "OVER" ? p.over_odds : p.under_odds;
      if (odds == null) continue;
      const win = p.result === "WIN";
      const payout = win ? (odds > 0 ? odds : 10000 / Math.abs(odds)) : -100;
      profit += payout;
    }
    const roi = graded.length > 0 ? profit / (graded.length * 100) * 100 : 0;

    // Buckets by win probability
    const bucketDefs: { label: string; min: number; max: number }[] = [
      { label: "50-60%", min: 0.5, max: 0.6 },
      { label: "60-70%", min: 0.6, max: 0.7 },
      { label: "70-80%", min: 0.7, max: 0.8 },
      { label: "80-90%", min: 0.8, max: 0.9 },
      { label: "90%+",   min: 0.9, max: 1.01 },
    ];
    const buckets = bucketDefs.map(b => {
      const inB = picks.filter(p => p.win_prob != null && p.win_prob >= b.min && p.win_prob < b.max);
      const w = inB.filter(p => p.result === "WIN").length;
      const l = inB.filter(p => p.result === "LOSS").length;
      const pu = inB.filter(p => p.result === "PUSH").length;
      const wp = w + l > 0 ? (w / (w + l)) * 100 : 0;
      return { label: b.label, total: inB.length, graded: w + l + pu, w, l, p: pu, wp };
    });

    // By stat
    const statKeys = Array.from(new Set(picks.map(p => p.stat_type)));
    const byStat = statKeys.map(s => {
      const inS = picks.filter(p => p.stat_type === s);
      const w = inS.filter(p => p.result === "WIN").length;
      const l = inS.filter(p => p.result === "LOSS").length;
      const pu = inS.filter(p => p.result === "PUSH").length;
      const wp = w + l > 0 ? (w / (w + l)) * 100 : 0;
      return { stat: s, label: STAT_LABELS[s] || s, total: inS.length, graded: w + l + pu, w, l, p: pu, wp };
    }).sort((a, b) => b.total - a.total);

    return { total: picks.length, graded: graded.length, wins, losses, pushes, wp, profit, roi, buckets, byStat };
  }, [picks]);

  const handleExportHTML = () => {
    const html = buildReportHTML(pickDate, picks, stats);
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mlb_results_${pickDate}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isAdmin) return null;

  return (
    <div className="bg-card border border-border rounded-2xl p-7">
      <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-5">
        MLB Performance Tracking
      </div>

      <div className="flex flex-wrap gap-3 items-end mb-5">
        <div>
          <label className="block text-xs text-text3 mb-1.5 font-medium">Pick Date</label>
          <input
            type="date"
            value={pickDate}
            onChange={(e) => setPickDate(e.target.value)}
            className="bg-surface2 border border-border rounded-[10px] px-3.5 py-2.5 text-foreground outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm"
          />
        </div>
        <button
          onClick={handleAddAll}
          disabled={adding || bestBetsLoading}
          className="px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold border-none cursor-pointer hover:opacity-90 disabled:opacity-40"
        >
          {adding ? "Adding..." : bestBetsLoading ? "Loading board..." : `+ Add All Best Bets (${bestBets.length})`}
        </button>
        <button
          onClick={handleGradeAll}
          disabled={grading || picks.length === 0}
          className="px-4 py-2.5 rounded-lg bg-surface2 text-foreground text-sm font-semibold border border-border cursor-pointer hover:bg-surface disabled:opacity-40"
        >
          {grading ? "Grading..." : "Grade All"}
        </button>
        <button
          onClick={handleExportHTML}
          disabled={picks.length === 0}
          className="px-4 py-2.5 rounded-lg bg-surface2 text-foreground text-sm font-semibold border border-border cursor-pointer hover:bg-surface disabled:opacity-40"
        >
          ↓ Export HTML
        </button>
        <button
          onClick={handleClearAll}
          disabled={picks.length === 0}
          className="px-4 py-2.5 rounded-lg text-nba-red text-sm font-semibold border border-nba-red/40 cursor-pointer hover:bg-nba-red/10 disabled:opacity-40 bg-transparent"
        >
          Clear All
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
        <Stat label="Picks" value={stats.total} />
        <Stat label="Graded" value={stats.graded} />
        <Stat label="W-L-P" value={`${stats.wins}-${stats.losses}-${stats.pushes}`} />
        <Stat label="Win %" value={`${stats.wp.toFixed(1)}%`} />
        <Stat label="ROI" value={`${stats.roi >= 0 ? "+" : ""}${stats.roi.toFixed(1)}%`} accent={stats.roi >= 0 ? "green" : "red"} />
      </div>

      {loading ? (
        <div className="flex justify-center py-6">
          <div className="w-5 h-5 border-[3px] border-border border-t-primary rounded-full animate-spin" />
        </div>
      ) : picks.length === 0 ? (
        <p className="text-sm text-text3 text-center py-6">No picks logged for {pickDate}.</p>
      ) : (
        <>
          {/* Breakdown by probability bucket */}
          {picks.length > 0 && (
            <div className="mb-5">
              <div className="text-[0.7rem] font-bold uppercase tracking-[0.1em] text-text3 mb-2">Win Rate by Probability</div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {stats.buckets.map(b => (
                  <div key={b.label} className="bg-surface2 rounded-lg px-3 py-2 border border-border">
                    <div className="text-[0.65rem] uppercase tracking-wider text-text3 font-medium">{b.label}</div>
                    <div className="text-sm font-bold text-foreground">{b.graded > 0 ? `${b.wp.toFixed(1)}%` : "—"}</div>
                    <div className="text-[0.65rem] text-text3">{b.w}-{b.l}-{b.p} / {b.total}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Breakdown by stat */}
          {stats.byStat.length > 0 && (
            <div className="mb-5">
              <div className="text-[0.7rem] font-bold uppercase tracking-[0.1em] text-text3 mb-2">Win Rate by Stat</div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {stats.byStat.map(s => (
                  <div key={s.stat} className="bg-surface2 rounded-lg px-3 py-2 border border-border">
                    <div className="text-[0.65rem] uppercase tracking-wider text-text3 font-medium">{s.label}</div>
                    <div className="text-sm font-bold text-foreground">{s.graded > 0 ? `${s.wp.toFixed(1)}%` : "—"}</div>
                    <div className="text-[0.65rem] text-text3">{s.w}-{s.l}-{s.p} / {s.total}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-text3">
                  <th className="text-left py-2 pr-3 font-medium">Player</th>
                  <th className="text-left py-2 pr-3 font-medium">Stat</th>
                  <th className="text-left py-2 pr-3 font-medium">Pick</th>
                  <th className="text-right py-2 pr-3 font-medium">Line</th>
                  <th className="text-right py-2 pr-3 font-medium">Proj</th>
                  <th className="text-right py-2 pr-3 font-medium">Prob</th>
                  <th className="text-right py-2 pr-3 font-medium">Actual</th>
                  <th className="text-center py-2 pr-3 font-medium">Result</th>
                  <th className="py-2 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {picks.map(p => (
                  <tr key={p.id} className="border-b border-border/40 last:border-0">
                    <td className="py-2 pr-3 text-foreground font-medium">{p.player_name}</td>
                    <td className="py-2 pr-3 text-text2">{STAT_LABELS[p.stat_type] || p.stat_type}</td>
                    <td className={`py-2 pr-3 font-semibold ${p.direction === "OVER" ? "text-nba-green" : "text-nba-red"}`}>{p.direction}</td>
                    <td className="py-2 pr-3 text-right text-text2">{p.line}</td>
                    <td className="py-2 pr-3 text-right text-text2">{p.projected?.toFixed(1) ?? "—"}</td>
                    <td className="py-2 pr-3 text-right text-text2">{p.win_prob != null ? `${(p.win_prob * 100).toFixed(1)}%` : "—"}</td>
                    <td className="py-2 pr-3 text-right text-foreground">{p.actual_value ?? "—"}</td>
                    <td className="py-2 pr-3 text-center">
                      {p.result === "WIN" && <span className="text-nba-green font-bold">W</span>}
                      {p.result === "LOSS" && <span className="text-nba-red font-bold">L</span>}
                      {p.result === "PUSH" && <span className="text-text3 font-bold">P</span>}
                      {!p.result && <span className="text-text3">—</span>}
                    </td>
                    <td className="py-2 text-right">
                      <button onClick={() => handleDeleteOne(p.id)} className="text-text3 hover:text-nba-red bg-transparent border-none cursor-pointer text-xs">×</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string | number; accent?: "green" | "red" }) {
  const color = accent === "green" ? "text-nba-green" : accent === "red" ? "text-nba-red" : "text-foreground";
  return (
    <div className="bg-surface2 rounded-lg px-3 py-2.5 border border-border">
      <div className="text-[0.65rem] uppercase tracking-wider text-text3 font-medium">{label}</div>
      <div className={`text-base font-bold ${color}`}>{value}</div>
    </div>
  );
}

function buildReportHTML(date: string, picks: PickRow[], stats: any): string {
  const rows = picks.map(p => `
    <tr>
      <td>${escapeHtml(p.player_name)}</td>
      <td>${STAT_LABELS[p.stat_type] || p.stat_type}</td>
      <td class="${p.direction === "OVER" ? "over" : "under"}">${p.direction}</td>
      <td>${p.line}</td>
      <td>${p.projected?.toFixed(2) ?? "—"}</td>
      <td>${p.win_prob != null ? (p.win_prob * 100).toFixed(1) + "%" : "—"}</td>
      <td>${p.actual_value ?? "—"}</td>
      <td class="${p.result === "WIN" ? "win" : p.result === "LOSS" ? "loss" : "push"}">${p.result || "—"}</td>
    </tr>
  `).join("");
  const bucketRows = (stats.buckets || []).map(b => `
    <div class="stat"><div class="l">${b.label}</div>
    <div class="v">${b.total > 0 ? b.wp.toFixed(1) + "%" : "—"}</div>
    <div class="sm">${b.w}-${b.l}-${b.p} (${b.total})</div></div>
  `).join("");
  const statRows = (stats.byStat || []).map(s => `
    <div class="stat"><div class="l">${s.label}</div>
    <div class="v">${s.wp.toFixed(1)}%</div>
    <div class="sm">${s.w}-${s.l}-${s.p} (${s.total})</div></div>
  `).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>MLB Results — ${date}</title>
  <style>
    body{font-family:-apple-system,system-ui,sans-serif;background:#0b1220;color:#e8eaed;margin:0;padding:24px;}
    h1{margin:0 0 4px 0;font-size:24px;}
    h2{margin:24px 0 8px 0;font-size:13px;text-transform:uppercase;letter-spacing:.1em;color:#9aa3b2;}
    .sub{color:#9aa3b2;margin-bottom:20px;font-size:13px;}
    .stats{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin-bottom:12px;}
    .stat{background:#151c2c;border:1px solid #232d44;border-radius:10px;padding:12px;}
    .stat .l{font-size:11px;text-transform:uppercase;color:#9aa3b2;letter-spacing:.08em;}
    .stat .v{font-size:18px;font-weight:700;margin-top:4px;}
    .stat .sm{font-size:11px;color:#9aa3b2;margin-top:2px;}
    table{width:100%;border-collapse:collapse;font-size:13px;margin-top:8px;}
    th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #232d44;}
    th{color:#9aa3b2;font-weight:500;font-size:11px;text-transform:uppercase;letter-spacing:.06em;}
    .over{color:#22c55e;font-weight:600;}.under{color:#ef4444;font-weight:600;}
    .win{color:#22c55e;font-weight:700;}.loss{color:#ef4444;font-weight:700;}.push{color:#9aa3b2;font-weight:600;}
    .pos{color:#22c55e;}.neg{color:#ef4444;}
  </style></head><body>
  <h1>MLB Pick Performance — ${date}</h1>
  <div class="sub">${stats.total} picks · ${stats.graded} graded</div>
  <div class="stats">
    <div class="stat"><div class="l">Record</div><div class="v">${stats.wins}-${stats.losses}-${stats.pushes}</div></div>
    <div class="stat"><div class="l">Win %</div><div class="v">${stats.wp.toFixed(1)}%</div></div>
    <div class="stat"><div class="l">Profit (per $100)</div><div class="v ${stats.profit >= 0 ? "pos" : "neg"}">${stats.profit >= 0 ? "+" : ""}$${stats.profit.toFixed(2)}</div></div>
    <div class="stat"><div class="l">ROI</div><div class="v ${stats.roi >= 0 ? "pos" : "neg"}">${stats.roi >= 0 ? "+" : ""}${stats.roi.toFixed(2)}%</div></div>
    <div class="stat"><div class="l">Total Picks</div><div class="v">${stats.total}</div></div>
  </div>
  ${bucketRows ? `<h2>Win Rate by Probability</h2><div class="stats">${bucketRows}</div>` : ""}
  ${statRows ? `<h2>Win Rate by Stat</h2><div class="stats">${statRows}</div>` : ""}
  <h2>Picks</h2>
  <table><thead><tr><th>Player</th><th>Stat</th><th>Pick</th><th>Line</th><th>Proj</th><th>Prob</th><th>Actual</th><th>Result</th></tr></thead>
  <tbody>${rows}</tbody></table>
  </body></html>`;
}

function emptyStats() {
  return { total: 0, graded: 0, wins: 0, losses: 0, pushes: 0, wp: 0, profit: 0, roi: 0 };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
