import { format, parse, isValid } from "date-fns";
import type { SimulationResult, StatType, GameLog } from "@/lib/types";
import { STAT_LABELS } from "@/lib/types";

function formatGameDate(d: string): string {
  // Parse yyyy-MM-dd manually and shift +1 day to correct offset
  const parts = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (parts) {
    const date = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]) + 1);
    return format(date, "MMM d");
  }
  const date = new Date(d);
  if (isValid(date) && !isNaN(date.getTime())) {
    return format(date, "MMM d");
  }
  return d.length > 5 ? d.slice(5) : d;
}

interface SimulationResultsProps {
  result: SimulationResult;
  playerName: string;
  opponent: string;
  stat: StatType;
  line: number;
}

export function SimulationResults({ result: r, playerName, opponent, stat, line }: SimulationResultsProps) {
  const statLabel = STAT_LABELS[stat];
  const maxCount = Math.max(...r.histogram.map((h) => h.count));

  const confIcon = r.confidence === "high" ? "◆" : r.confidence === "medium" ? "◇" : "○";
  const confClass =
    r.confidence === "high"
      ? "bg-nba-green/10 text-nba-green border border-nba-green/20"
      : r.confidence === "medium"
      ? "bg-nba-yellow/10 text-nba-yellow border border-nba-yellow/20"
      : "bg-nba-red/10 text-nba-red border border-nba-red/20";

  return (
    <div className="animate-fade-up space-y-5">
      {/* Main result card */}
      <div className="bg-card border border-border rounded-2xl p-7 hover:border-border2 transition-colors">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
          <div>
            <div className="font-serif text-3xl">{playerName}</div>
            <div className="text-sm text-text3">
              vs {opponent} · {statLabel} · Line: {line}
            </div>
          </div>
          <span className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wider ${confClass}`}>
            {confIcon} {r.confidence} confidence
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mt-5">
          <ResultBox label="Projected" value={r.projected.toFixed(1)} sub={`Range: ${r.p10} – ${r.p90}`} variant="proj" />
          <ResultBox
            label="Over Probability"
            value={(r.overProb * 100).toFixed(1) + "%"}
            sub={`Over ${line}`}
            variant={r.overProb >= r.underProb ? "over" : "default"}
          />
          <ResultBox
            label="Under Probability"
            value={(r.underProb * 100).toFixed(1) + "%"}
            sub={`Under ${line}`}
            variant={r.underProb > r.overProb ? "under" : "default"}
          />
        </div>

        <div className="flex justify-center gap-5 mt-3.5 flex-wrap">
          <InfoChip color="bg-primary" label={`Est. Minutes: ${r.estMins}`} />
          <InfoChip color="bg-nba-blue" label={`Season Avg: ${(r.seasonAvg ?? 0).toFixed(1)}`} />
          <InfoChip color="bg-nba-green" label={`L5 Avg: ${(r.recentAvg ?? 0).toFixed(1)}`} />
          <InfoChip
            color={r.edge >= 0 ? "bg-nba-green" : "bg-nba-red"}
            label={`Edge: ${r.edge >= 0 ? "+" : ""}${r.edge.toFixed(1)}`}
          />
          <InfoChip
            color={r.rotationTier === "core" ? "bg-nba-blue" : r.rotationTier === "strong" ? "bg-nba-yellow" : "bg-text3"}
            label={`Tier: ${r.rotationTier === "core" ? "Core" : r.rotationTier === "strong" ? "Strong" : "Bench"}`}
          />
          {r.returnRisk && (
            <InfoChip color="bg-nba-yellow" label={`⚠ Return Risk (${r.daysSinceLastGame}d absence)`} />
          )}
          {r.injuryBoost > 0 && (
            <InfoChip color="bg-nba-green" label={`📈 Injury Boost: +${r.injuryBoost} min`} />
          )}
        </div>
      </div>

      {/* Detail row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Histogram */}
        <div className="bg-card border border-border rounded-2xl p-5 hover:border-border2 transition-colors">
          <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-5">
            Simulation Distribution
          </div>
          <div className="flex items-end justify-center gap-[2px] h-[100px] px-1">
            {r.histogram.map((h, i) => {
              const pct = (h.count / maxCount) * 100;
              const cls = h.lo > line ? "bg-nba-green opacity-70" : h.hi <= line ? "bg-nba-red opacity-70" : "bg-primary";
              return (
                <div
                  key={i}
                  className={`hist-bar flex-1 max-w-4 ${cls}`}
                  style={{ height: `${Math.max(pct, 3)}%` }}
                  title={`${h.lo}–${h.hi - 1}: ${h.count}`}
                />
              );
            })}
          </div>
          <div className="flex justify-between text-[0.7rem] text-text3 mt-1 px-1">
            {r.histogram.length > 0 && (
              <>
                <span>{r.histogram[0].lo}</span>
                <span>{r.histogram[r.histogram.length - 1].hi - 1}</span>
              </>
            )}
          </div>
          <div className="text-center text-xs text-accent mt-1">▲ Line: {line}</div>
        </div>

        {/* Breakdown */}
        <div className="bg-card border border-border rounded-2xl p-5 hover:border-border2 transition-colors">
          <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-5">
            Projection Breakdown
          </div>
          <table className="w-full text-sm">
            <tbody>
              <BreakdownRow label="Season Average" value={(r.seasonAvg ?? 0).toFixed(1)} />
              <BreakdownRow label="Recent Form (L5)" value={(r.recentAvg ?? 0).toFixed(1)} />
              <BreakdownRow label="Season Minutes" value={String(r.baseMins)} />
              <BreakdownRow label="Recent Minutes (L5)" value={String(r.recentMins)} />
              <BreakdownRow
                label="Rotation Tier"
                value={r.rotationTier === "core" ? "Core (30+ min avg)" : r.rotationTier === "strong" ? "Strong (26–29 min)" : "Bench (<26 min)"}
              />
              <BreakdownRow
                label="Blowout Adj"
                value={`${r.blowoutMultiplier >= 1 ? "+" : ""}${((r.blowoutMultiplier - 1) * 100).toFixed(1)}%`}
                valueClass={r.blowoutMultiplier > 1 ? "text-nba-green" : r.blowoutMultiplier < 1 ? "text-nba-red" : "text-foreground"}
              />
              <BreakdownRow label="Est. Minutes" value={String(r.estMins)} />
              <BreakdownRow label="Opp Modifier" value={`${(r.oppModifier * 100 - 100).toFixed(1)}%`} />
              <BreakdownRow label="Pace Factor" value={`${((r.paceMultiplier - 1) * 100).toFixed(1)}%`} />
              <BreakdownRow label="Std Deviation" value={`±${r.std.toFixed(1)}`} />
              <BreakdownRow label="Games Played" value={String(r.gameCount)} />
              {r.oppNote && <BreakdownRow label="Matchup History" value={r.oppNote} />}
              <BreakdownRow
                label="Return Risk"
                value={r.returnRisk ? `Yes (${r.daysSinceLastGame}d absence)` : "No"}
                valueClass={r.returnRisk ? "text-nba-yellow" : "text-foreground"}
              />
              {r.returnRisk && (
                <BreakdownRow
                  label="Absence Haircut"
                  value={`${((r.returnMinsMult - 1) * 100).toFixed(1)}%`}
                  valueClass="text-nba-red"
                />
              )}
              {r.injuryBoost > 0 && (
                <BreakdownRow
                  label="Injury Boost"
                  value={`+${r.injuryBoost} min (${r.injuryNote})`}
                  valueClass="text-nba-green"
                />
              )}
              <tr className="border-b border-border">
                <td className="py-2 text-text2 font-bold">Projected</td>
                <td className={`py-2 text-right font-bold ${r.edge >= 0 ? "text-nba-green" : "text-nba-red"}`}>
                  {r.projected.toFixed(1)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent games */}
      <div className="bg-card border border-border rounded-2xl p-5 hover:border-border2 transition-colors">
        <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-5">
          Recent Games (Last 10)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[0.78rem]">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left p-1.5 text-text3 font-medium text-[0.7rem] uppercase tracking-wider">Date</th>
                <th className="text-left p-1.5 text-text3 font-medium text-[0.7rem] uppercase tracking-wider">Opp</th>
                <th className="text-left p-1.5 text-text3 font-medium text-[0.7rem] uppercase tracking-wider">Min</th>
                <th className="text-left p-1.5 text-text3 font-medium text-[0.7rem] uppercase tracking-wider">{statLabel}</th>
              </tr>
            </thead>
            <tbody>
              {r.recentGames.map((g, i) => (
                <tr key={i} className="border-b border-border last:border-0">
                  <td className="p-1.5 text-text2">{formatGameDate(g.d)}</td>
                  <td className="p-1.5 text-text2">{g.opp}</td>
                  <td className="p-1.5 text-text2">{Math.round(g.min * 100) / 100}</td>
                  <td className={`p-1.5 ${(g[stat] ?? 0) > line ? "text-accent font-semibold" : "text-text2"}`}>
                    {g[stat] ?? 0}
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

function ResultBox({ label, value, sub, variant }: { label: string; value: string; sub: string; variant: string }) {
  const borderClass =
    variant === "over"
      ? "border-nba-green/30"
      : variant === "under"
      ? "border-nba-red/30"
      : "border-border";
  const valueClass =
    variant === "over"
      ? "text-nba-green"
      : variant === "under"
      ? "text-nba-red"
      : variant === "proj"
      ? "text-accent"
      : "text-foreground";

  return (
    <div className={`bg-surface2 border ${borderClass} rounded-xl p-5 text-center transition-all hover:border-border2 hover:-translate-y-0.5`}>
      <div className="text-[0.7rem] font-bold uppercase tracking-[0.1em] text-text3 mb-2">{label}</div>
      <div className={`font-serif text-4xl ${valueClass}`}>{value}</div>
      <div className="text-xs text-text3 mt-1">{sub}</div>
    </div>
  );
}

function BreakdownRow({ label, value, valueClass }: { label: string; value: string; valueClass?: string }) {
  return (
    <tr className="border-b border-border">
      <td className="py-2 text-text2">{label}</td>
      <td className={`py-2 text-right font-medium ${valueClass ?? "text-foreground"}`}>{value}</td>
    </tr>
  );
}

function InfoChip({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface2 border border-border text-xs text-text2">
      <span className={`w-1.5 h-1.5 rounded-full ${color}`} />
      {label}
    </div>
  );
}
