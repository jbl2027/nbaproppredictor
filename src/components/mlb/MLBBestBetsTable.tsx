import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Lock } from "lucide-react";
import type { MLBStatType } from "@/lib/mlb/types";
import type { BatterSimulationResult } from "@/lib/mlb/batterTypes";
import type { SubscriptionTier } from "@/lib/subscription";

export interface MLBBestBetRow {
  pitcherName: string;
  apiName: string;
  game: string;
  gameDate: string;
  stat: MLBStatType;
  line: number;
  projected: number;
  edge: number;
  overProb: number;
  underProb: number;
  confidence: "high" | "medium" | "low";
  direction: "OVER" | "UNDER";
  overOdds: number | null;
  underOdds: number | null;
  pitcherTeam: string;
  oppTeam: string;
  teamKSource?: "lineup" | "team" | "league";
  platoonUsed?: boolean;
  propCategory?: "pitcher" | "batter";
  batterSim?: BatterSimulationResult;
}

const MLB_STAT_LABELS: Record<string, string> = {
  strikeouts: "Pitcher K's",
  hits_allowed: "Hits Allowed",
  batter_hits: "Hits",
  batter_total_bases: "Total Bases",
  batter_strikeouts: "Batter K's",
};

function probToAmerican(prob: number): number {
  if (prob <= 0 || prob >= 1) return 0;
  return prob > 0.5 ? Math.round(-(prob / (1 - prob)) * 100) : Math.round(((1 - prob) / prob) * 100);
}
function probToDecimal(prob: number): number { return prob <= 0 ? 0 : 1 / prob; }
function americanToImpliedProb(odds: number): number {
  if (odds === 0) return 0;
  return odds < 0 ? Math.abs(odds) / (Math.abs(odds) + 100) : 100 / (odds + 100);
}
function devigProb(pickOdds: number, otherSideOdds: number): number {
  const rawPick = americanToImpliedProb(pickOdds);
  const rawOther = americanToImpliedProb(otherSideOdds);
  const total = rawPick + rawOther;
  return total <= 0 ? rawPick : rawPick / total;
}
function americanToDecimal(odds: number): number {
  if (odds === 0) return 0;
  return odds < 0 ? 1 + 100 / Math.abs(odds) : 1 + odds / 100;
}
function formatAmerican(odds: number): string { return odds > 0 ? `+${odds}` : `${odds}`; }
function formatDecimal(odds: number): string { return odds.toFixed(2); }

type SortKey = "edge" | "prob" | "projected" | "confidence" | "stat" | "pitcher" | "ev";
const confidenceOrder = { high: 3, medium: 2, low: 1 };

interface Props {
  rows: MLBBestBetRow[];
  statFilter: string;
  confidenceFilter: string;
  onRowClick?: (row: MLBBestBetRow) => void;
  tier?: SubscriptionTier;
}

function getPickOdds(row: MLBBestBetRow) { return row.direction === "OVER" ? row.overOdds : row.underOdds; }
function getOtherSideOdds(row: MLBBestBetRow) { return row.direction === "OVER" ? row.underOdds : row.overOdds; }
function getModelProb(row: MLBBestBetRow) { return row.direction === "OVER" ? row.overProb : row.underProb; }
function getDeviggedProb(row: MLBBestBetRow): number | null {
  const pick = getPickOdds(row); const other = getOtherSideOdds(row);
  if (pick == null || other == null || pick === 0 || other === 0) return null;
  return devigProb(pick, other);
}
function calcEV(modelProb: number, deviggedProb: number | null): number | null {
  if (deviggedProb == null || deviggedProb <= 0) return null;
  return (modelProb / deviggedProb - 1) * 100;
}

