import { useState } from "react";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import type { MLBStatType } from "@/lib/mlb/types";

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
}

const MLB_STAT_LABELS: Record<string, string> = {
  strikeouts: "Strikeouts",
  hits_allowed: "Hits Allowed",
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

export function MLBBestBetsTable({ rows, statFilter, confidenceFilter, onRowClick }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>("confidence");
  const [sortAsc, setSortAsc] = useState(false);
  const [evMode, setEvMode] = useState(false);
  const [oddsFormat, setOddsFormat] = useState<"american" | "decimal">("american");

  const filtered = rows.filter(r => {
    if (statFilter && r.stat !== statFilter) return false;
    if (confidenceFilter && r.confidence !== confidenceFilter) return false;
    return true;
  });

  const effectiveSortKey = evMode && sortKey === "confidence" ? "ev" : sortKey;

  const sorted = [...filtered].sort((a, b) => {
    let cmp = 0;
    switch (effectiveSortKey) {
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
      {label} {(effectiveSortKey === sk || sortKey === sk) ? (sortAsc ? "↑" : "↓") : ""}
    </TableHead>
  );

  if (sorted.length === 0) {
    return <div className="text-center py-10 text-text3">No bets match your filters.</div>;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4 px-1">
        <div className="flex items-center gap-2">
          <Switch checked={evMode} onCheckedChange={(v) => { setEvMode(v); if (v) setSortKey("ev"); else setSortKey("confidence"); setSortAsc(false); }} />
          <span className="text-sm font-semibold text-text2">+EV Mode</span>
        </div>
        {evMode && (
          <button
            onClick={() => setOddsFormat(f => f === "american" ? "decimal" : "american")}
            className="text-xs px-2.5 py-1 rounded-lg bg-secondary text-text2 hover:bg-secondary/80 transition-colors"
          >
            {oddsFormat === "american" ? "American" : "Decimal"}
          </button>
        )}
      </div>

      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                <SortHeader label="Pitcher" sk="pitcher" />
                <TableHead className="whitespace-nowrap">Game</TableHead>
                <SortHeader label="Stat" sk="stat" />
                <TableHead className="text-right whitespace-nowrap">Line</TableHead>
                <SortHeader label="Proj." sk="projected" />
                <SortHeader label="Edge" sk="edge" />
                <SortHeader label="Prob" sk="prob" />
                {evMode && (
                  <>
                    <TableHead className="text-right whitespace-nowrap">Fair Odds</TableHead>
                    <TableHead className="text-right whitespace-nowrap">Book Odds</TableHead>
                    <TableHead className="text-right whitespace-nowrap">No-Vig Impl.</TableHead>
                    <SortHeader label="EV%" sk="ev" className="text-right" />
                  </>
                )}
                <SortHeader label="Conf." sk="confidence" />
                <TableHead>Pick</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((row, i) => {
                const isOver = row.direction === "OVER";
                const modelProb = getModelProb(row);
                const pickOdds = getPickOdds(row);
                const deviggedProb = getDeviggedProb(row);
                const ev = calcEV(modelProb, deviggedProb);

                const fairOddsDisplay = oddsFormat === "american"
                  ? formatAmerican(probToAmerican(modelProb))
                  : formatDecimal(probToDecimal(modelProb));
                const bookOddsDisplay = pickOdds != null
                  ? (oddsFormat === "american" ? formatAmerican(pickOdds) : formatDecimal(americanToDecimal(pickOdds)))
                  : "—";

                return (
                  <TableRow key={`${row.apiName}-${row.stat}-${i}`} className={`border-border hover:bg-secondary/50 ${onRowClick ? "cursor-pointer" : ""}`} onClick={() => onRowClick?.(row)}>
                    <TableCell className="font-medium">{row.pitcherName}</TableCell>
                    <TableCell className="text-text3 text-xs whitespace-nowrap">
                      {row.game}<br /><span className="text-text3/60">{row.gameDate}</span>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs bg-secondary px-2 py-0.5 rounded">{MLB_STAT_LABELS[row.stat] || row.stat}</span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{row.line}</TableCell>
                    <TableCell className="text-right tabular-nums font-medium">{row.projected.toFixed(1)}</TableCell>
                    <TableCell className="text-right tabular-nums font-semibold">
                      <span className={isOver ? "text-nba-green" : "text-nba-red"}>
                        {row.edge > 0 ? "+" : ""}{row.edge.toFixed(1)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {(Math.max(row.overProb, row.underProb) * 100).toFixed(0)}%
                    </TableCell>
                    {evMode && (
                      <>
                        <TableCell className="text-right tabular-nums text-xs">{fairOddsDisplay}</TableCell>
                        <TableCell className="text-right tabular-nums text-xs">{bookOddsDisplay}</TableCell>
                        <TableCell className="text-right tabular-nums text-xs">
                          {deviggedProb != null ? `${(deviggedProb * 100).toFixed(1)}%` : "—"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-semibold">
                          {ev != null ? (
                            <span className={ev > 0 ? "text-nba-green" : "text-nba-red"}>
                              {ev > 0 ? "+" : ""}{ev.toFixed(1)}%
                            </span>
                          ) : "—"}
                        </TableCell>
                      </>
                    )}
                    <TableCell>
                      <Badge className={
                        row.confidence === "high" ? "bg-nba-green/20 text-nba-green border-nba-green/30"
                          : row.confidence === "medium" ? "bg-nba-yellow/20 text-nba-yellow border-nba-yellow/30"
                          : "bg-muted text-text3 border-border"
                      }>{row.confidence}</Badge>
                    </TableCell>
                    <TableCell>
                      <span className={`font-bold text-sm ${isOver ? "text-nba-green" : "text-nba-red"}`}>
                        {row.direction}
                      </span>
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
