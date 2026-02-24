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
}

type SortKey = "edge" | "overProb" | "projected" | "confidence" | "stat" | "player";

const confidenceOrder = { high: 3, medium: 2, low: 1 };

interface Props {
  rows: BestBetRow[];
  statFilter: string;
  confidenceFilter: string;
  minEdge: number;
  tier?: SubscriptionTier;
}

export function BestBetsTable({ rows, statFilter, confidenceFilter, minEdge, tier = 'free' }: Props) {
  const navigate = useNavigate();
  const [sortKey, setSortKey] = useState<SortKey>("confidence");
  const [sortAsc, setSortAsc] = useState(false);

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

  const sorted = [...filtered].sort((a, b) => {
    let cmp = 0;
    switch (sortKey) {
      case "edge": cmp = Math.abs(b.edge) - Math.abs(a.edge); break;
      case "overProb": cmp = Math.max(b.overProb, b.underProb) - Math.max(a.overProb, a.underProb); break;
      case "projected": cmp = b.projected - a.projected; break;
      case "confidence":
        cmp = confidenceOrder[b.confidence] - confidenceOrder[a.confidence];
        if (cmp === 0) cmp = Math.max(b.overProb, b.underProb) - Math.max(a.overProb, a.underProb);
        break;
      case "stat": cmp = a.stat.localeCompare(b.stat); break;
      case "player": cmp = a.playerName.localeCompare(b.playerName); break;
    }
    return sortAsc ? -cmp : cmp;
  });

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(false); }
  };

  const SortHeader = ({ label, sk }: { label: string; sk: SortKey }) => (
    <TableHead
      className="cursor-pointer select-none hover:text-foreground transition-colors whitespace-nowrap"
      onClick={() => handleSort(sk)}
    >
      {label} {sortKey === sk ? (sortAsc ? "↑" : "↓") : ""}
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
              <SortHeader label="Conf." sk="confidence" />
              <TableHead>Pick</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((row, i) => {
              const isOver = row.direction === "OVER";
              // Free tier: only first row is visible, rest are blurred
              const isLocked = tier === 'free' && i > 0;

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
                navigate(`/predictor?${params.toString()}`);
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
                    <td className="absolute inset-0 flex items-center justify-center bg-card/60 backdrop-blur-[1px]">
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
  );
}
