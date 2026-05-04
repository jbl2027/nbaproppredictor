import { useState, useMemo } from "react";
import type { BatterSimulationResult, BatterProfile } from "@/lib/mlb/batterTypes";
import { BATTER_STAT_LABELS } from "@/lib/mlb/batterTypes";
import { useMLBBatterData } from "@/hooks/useMLBBatterData";
import type { BatterGameLog } from "@/hooks/useMLBBatterGameLogs";

function computeBA(batter: BatterProfile | undefined): number | null {
  if (!batter?.seasons?.length) return null;
  const s = batter.seasons[0];
  if (!s.ab || s.ab <= 0) return null;
  return s.hits / s.ab;
}

function DistChart({ dist, line }: { dist: { value: number; count: number; isOver: boolean }[]; line: number }) {
  const maxCount = Math.max(...dist.map(d => d.count), 1);
  return (
    <div className="flex items-end gap-0.5 h-24 px-1 pt-3">
      {dist.map(d => {
        const h = (d.count / maxCount) * 80;
        const pct = (d.count / dist.reduce((a, b) => a + b.count, 0)) * 100;
        return (
          <div key={d.value} className="flex flex-col items-center flex-1 min-w-0">
            <span className="text-[9px] text-text3 mb-0.5">
              {pct > 3 ? `${pct.toFixed(0)}%` : ""}
            </span>
            <div
              style={{ height: h, background: d.isOver ? "hsl(var(--nba-green))" : "hsl(var(--nba-red))" }}
              className="w-full rounded-t min-h-[2px] transition-all opacity-90"
            />
            <span className={`text-[9px] mt-0.5 ${d.value === Math.ceil(line) ? "text-primary font-bold" : "text-text3"}`}>{d.value}</span>
          </div>
        );
      })}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex justify-between items-center py-1.5 px-3 border-b border-border/40 last:border-0 text-xs">
      <span className="text-text3">{label}</span>
      <span className="font-mono font-medium text-foreground">{value}</span>
    </div>
  );
}

