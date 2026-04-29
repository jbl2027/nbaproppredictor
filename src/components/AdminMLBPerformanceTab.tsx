import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type Pick = {
  id: string;
  pick_date: string;
  player_name: string;
  player_team: string | null;
  opp_team: string | null;
  game: string | null;
  prop_category: string;
  stat_type: string;
  line: number;
  projected: number;
  edge: number;
  over_prob: number;
  under_prob: number;
  confidence: string;
  direction: string;
  over_odds: number | null;
  under_odds: number | null;
  actual_result: number | null;
  pick_won: boolean | null;
  graded_at: string | null;
};

const STAT_LABEL: Record<string, string> = {
  strikeouts: "Pitcher Ks",
  hits_allowed: "Hits Allowed",
  batter_hits: "Batter Hits",
  batter_total_bases: "Total Bases",
  batter_strikeouts: "Batter Ks",
};

function americanProfit(odds: number, stake = 100): number {
  if (odds > 0) return stake * (odds / 100);
  return stake * (100 / Math.abs(odds));
}

function fmtPct(n: number): string {
  if (!isFinite(n)) return "—";
  return `${(n * 100).toFixed(1)}%`;
}

function fmtSigned(n: number, digits = 2): string {
  if (!isFinite(n)) return "—";
  return `${n >= 0 ? "+" : ""}${n.toFixed(digits)}`;
}

