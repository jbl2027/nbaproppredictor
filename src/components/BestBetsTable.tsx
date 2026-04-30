import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { STAT_LABELS, type StatType } from "@/lib/types";
import type { SubscriptionTier } from "@/lib/subscription";
import { Lock } from "lucide-react";

export interface BestBetRow {
  playerName: string;
  apiName: string;
  game: string;
  gameDate: string;
  stat: StatType;
  line: number;
  projected: number;
  edge: number;
  edgePct: number;
  overProb: number;
  underProb: number;
  confidence: "high" | "medium" | "low";
  direction: "OVER" | "UNDER";
  spread: number | null;
  total: number | null;
  opponent: string;
  overOdds: number | null;
  underOdds: number | null;
}

// --- Odds conversion helpers ---

function probToAmerican(prob: number): number {
  if (prob <= 0 || prob >= 1) return 0;
  return prob > 0.5
    ? Math.round(-(prob / (1 - prob)) * 100)
    : Math.round(((1 - prob) / prob) * 100);
}

function probToDecimal(prob: number): number {
  if (prob <= 0) return 0;
  return 1 / prob;
}

function americanToImpliedProb(odds: number): number {
  if (odds === 0) return 0;
  return odds < 0
    ? Math.abs(odds) / (Math.abs(odds) + 100)
    : 100 / (odds + 100);
}

/** Devig using multiplicative (normalization) method — removes the vig from both sides */
function devigProb(pickOdds: number, otherSideOdds: number): number {
  const rawPick = americanToImpliedProb(pickOdds);
  const rawOther = americanToImpliedProb(otherSideOdds);
  const total = rawPick + rawOther;
  if (total <= 0) return rawPick;
  return rawPick / total;
}

function americanToDecimal(odds: number): number {
  if (odds === 0) return 0;
  return odds < 0 ? 1 + 100 / Math.abs(odds) : 1 + odds / 100;
}

function formatAmerican(odds: number): string {
  return odds > 0 ? `+${odds}` : `${odds}`;
}

function formatDecimal(odds: number): string {
  return odds.toFixed(2);
}

type SortKey = "edge" | "overProb" | "projected" | "confidence" | "stat" | "player" | "ev";

const confidenceOrder = { high: 3, medium: 2, low: 1 };
const FREE_MOBILE_ROW_LIMIT = 12;

interface Props {
  rows: BestBetRow[];
  statFilter: string;
  confidenceFilter: string;
  minEdge: number;
  tier?: SubscriptionTier;
}

function getPickOdds(row: BestBetRow): number | null {
  return row.direction === "OVER" ? row.overOdds : row.underOdds;
}

function getOtherSideOdds(row: BestBetRow): number | null {
  return row.direction === "OVER" ? row.underOdds : row.overOdds;
}

function getModelProb(row: BestBetRow): number {
  return row.direction === "OVER" ? row.overProb : row.underProb;
}

function getDeviggedProb(row: BestBetRow): number | null {
  const pick = getPickOdds(row);
  const other = getOtherSideOdds(row);
  if (pick == null || other == null || pick === 0 || other === 0) return null;
  return devigProb(pick, other);
}

function calcEV(modelProb: number, deviggedProb: number | null): number | null {
  if (deviggedProb == null || deviggedProb <= 0) return null;
  // EV = (modelProb / deviggedProb - 1) * 100
  return (modelProb / deviggedProb - 1) * 100;
}