export function MLBBestBetsTable({ rows, statFilter, confidenceFilter, onRowClick, tier = 'free' }: Props) {
  const navigate = useNavigate();
  const [sortKey, setSortKey] = useState<SortKey>("confidence");
  const [sortAsc, setSortAsc] = useState(false);

  // Pro tier: keep only 1 high-confidence row
  let visibleRows = rows;
  if (tier === 'pro') {
    let highCount = 0;
    visibleRows = rows.filter(r => {
      if (r.confidence === 'high') { highCount++; return highCount <= 1; }
      return true;
    });
  }

  const filtered = visibleRows.filter(r => {
    if (statFilter && r.stat !== statFilter) return false;
    if (confidenceFilter && r.confidence !== confidenceFilter) return false;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    let cmp = 0;
    switch (sortKey) {
      case "edge": cmp = Math.abs(b.edge) - Math.abs(a.edge); break;
      case "prob": cmp = Math.max(b.overProb, b.underProb) - Math.max(a.overProb, a.underProb); break;
      case "projected": cmp = b.projected - a.projected; break;
      case "confidence":
        cmp = confidenceOrder[b.confidence] - confidenceOrder[a.confidence];
        if (cmp === 0) cmp = Math.max(b.overProb, b.underProb) - Math.max(a.overProb, a.underProb);
        break;
      case "stat": cmp = a.stat.localeCompare(b.stat); break;
      case "pitcher": cmp = a.pitcherName.localeCompare(b.pitcherName); break;
      case "ev": {
        const evA = calcEV(getModelProb(a), getDeviggedProb(a)) ?? -999;
        const evB = calcEV(getModelProb(b), getDeviggedProb(b)) ?? -999;
        cmp = evB - evA;
        break;
      }
    }
    return sortAsc ? -cmp : cmp;
  });

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(false); }
  };

  const SortHeader = ({ label, sk, className: extraClass }: { label: string; sk: SortKey; className?: string }) => (
    <TableHead
      className={`cursor-pointer select-none hover:text-foreground transition-colors whitespace-nowrap ${extraClass || ""}`}
      onClick={() => handleSort(sk)}
    >
      {label} {sortKey === sk ? (sortAsc ? "↑" : "↓") : ""}
    </TableHead>
  );

  if (sorted.length === 0) {
    return <div className="text-center py-10 text-text3">No bets match your filters.</div>;
  }

  const showProUpgrade = tier === 'pro' && rows.some(r => r.confidence === 'high');

  return (
    <div className="space-y-3">
      {showProUpgrade && (
        <div className="bg-card border border-primary/30 rounded-2xl p-4 flex items-center justify-between">
          <span className="text-sm text-text2">Only showing your top High Confidence bet.</span>
          <button
            onClick={() => navigate('/pricing')}
            className="text-sm font-semibold text-primary hover:underline"
          >
            Upgrade to see all High Confidence Bets →
          </button>
        </div>
      )}

      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                <SortHeader label="Player" sk="pitcher" />
                <TableHead className="whitespace-nowrap">Game</TableHead>
                <SortHeader label="Stat" sk="stat" />
                <TableHead className="text-right whitespace-nowrap">Line</TableHead>
                <SortHeader label="Proj." sk="projected" />
                <SortHeader label="Edge" sk="edge" />
                <SortHeader label="Prob" sk="prob" />
                <SortHeader label="Conf." sk="confidence" />
                <TableHead className="text-right whitespace-nowrap">Odds</TableHead>
                <TableHead>Pick</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((row, i) => {
                const isOver = row.direction === "OVER";
                const isLocked = tier === 'free' && i > 0;
                const blur = isLocked ? 'blur-[5px] select-none' : '';

                const handleClick = () => {
                  if (isLocked) { navigate('/pricing'); return; }
                  onRowClick?.(row);
                };

                return (
                  <TableRow
                    key={`${row.apiName}-${row.stat}-${i}`}
                    className={`border-border ${isLocked ? 'cursor-pointer' : (onRowClick ? 'cursor-pointer hover:bg-secondary/50' : 'hover:bg-secondary/50')}`}
                    onClick={handleClick}
                  >
                    <TableCell className={`font-medium ${blur}`}>
                      <div className="flex items-center gap-1.5">
                        <span>{row.pitcherName}</span>
                        <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded-full ${
                          row.propCategory === "batter"
                            ? "bg-accent/15 text-accent"
                            : "bg-primary/15 text-primary"
                        }`}>
                          {row.propCategory === "batter" ? "BAT" : "PIT"}
                        </span>
                        {row.teamKSource === "lineup" && (
                          <span title="Confirmed lineup used" className="inline-block w-1.5 h-1.5 rounded-full bg-nba-green" />
                        )}
                        {row.platoonUsed && (
                          <span title="Platoon splits applied" className="text-[9px] font-bold text-primary uppercase tracking-wider">L/R</span>
                        )}
                      </div>
                      {row.propCategory === "batter" && row.batterSim?.oppPitcher && (
                        <div className="text-[10px] text-text3 mt-0.5">
                          vs {row.batterSim.oppPitcher}
                          {row.batterSim.oppPitcherHand && ` (${row.batterSim.oppPitcherHand}HP)`}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className={`text-text3 text-xs whitespace-nowrap ${blur}`}>
                      {row.game}<br /><span className="text-text3/60">{row.gameDate}</span>
                    </TableCell>
                    <TableCell className={blur}>
                      <span className="text-xs bg-secondary px-2 py-0.5 rounded">{MLB_STAT_LABELS[row.stat] || row.stat}</span>
                    </TableCell>
                    <TableCell className={`text-right tabular-nums ${blur}`}>{row.line}</TableCell>
                    <TableCell className={`text-right tabular-nums font-medium ${blur}`}>{row.projected.toFixed(1)}</TableCell>
                    <TableCell className={`text-right tabular-nums font-semibold ${blur}`}>
                      <span className={isOver ? "text-nba-green" : "text-nba-red"}>
                        {row.edge > 0 ? "+" : ""}{row.edge.toFixed(1)}
                      </span>
                    </TableCell>
                    <TableCell className={`text-right tabular-nums ${blur}`}>
                      {(Math.max(row.overProb, row.underProb) * 100).toFixed(0)}%
                    </TableCell>
                    <TableCell className={blur}>
                      <Badge className={
                        row.confidence === "high" ? "bg-nba-green/20 text-nba-green border-nba-green/30"
                          : row.confidence === "medium" ? "bg-nba-yellow/20 text-nba-yellow border-nba-yellow/30"
                          : "bg-muted text-text3 border-border"
                      }>{row.confidence}</Badge>
                    </TableCell>
                    <TableCell className={`text-right tabular-nums text-xs ${blur}`}>
                      {(() => {
                        const odds = getPickOdds(row);
                        return odds == null ? <span className="text-text3">—</span> : formatAmerican(odds);
                      })()}
                    </TableCell>
                    <TableCell>
                      {isLocked ? (
                        <span className="flex items-center gap-1.5 text-xs font-medium text-text3 whitespace-nowrap">
                          <Lock size={12} /> Locked
                        </span>
                      ) : (
                        <span className={`font-bold text-sm ${isOver ? "text-nba-green" : "text-nba-red"}`}>
                          {row.direction}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
