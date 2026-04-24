import type { BatterSimulationResult, BatterProfile } from "@/lib/mlb/batterTypes";
import { BATTER_STAT_LABELS } from "@/lib/mlb/batterTypes";
import { useMLBBatterData } from "@/hooks/useMLBBatterData";

function computeBA(batter: BatterProfile | undefined): number | null {
  if (!batter?.seasons?.length) return null;
  const s = batter.seasons[0];
  if (!s.ab || s.ab <= 0) return null;
  return s.hits / s.ab;
}

function DistChart({ dist, line }: { dist: { value: number; count: number; isOver: boolean }[]; line: number }) {
  const maxCount = Math.max(...dist.map(d => d.count), 1);
  return (
    <div className="flex items-end gap-0.5 h-24 px-1">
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

export function BatterPredictionCard({ sim }: { sim: BatterSimulationResult }) {
  const statLabel = BATTER_STAT_LABELS[sim.stat];
  const { data: batterData } = useMLBBatterData();
  const ba = sim.stat === "batter_hits" ? computeBA(batterData?.[sim.batterName]) : null;
  const baStr = ba != null ? ba.toFixed(3).replace(/^0/, "") : null;
  const seasonRateLabel = sim.stat === "batter_hits" ? "H/PA Rate" : "Season Rate";
  const seasonRateDisplay = baStr
    ? `${sim.regressedFrom.toFixed(3)} (BA ${baStr})`
    : sim.regressedFrom.toFixed(3);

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
        <div className="text-xs font-bold text-accent uppercase tracking-wider font-mono mb-2">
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
      <div className="p-4">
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
          {sim.pitcherRateAllowed != null && <Row label="Opp Pitcher Rate" value={sim.pitcherRateAllowed.toFixed(4)} />}
          <Row label="Final Per-PA Rate" value={sim.matchupRate.toFixed(4)} />
          <Row label="Park Factor" value={sim.parkFactor.toFixed(0)} />
          <Row label="Est. PA" value={sim.estPA.toFixed(2)} />
          <Row label="Projected" value={sim.projected.toFixed(2)} />
          <Row label="Median" value={sim.median} />
          <Row label="Edge vs Line" value={`${sim.edge >= 0 ? "+" : ""}${sim.edge.toFixed(2)}`} />
        </div>
      </div>
    </div>
  );
}