export function BatterPredictionCard({ sim, batterGameLogs }: { sim: BatterSimulationResult; batterGameLogs?: BatterGameLog[] }) {
  const statLabel = BATTER_STAT_LABELS[sim.stat];
  const { data: batterData } = useMLBBatterData();
  const ba = sim.stat === "batter_hits" ? computeBA(batterData?.[sim.batterName]) : null;
  const baStr = ba != null ? ba.toFixed(3).replace(/^0/, "") : null;
  const seasonRateLabel = sim.stat === "batter_hits" ? "H/PA Rate" : "Season Rate";
  const seasonRateDisplay = baStr
    ? `${sim.regressedFrom.toFixed(3)} (BA ${baStr})`
    : sim.regressedFrom.toFixed(3);

  const [showLogs, setShowLogs] = useState(false);
  const recentGames = useMemo(() => {
    if (!batterGameLogs?.length) return [];
    const parseDate = (d: string) => {
      const [m, day, y] = d.split("/").map(Number);
      return new Date(y, m - 1, day).getTime();
    };
    return batterGameLogs
      .filter(g => g.name === sim.batterName)
      .sort((a, b) => parseDate(b.date) - parseDate(a.date))
      .slice(0, 10);
  }, [batterGameLogs, sim.batterName]);

  const avg = (key: keyof BatterGameLog) =>
    recentGames.length ? (recentGames.reduce((a, g) => a + (g[key] as number), 0) / recentGames.length).toFixed(1) : "—";

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="p-5 flex justify-between items-center border-b border-border bg-secondary/30">
        <div>
          <div className="font-mono font-bold text-lg text-foreground">{sim.batterName}</div>
          <div className="text-text3 text-sm mt-0.5">
            {sim.batterTeam} vs {sim.oppTeam}
            {sim.oppPitcher && <span className="ml-2 text-text3/70">· {sim.oppPitcher}</span>}
          </div>
        </div>
        <div className="text-center">
          <div className="text-2xl font-black font-mono text-accent">{sim.projected.toFixed(2)}</div>
          <div className="text-[10px] text-text3 uppercase">Proj. {statLabel}</div>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-4 border-b border-border">
        {[
          { label: "Est. PA", val: sim.estPA.toFixed(2) },
          { label: seasonRateLabel, val: seasonRateDisplay },
          { label: "Lineup Slot", val: sim.lineupSlot ? `#${sim.lineupSlot}` : "—" },
          { label: "Park Factor", val: sim.parkFactor.toFixed(0) },
        ].map(s => (
          <div key={s.label} className="p-3 text-center border-r border-border last:border-r-0">
            <div className="font-mono font-bold text-foreground text-sm">{s.val}</div>
            <div className="text-[9px] text-text3 uppercase tracking-wide">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Platoon row */}
      {sim.platoonAdjusted && (
        <div className="grid grid-cols-4 border-b border-border bg-secondary/20">
          {[
            { label: "Bat Side", val: "—" },
            { label: "vs Pitcher Hand", val: sim.oppPitcherHand || "—" },
            { label: "Platoon Rate", val: sim.platoonRate ? sim.platoonRate.toFixed(3) : "—" },
            { label: "Adjustment", val: "Active" },
          ].map(s => (
            <div key={s.label} className="p-3 text-center border-r border-border last:border-r-0">
              <div className="font-mono font-bold text-foreground text-sm">{s.val}</div>
              <div className="text-[9px] text-text3 uppercase tracking-wide">{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Distribution */}
      <div className="border-b border-border p-4">
        <div className="text-xs font-bold text-accent uppercase tracking-wider font-mono mb-4">
          {statLabel} Distribution · Line {sim.line}
        </div>
        <DistChart dist={sim.distribution} line={sim.line} />
      </div>

      {/* Over/Under boxes */}
      <div className="grid grid-cols-2 gap-3 p-4 border-b border-border">
        <div className={`rounded-xl p-4 text-center border ${sim.direction === "OVER" ? "bg-nba-green/10 border-nba-green/40" : "bg-secondary/40 border-border"}`}>
          <div className="text-[10px] uppercase tracking-wider text-text3 mb-1">Over {sim.line}</div>
          <div className={`text-2xl font-black font-mono ${sim.direction === "OVER" ? "text-nba-green" : "text-text2"}`}>
            {(sim.overProb * 100).toFixed(1)}%
          </div>
        </div>
        <div className={`rounded-xl p-4 text-center border ${sim.direction === "UNDER" ? "bg-nba-red/10 border-nba-red/40" : "bg-secondary/40 border-border"}`}>
          <div className="text-[10px] uppercase tracking-wider text-text3 mb-1">Under {sim.line}</div>
          <div className={`text-2xl font-black font-mono ${sim.direction === "UNDER" ? "text-nba-red" : "text-text2"}`}>
            {(sim.underProb * 100).toFixed(1)}%
          </div>
        </div>
      </div>

      {/* Breakdown */}
      <div className="p-4 border-b border-border">
        <div className="text-xs font-bold text-primary uppercase tracking-wider font-mono mb-2">Projection Breakdown</div>
        <div className="bg-secondary/30 rounded-xl border border-border/60 overflow-hidden">
          <Row label={sim.stat === "batter_hits" ? "H/PA Rate (raw)" : "Season Rate (raw)"} value={sim.regressedFrom.toFixed(4)} />
          {ba != null && <Row label="Traditional BA (H/AB)" value={ba.toFixed(4)} />}
          <Row label="Prior Year Rate" value={sim.priorYearRate != null ? sim.priorYearRate.toFixed(4) : "—"} />
          <Row label="Regressed Rate" value={sim.regressedTo.toFixed(4)} />
          <Row label="Regression Constant" value={`${sim.regressionConstant} PA`} />
          <Row label="Current Season PA" value={sim.currentSeasonPA} />
          <Row label="Current-Year Weight" value={`${(sim.blendWeight * 100).toFixed(1)}%`} />
          {sim.platoonRate != null && <Row label="Platoon Rate" value={sim.platoonRate.toFixed(4)} />}
          <Row
            label="Opp Pitcher Rate Allowed"
            value={sim.pitcherRateAllowed != null ? sim.pitcherRateAllowed.toFixed(4) : "— (no data)"}
          />
          <Row
            label="Pitcher Adjustment"
            value={sim.pitcherRateAllowed != null ? "Active (log5)" : "Not applied"}
          />
          <Row label="Final Per-PA Rate" value={sim.matchupRate.toFixed(4)} />
          <Row label="Park Factor" value={sim.parkFactor.toFixed(0)} />
          <Row label="Est. PA" value={sim.estPA.toFixed(2)} />
          <Row label="Projected" value={sim.projected.toFixed(2)} />
          <Row label="Median" value={sim.median} />
          <Row label="Edge vs Line" value={`${sim.edge >= 0 ? "+" : ""}${sim.edge.toFixed(2)}`} />
        </div>
      </div>

      {/* Last N Games */}
      {recentGames.length > 0 && (
        <div>
          <button
            onClick={() => setShowLogs(!showLogs)}
            className="w-full px-5 py-3 flex justify-between items-center text-sm font-medium text-text2 hover:bg-secondary/20 transition-colors cursor-pointer bg-transparent border-none"
          >
            <span>Last {recentGames.length} Games</span>
            <span className="text-text3">{showLogs ? "▲" : "▼"}</span>
          </button>
          {showLogs && (
            <div className="px-4 pb-4 overflow-x-auto">
              <table className="w-full text-xs font-mono">
                <thead>
                  <tr className="text-text3 border-b border-border/60">
                    <th className="text-left py-2 px-2 font-medium">Date</th>
                    <th className="text-left py-2 px-2 font-medium">Opp</th>
                    <th className="text-right py-2 px-2 font-medium">PA</th>
                    <th className="text-right py-2 px-2 font-medium">AB</th>
                    <th className="text-right py-2 px-2 font-medium">H</th>
                    <th className="text-right py-2 px-2 font-medium">2B</th>
                    <th className="text-right py-2 px-2 font-medium">HR</th>
                    <th className="text-right py-2 px-2 font-medium">TB</th>
                    <th className="text-right py-2 px-2 font-medium">K</th>
                    <th className="text-right py-2 px-2 font-medium">BB</th>
                    <th className="text-right py-2 px-2 font-medium">RBI</th>
                  </tr>
                </thead>
                <tbody>
                  {recentGames.map((g, i) => (
                    <tr key={i} className="border-b border-border/30 text-foreground">
                      <td className="py-1.5 px-2">{g.date}</td>
                      <td className="py-1.5 px-2">{g.opponent}</td>
                      <td className="py-1.5 px-2 text-right">{g.pa}</td>
                      <td className="py-1.5 px-2 text-right">{g.ab}</td>
                      <td className="py-1.5 px-2 text-right">{g.hits}</td>
                      <td className="py-1.5 px-2 text-right">{g.doubles}</td>
                      <td className="py-1.5 px-2 text-right">{g.homeRuns}</td>
                      <td className="py-1.5 px-2 text-right">{g.tb}</td>
                      <td className="py-1.5 px-2 text-right">{g.so}</td>
                      <td className="py-1.5 px-2 text-right">{g.bb}</td>
                      <td className="py-1.5 px-2 text-right">{g.rbi}</td>
                    </tr>
                  ))}
                  <tr className="bg-secondary/30 font-bold text-accent">
                    <td className="py-2 px-2" colSpan={2}>Averages</td>
                    <td className="py-2 px-2 text-right">{avg("pa")}</td>
                    <td className="py-2 px-2 text-right">{avg("ab")}</td>
                    <td className="py-2 px-2 text-right">{avg("hits")}</td>
                    <td className="py-2 px-2 text-right">{avg("doubles")}</td>
                    <td className="py-2 px-2 text-right">{avg("homeRuns")}</td>
                    <td className="py-2 px-2 text-right">{avg("tb")}</td>
                    <td className="py-2 px-2 text-right">{avg("so")}</td>
                    <td className="py-2 px-2 text-right">{avg("bb")}</td>
                    <td className="py-2 px-2 text-right">{avg("rbi")}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