export function AdminMLBPerformanceTab() {
  const [picks, setPicks] = useState<Pick[]>([]);
  const [loading, setLoading] = useState(true);
  const [grading, setGrading] = useState(false);
  const [logging, setLogging] = useState(false);

  const fetchPicks = async () => {
    setLoading(true);
    const { data, error } = await (supabase as any)
      .from("mlb_pick_log")
      .select("*")
      .order("pick_date", { ascending: false })
      .limit(5000);
    if (error) toast.error("Load failed: " + error.message);
    setPicks((data as Pick[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchPicks();
  }, []);

  const handleGradeNow = async () => {
    setGrading(true);
    try {
      const { data, error } = await supabase.functions.invoke("grade-mlb-picks");
      if (error) throw error;
      toast.success(`Graded ${data?.graded ?? 0} picks (${data?.matched ?? 0} matched)`);
      await fetchPicks();
    } catch (e: any) {
      toast.error("Grading failed: " + e.message);
    }
    setGrading(false);
  };

  // Re-log today's picks from the Best Bets cache (sessionStorage). Wipes ungraded rows for today first.
  const handleLogTodaysPicks = async () => {
    setLogging(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const cacheRaw = sessionStorage.getItem("mlb_pick_rows_cache");
      const cache = cacheRaw ? JSON.parse(cacheRaw) : null;
      if (!cache || cache.date !== today || !Array.isArray(cache.rows) || !cache.rows.length) {
        toast.error("No cached picks. Open the MLB Best Bets page first to populate today's picks.");
        setLogging(false);
        return;
      }
      const { error: delErr } = await (supabase as any)
        .from("mlb_pick_log")
        .delete()
        .eq("pick_date", today)
        .is("graded_at", null);
      if (delErr) throw delErr;

      const { error: insErr } = await (supabase as any)
        .from("mlb_pick_log")
        .insert(cache.rows);
      if (insErr) throw insErr;
      toast.success(`Logged ${cache.rows.length} picks for ${today}`);
      await fetchPicks();
    } catch (e: any) {
      toast.error("Log failed: " + e.message);
    }
    setLogging(false);
  };

  const graded = useMemo(() => picks.filter(p => p.graded_at), [picks]);
  const decided = useMemo(() => graded.filter(p => p.pick_won !== null), [graded]);
  const wins = decided.filter(p => p.pick_won === true).length;
  const losses = decided.filter(p => p.pick_won === false).length;
  const pushes = graded.length - decided.length;
  const winRate = decided.length ? wins / decided.length : 0;

  const highDecided = decided.filter(p => p.confidence === "high");
  const highWinRate = highDecided.length
    ? highDecided.filter(p => p.pick_won).length / highDecided.length
    : 0;

  // ROI: $100 flat per decided pick using the chosen direction's odds (default -110)
  const { roi, wagered, profit } = useMemo(() => {
    let w = 0;
    let p = 0;
    for (const pick of decided) {
      const odds = pick.direction === "OVER" ? pick.over_odds : pick.under_odds;
      const oddsVal = odds ?? -110;
      w += 100;
      if (pick.pick_won) p += americanProfit(oddsVal, 100);
      else p -= 100;
    }
    return { wagered: w, profit: p, roi: w ? p / w : 0 };
  }, [decided]);

  // Breakdown by stat + confidence
  const breakdown = useMemo(() => {
    const map = new Map<string, Pick[]>();
    for (const p of graded) {
      const key = `${p.stat_type}|${p.confidence}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(p);
    }
    return Array.from(map.entries())
      .map(([key, group]) => {
        const [stat, conf] = key.split("|");
        const dec = group.filter(g => g.pick_won !== null);
        const w = dec.filter(g => g.pick_won === true).length;
        const l = dec.filter(g => g.pick_won === false).length;
        const ps = group.length - dec.length;
        const wr = dec.length ? w / dec.length : 0;
        const avgEdge = group.reduce((s, g) => s + Math.abs(g.edge), 0) / group.length;
        const avgProb = group.reduce((s, g) => s + Math.max(g.over_prob, g.under_prob), 0) / group.length;
        return { stat, conf, picks: group.length, w, l, ps, wr, avgEdge, avgProb };
      })
      .sort((a, b) => b.picks - a.picks);
  }, [graded]);

  // Calibration buckets
  const buckets = [
    { lo: 0.5, hi: 0.55, label: "50-55%", mid: 0.525 },
    { lo: 0.55, hi: 0.6, label: "55-60%", mid: 0.575 },
    { lo: 0.6, hi: 0.65, label: "60-65%", mid: 0.625 },
    { lo: 0.65, hi: 0.7, label: "65-70%", mid: 0.675 },
    { lo: 0.7, hi: 1.01, label: "70%+", mid: 0.75 },
  ];
  const calibration = useMemo(() => {
    return buckets.map(b => {
      const inBucket = decided.filter(p => {
        const pp = Math.max(p.over_prob, p.under_prob);
        return pp >= b.lo && pp < b.hi;
      });
      const won = inBucket.filter(p => p.pick_won === true).length;
      const actual = inBucket.length ? won / inBucket.length : 0;
      return { ...b, count: inBucket.length, actual };
    });
  }, [decided]);

  const dateRange = useMemo(() => {
    if (!picks.length) return "—";
    const dates = picks.map(p => p.pick_date).sort();
    return `${dates[0]} → ${dates[dates.length - 1]}`;
  }, [picks]);

  const exportHTML = () => {
    const today = new Date().toISOString().slice(0, 10);
    const summary = `
      <div class="grid">
        <div class="card"><div class="lbl">Total Picks</div><div class="big">${graded.length}</div></div>
        <div class="card"><div class="lbl">Win Rate</div><div class="big">${fmtPct(winRate)}</div><div class="sub">${wins}-${losses}-${pushes}</div></div>
        <div class="card"><div class="lbl">High Conf Win Rate</div><div class="big">${fmtPct(highWinRate)}</div><div class="sub">${highDecided.length} picks</div></div>
        <div class="card"><div class="lbl">Est. ROI ($100 flat)</div><div class="big ${roi >= 0 ? "pos" : "neg"}">${fmtSigned(roi * 100, 2)}%</div><div class="sub">P&amp;L $${profit.toFixed(0)} / $${wagered.toFixed(0)}</div></div>
      </div>`;

    const breakdownRows = breakdown
      .map(b => `<tr>
        <td>${STAT_LABEL[b.stat] || b.stat}</td>
        <td>${b.conf}</td>
        <td>${b.picks}</td>
        <td>${b.w}</td>
        <td>${b.l}</td>
        <td>${b.ps}</td>
        <td>${fmtPct(b.wr)}</td>
        <td>${fmtSigned(b.avgEdge, 2)}</td>
        <td>${fmtPct(b.avgProb)}</td>
      </tr>`)
      .join("");

    const calibrationHTML = decided.length < 50
      ? `<p class="note">Need 50+ graded picks for calibration data (currently ${decided.length}).</p>`
      : `<table><thead><tr><th>Predicted</th><th>Picks</th><th>Expected</th><th>Actual</th><th>Δ</th></tr></thead><tbody>${
          calibration.map(c => `<tr>
            <td>${c.label}</td>
            <td>${c.count}</td>
            <td>${fmtPct(c.mid)}</td>
            <td>${c.count ? fmtPct(c.actual) : "—"}</td>
            <td>${c.count ? fmtSigned((c.actual - c.mid) * 100, 1) + "pp" : "—"}</td>
          </tr>`).join("")
        }</tbody></table>`;

    const logRows = picks.slice(0, 500).map(p => {
      const result = p.pick_won === true ? "✓" : p.pick_won === false ? "✗" : p.graded_at ? "P" : "—";
      const cls = p.pick_won === true ? "pos" : p.pick_won === false ? "neg" : "muted";
      return `<tr>
        <td>${p.pick_date}</td>
        <td>${p.player_name}</td>
        <td>${STAT_LABEL[p.stat_type] || p.stat_type}</td>
        <td>${p.line}</td>
        <td>${p.projected.toFixed(2)}</td>
        <td>${fmtSigned(p.edge, 2)}</td>
        <td>${fmtPct(Math.max(p.over_prob, p.under_prob))}</td>
        <td>${p.confidence}</td>
        <td>${p.direction}</td>
        <td>${p.actual_result ?? "—"}</td>
        <td class="${cls}">${result}</td>
      </tr>`;
    }).join("");

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<title>PropPredictor MLB Performance — ${dateRange}</title>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{background:#0a0c10;color:#f0efe8;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;padding:40px;line-height:1.5}
  h1{font-size:28px;margin-bottom:6px;color:#fff}
  h2{font-size:16px;text-transform:uppercase;letter-spacing:.1em;color:#8a8a82;margin:32px 0 12px;font-weight:700}
  .meta{color:#8a8a82;font-size:13px;margin-bottom:24px}
  .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
  .card{background:#15171c;border:1px solid #23262d;border-radius:12px;padding:18px}
  .lbl{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#8a8a82;font-weight:600;margin-bottom:8px}
  .big{font-size:26px;font-weight:700;color:#fff}
  .sub{font-size:12px;color:#8a8a82;margin-top:4px}
  .pos{color:#4ade80}
  .neg{color:#f87171}
  .muted{color:#8a8a82}
  table{width:100%;border-collapse:collapse;font-size:13px;background:#15171c;border:1px solid #23262d;border-radius:12px;overflow:hidden}
  th{text-align:left;padding:10px 12px;background:#1a1d22;color:#8a8a82;font-weight:600;font-size:11px;text-transform:uppercase;letter-spacing:.06em;border-bottom:1px solid #23262d}
  td{padding:10px 12px;border-bottom:1px solid #1d2026;color:#d4d3cc}
  tr:last-child td{border-bottom:none}
  .note{color:#8a8a82;font-size:13px;font-style:italic;padding:14px;background:#15171c;border:1px solid #23262d;border-radius:12px}
  footer{margin-top:40px;text-align:center;color:#8a8a82;font-size:12px}
  footer a{color:#f97316;text-decoration:none}
</style></head><body>
  <h1>PropPredictor MLB Model Performance</h1>
  <div class="meta">${dateRange} · Generated ${today}</div>
  <h2>Summary</h2>
  ${summary}
  <h2>Breakdown by Stat &amp; Confidence</h2>
  <table><thead><tr><th>Stat</th><th>Conf</th><th>Picks</th><th>W</th><th>L</th><th>P</th><th>Win%</th><th>Avg Edge</th><th>Avg Prob</th></tr></thead><tbody>${breakdownRows}</tbody></table>
  <h2>Calibration</h2>
  ${calibrationHTML}
  <h2>Pick Log</h2>
  <table><thead><tr><th>Date</th><th>Player</th><th>Stat</th><th>Line</th><th>Proj</th><th>Edge</th><th>Prob</th><th>Conf</th><th>Dir</th><th>Actual</th><th>Result</th></tr></thead><tbody>${logRows}</tbody></table>
  <footer><a href="https://theproppredictor.com">theproppredictor.com</a></footer>
</body></html>`;

    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mlb-performance-${today}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="bg-card border border-border rounded-2xl p-10 text-center">
        <div className="w-6 h-6 border-[3px] border-border border-t-primary rounded-full animate-spin mx-auto" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-card border border-border rounded-2xl p-7">
        <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
          <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3">
            MLB Model Performance · {dateRange}
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={handleLogTodaysPicks}
              disabled={logging}
              className="px-3 py-1.5 border border-border rounded-lg text-xs font-semibold cursor-pointer bg-surface2 text-foreground hover:bg-surface3 disabled:opacity-40"
              title="Re-log today's picks from the Best Bets page (open it first to cache picks)"
            >
              {logging ? "Logging..." : "Log Today's Picks"}
            </button>
            <button
              onClick={handleGradeNow}
              disabled={grading}
              className="px-3 py-1.5 border border-primary/40 rounded-lg text-xs font-semibold cursor-pointer bg-primary/10 text-primary hover:bg-primary/20 disabled:opacity-40"
            >
              {grading ? "Grading..." : "Grade Picks Now"}
            </button>
            <button
              onClick={exportHTML}
              className="px-3 py-1.5 border-none rounded-lg text-xs font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(24,90%,42%)] text-primary-foreground"
            >
              Export HTML
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <div className="bg-surface2 border border-border rounded-xl p-4">
            <div className="text-[0.65rem] uppercase tracking-wider text-text3 font-semibold mb-1">Total Picks</div>
            <div className="text-2xl font-bold text-foreground">{graded.length}</div>
            <div className="text-xs text-text3 mt-0.5">{picks.length - graded.length} pending</div>
          </div>
          <div className="bg-surface2 border border-border rounded-xl p-4">
            <div className="text-[0.65rem] uppercase tracking-wider text-text3 font-semibold mb-1">Win Rate</div>
            <div className="text-2xl font-bold text-foreground">{fmtPct(winRate)}</div>
            <div className="text-xs text-text3 mt-0.5">{wins}-{losses}-{pushes}</div>
          </div>
          <div className="bg-surface2 border border-border rounded-xl p-4">
            <div className="text-[0.65rem] uppercase tracking-wider text-text3 font-semibold mb-1">High Conf</div>
            <div className="text-2xl font-bold text-foreground">{fmtPct(highWinRate)}</div>
            <div className="text-xs text-text3 mt-0.5">{highDecided.length} picks</div>
          </div>
          <div className="bg-surface2 border border-border rounded-xl p-4">
            <div className="text-[0.65rem] uppercase tracking-wider text-text3 font-semibold mb-1">Est. ROI</div>
            <div className={`text-2xl font-bold ${roi >= 0 ? "text-nba-green" : "text-nba-red"}`}>{fmtSigned(roi * 100, 2)}%</div>
            <div className="text-xs text-text3 mt-0.5">${profit.toFixed(0)} / ${wagered.toFixed(0)}</div>
          </div>
        </div>

        <div className="text-[0.65rem] uppercase tracking-wider text-text3 font-semibold mb-2">Breakdown</div>
        <div className="overflow-x-auto mb-6">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-text3">
                <th className="text-left py-2 pr-3 font-medium">Stat</th>
                <th className="text-left py-2 pr-3 font-medium">Conf</th>
                <th className="text-right py-2 pr-3 font-medium">Picks</th>
                <th className="text-right py-2 pr-3 font-medium">W</th>
                <th className="text-right py-2 pr-3 font-medium">L</th>
                <th className="text-right py-2 pr-3 font-medium">P</th>
                <th className="text-right py-2 pr-3 font-medium">Win%</th>
                <th className="text-right py-2 pr-3 font-medium">Edge</th>
                <th className="text-right py-2 font-medium">Prob</th>
              </tr>
            </thead>
            <tbody>
              {breakdown.length === 0 ? (
                <tr><td colSpan={9} className="text-center py-6 text-text3">No graded picks yet.</td></tr>
              ) : breakdown.map((b, i) => (
                <tr key={i} className="border-b border-border/40 last:border-0">
                  <td className="py-2 pr-3 text-foreground">{STAT_LABEL[b.stat] || b.stat}</td>
                  <td className="py-2 pr-3 text-text2 capitalize">{b.conf}</td>
                  <td className="py-2 pr-3 text-right text-foreground">{b.picks}</td>
                  <td className="py-2 pr-3 text-right text-nba-green">{b.w}</td>
                  <td className="py-2 pr-3 text-right text-nba-red">{b.l}</td>
                  <td className="py-2 pr-3 text-right text-text3">{b.ps}</td>
                  <td className="py-2 pr-3 text-right text-foreground font-semibold">{fmtPct(b.wr)}</td>
                  <td className="py-2 pr-3 text-right text-text2">{fmtSigned(b.avgEdge, 2)}</td>
                  <td className="py-2 text-right text-text2">{fmtPct(b.avgProb)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="text-[0.65rem] uppercase tracking-wider text-text3 font-semibold mb-2">Calibration</div>
        {decided.length < 50 ? (
          <p className="text-xs text-text3 italic bg-surface2 border border-border rounded-xl p-4 mb-6">
            Need 50+ graded picks for calibration data (currently {decided.length}).
          </p>
        ) : (
          <div className="space-y-2 mb-6">
            {calibration.map(c => (
              <div key={c.label} className="bg-surface2 border border-border rounded-lg p-3">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-foreground font-medium">{c.label} <span className="text-text3">({c.count} picks)</span></span>
                  <span className="text-text2">Expected {fmtPct(c.mid)} · Actual {c.count ? fmtPct(c.actual) : "—"}</span>
                </div>
                <div className="flex gap-1 h-2">
                  <div className="flex-1 bg-border rounded-sm overflow-hidden">
                    <div className="h-full bg-text3" style={{ width: `${c.mid * 100}%` }} />
                  </div>
                  <div className="flex-1 bg-border rounded-sm overflow-hidden">
                    <div className={`h-full ${c.actual >= c.mid ? "bg-nba-green" : "bg-nba-red"}`} style={{ width: `${c.actual * 100}%` }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="text-[0.65rem] uppercase tracking-wider text-text3 font-semibold mb-2">Pick Log (last 30 days)</div>
        <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-card">
              <tr className="border-b border-border text-text3">
                <th className="text-left py-2 pr-3 font-medium">Date</th>
                <th className="text-left py-2 pr-3 font-medium">Player</th>
                <th className="text-left py-2 pr-3 font-medium">Stat</th>
                <th className="text-right py-2 pr-3 font-medium">Line</th>
                <th className="text-right py-2 pr-3 font-medium">Proj</th>
                <th className="text-right py-2 pr-3 font-medium">Edge</th>
                <th className="text-right py-2 pr-3 font-medium">Prob</th>
                <th className="text-left py-2 pr-3 font-medium">Conf</th>
                <th className="text-left py-2 pr-3 font-medium">Dir</th>
                <th className="text-right py-2 pr-3 font-medium">Actual</th>
                <th className="text-center py-2 font-medium">Result</th>
              </tr>
            </thead>
            <tbody>
              {picks.length === 0 ? (
                <tr><td colSpan={11} className="text-center py-6 text-text3">No picks logged yet.</td></tr>
              ) : picks.slice(0, 500).map(p => (
                <tr key={p.id} className="border-b border-border/40 last:border-0">
                  <td className="py-2 pr-3 text-text2">{p.pick_date}</td>
                  <td className="py-2 pr-3 text-foreground">{p.player_name}</td>
                  <td className="py-2 pr-3 text-text2">{STAT_LABEL[p.stat_type] || p.stat_type}</td>
                  <td className="py-2 pr-3 text-right text-foreground">{p.line}</td>
                  <td className="py-2 pr-3 text-right text-text2">{p.projected.toFixed(2)}</td>
                  <td className="py-2 pr-3 text-right text-text2">{fmtSigned(p.edge, 2)}</td>
                  <td className="py-2 pr-3 text-right text-text2">{fmtPct(Math.max(p.over_prob, p.under_prob))}</td>
                  <td className="py-2 pr-3 text-text2 capitalize">{p.confidence}</td>
                  <td className="py-2 pr-3 text-text2">{p.direction}</td>
                  <td className="py-2 pr-3 text-right text-foreground">{p.actual_result ?? "—"}</td>
                  <td className="py-2 text-center font-bold">
                    {p.pick_won === true ? <span className="text-nba-green">✓</span>
                      : p.pick_won === false ? <span className="text-nba-red">✗</span>
                      : p.graded_at ? <span className="text-text3">—</span>
                      : <span className="text-text3 opacity-50">·</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