export function BestBetsTable({ rows, statFilter, confidenceFilter, minEdge, tier = 'free' }: Props) {
  const navigate = useNavigate();
  const [sortKey, setSortKey] = useState<SortKey>("confidence");
  const [sortAsc, setSortAsc] = useState(false);
  const [evMode, setEvMode] = useState(false);
  const [oddsFormat, setOddsFormat] = useState<"american" | "decimal">("american");
  const isMobile = typeof navigator !== "undefined" && typeof window !== "undefined" && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || window.innerWidth < 768);

  // For Pro tier: filter out all but the first high-confidence bet
  let visibleRows = rows;
  if (tier === 'pro') {
    let highCount = 0;
    visibleRows = rows.filter((r) => {
      if (r.confidence === 'high') {
        highCount++;
        return highCount <= 1;
      }
      return true;
    });
  }

  const filtered = visibleRows.filter((r) => {
    if (statFilter && r.stat !== statFilter) return false;
    if (confidenceFilter && r.confidence !== confidenceFilter) return false;
    if (Math.abs(r.edge) < minEdge) return false;
    return true;
  });

  // When evMode turns on, auto-sort by EV
  const effectiveSortKey = evMode && sortKey === "confidence" ? "ev" : sortKey;

  const sorted = [...filtered].sort((a, b) => {
    let cmp = 0;
    switch (effectiveSortKey) {
      case "edge": cmp = Math.abs(b.edge) - Math.abs(a.edge); break;
      case "overProb": cmp = Math.max(b.overProb, b.underProb) - Math.max(a.overProb, a.underProb); break;
      case "projected": cmp = b.projected - a.projected; break;
      case "confidence":
        cmp = confidenceOrder[b.confidence] - confidenceOrder[a.confidence];
        if (cmp === 0) cmp = Math.max(b.overProb, b.underProb) - Math.max(a.overProb, a.underProb);
        break;
      case "stat": cmp = a.stat.localeCompare(b.stat); break;
      case "player": cmp = a.playerName.localeCompare(b.playerName); break;
      case "ev": {
        const evA = calcEV(getModelProb(a), getDeviggedProb(a)) ?? -999;
        const evB = calcEV(getModelProb(b), getDeviggedProb(b)) ?? -999;
        cmp = evB - evA;
        break;
      }
    }
    return sortAsc ? -cmp : cmp;
  });

  const rowsToRender = tier === 'free' && isMobile ? sorted.slice(0, FREE_MOBILE_ROW_LIMIT) : sorted;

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
    return (
      <div className="text-center py-10 text-text3">
        No bets match your filters.
      </div>
    );
  }

  // Show upgrade prompt for Pro users near the high confidence section
  const showProUpgrade = tier === 'pro' && rows.some(r => r.confidence === 'high');

  return (
    <div className="space-y-3">
      {/* +EV Mode toggle */}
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

      {showProUpgrade && (
        <div className="bg-card border border-primary/30 rounded-2xl p-4 flex items-center justify-between">
          <span className="text-sm text-text2">
            Only showing your top High Confidence bet.
          </span>
          <button
            onClick={() => navigate('/pricing')}
            className="text-sm font-semibold text-primary hover:underline"
          >
            Upgrade to see all High Confidence Bets →
          </button>
        </div>
      )}

      <div className="bg-card border border-border rounded-2xl overflow-hidden relative">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                <SortHeader label="Player" sk="player" />
                <TableHead className="whitespace-nowrap">Game</TableHead>
                <SortHeader label="Stat" sk="stat" />
                <TableHead className="text-right whitespace-nowrap">Line</TableHead>
                <SortHeader label="Proj." sk="projected" />
                <SortHeader label="Edge" sk="edge" />
                <SortHeader label="Prob" sk="overProb" />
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
              {rowsToRender.map((row, i) => {
                const isOver = row.direction === "OVER";
                const isLocked = tier === 'free' && i > 0;

                const modelProb = getModelProb(row);
                const pickOdds = getPickOdds(row);
                const deviggedProb = getDeviggedProb(row);
                const ev = calcEV(modelProb, deviggedProb);
                const bookImplied = deviggedProb;

                const fairOddsDisplay = oddsFormat === "american"
                  ? formatAmerican(probToAmerican(modelProb))
                  : formatDecimal(probToDecimal(modelProb));

                const bookOddsDisplay = pickOdds != null
                  ? (oddsFormat === "american" ? formatAmerican(pickOdds) : formatDecimal(americanToDecimal(pickOdds)))
                  : "—";

                const handleRowClick = () => {
                  if (isLocked) { navigate('/pricing'); return; }
                  const params = new URLSearchParams({
                    player: row.playerName,
                    opponent: row.opponent,
                    stat: row.stat,
                    line: String(row.line),
                  });
                  if (row.spread != null) params.set("spread", String(row.spread));
                  if (row.total != null) params.set("total", String(row.total));
                  navigate(`/?${params.toString()}`);
                };

                return (
                  <TableRow
                    key={`${row.apiName}-${row.stat}-${i}`}
                    className={`border-border cursor-pointer ${isLocked ? 'relative' : 'hover:bg-secondary/50'}`}
                    onClick={handleRowClick}
                  >
                    <TableCell className={`font-medium ${isLocked ? 'blur-[5px] select-none' : ''}`}>{row.playerName}</TableCell>
                    <TableCell className={`text-text3 text-xs whitespace-nowrap ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                      {row.game}<br /><span className="text-text3/60">{row.gameDate}</span>
                    </TableCell>
                    <TableCell className={isLocked ? 'blur-[5px] select-none' : ''}>
                      <span className="text-xs bg-secondary px-2 py-0.5 rounded">{STAT_LABELS[row.stat] || row.stat}</span>
                    </TableCell>
                    <TableCell className={`text-right tabular-nums ${isLocked ? 'blur-[5px] select-none' : ''}`}>{row.line}</TableCell>
                    <TableCell className={`text-right tabular-nums font-medium ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                      {row.projected.toFixed(1)}
                    </TableCell>
                    <TableCell className={`text-right tabular-nums font-semibold ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                      <span className={isOver ? "text-nba-green" : "text-nba-red"}>
                        {row.edge > 0 ? "+" : ""}{row.edge.toFixed(1)}
                      </span>
                    </TableCell>
                    <TableCell className={`text-right tabular-nums ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                      {(Math.max(row.overProb, row.underProb) * 100).toFixed(0)}%
                    </TableCell>
                    {evMode && (
                      <>
                        <TableCell className={`text-right tabular-nums text-xs ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                          {fairOddsDisplay}
                        </TableCell>
                        <TableCell className={`text-right tabular-nums text-xs ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                          {bookOddsDisplay}
                        </TableCell>
                        <TableCell className={`text-right tabular-nums text-xs ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                          {bookImplied != null ? `${(bookImplied * 100).toFixed(1)}%` : "—"}
                        </TableCell>
                        <TableCell className={`text-right tabular-nums font-semibold ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                          {ev != null ? (
                            <span className={ev > 0 ? "text-nba-green" : "text-nba-red"}>
                              {ev > 0 ? "+" : ""}{ev.toFixed(1)}%
                            </span>
                          ) : "—"}
                        </TableCell>
                      </>
                    )}
                    <TableCell className={isLocked ? 'blur-[5px] select-none' : ''}>
                      <Badge className={
                        row.confidence === "high"
                          ? "bg-nba-green/20 text-nba-green border-nba-green/30"
                          : row.confidence === "medium"
                          ? "bg-nba-yellow/20 text-nba-yellow border-nba-yellow/30"
                          : "bg-muted text-text3 border-border"
                      }>
                        {row.confidence}
                      </Badge>
                    </TableCell>
                    <TableCell className={isLocked ? 'blur-[5px] select-none' : ''}>
                      <span className={`font-bold text-sm ${isOver ? "text-nba-green" : "text-nba-red"}`}>
                        {row.direction}
                      </span>
                    </TableCell>
                    {isLocked && (
                      <td className="absolute inset-0 z-10 flex items-center justify-center bg-card/60 backdrop-blur-[1px]">
                        <span className="flex items-center gap-1.5 text-xs font-medium text-text3">
                          <Lock size={12} /> Upgrade to unlock
                        </span>
                      </td>
                    )}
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
