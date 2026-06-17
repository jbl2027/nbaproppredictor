import { useMemo, useState } from "react";
import { useMLBParlayRows, type ParlayRow } from "@/hooks/useMLBParlayRows";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Plus, X, Trash2, ChevronDown } from "lucide-react";

function americanToDecimal(odds: number): number {
  if (odds === 0) return 0;
  return odds < 0 ? 1 + 100 / Math.abs(odds) : 1 + odds / 100;
}
function decimalToAmerican(dec: number): number {
  if (dec <= 1) return 0;
  return dec >= 2 ? Math.round((dec - 1) * 100) : -Math.round(100 / (dec - 1));
}
function formatAmerican(odds: number | null): string {
  if (odds == null || odds === 0) return "—";
  return odds > 0 ? `+${odds}` : `${odds}`;
}

const BOOK_NAMES: Record<string, string> = {
  draftkings: "DraftKings",
  fanduel: "FanDuel",
  betmgm: "BetMGM",
  caesars: "Caesars",
  betrivers: "BetRivers",
  pointsbetus: "PointsBet",
  williamhill_us: "Caesars",
  bovada: "Bovada",
  betonlineag: "BetOnline",
  fanatics: "Fanatics",
  wynnbet: "WynnBET",
};
const bookDisplayName = (key: string | null): string =>
  key ? (BOOK_NAMES[key] || key) : "";

type SortKey = "projected" | "hitProb" | "ev" | "marketEv" | "edge" | "odds" | "implied" | "bestOdds" | "l10" | "l5" | "grade";

const evClass = (ev: number | null) =>
  ev == null ? "text-text3" : ev >= 5 ? "text-nba-green" : ev > 0 ? "text-nba-yellow" : "text-nba-red";

const GRADE_ORDER: Record<string, number> = { "A+": 8, A: 7, "B+": 6, B: 5, "C+": 4, C: 3, D: 2, F: 1, "—": 0 };

const oppXbaClass = (v: number | null) =>
  v == null ? "text-text3" : v >= 0.270 ? "text-nba-green" : v >= 0.250 ? "text-nba-yellow" : "text-nba-red";
const oppKClass = (v: number | null) =>
  v == null ? "text-text3" : v <= 0.18 ? "text-nba-green" : v <= 0.25 ? "text-nba-yellow" : "text-nba-red";

const fmt3 = (v: number | null) => (v == null ? "—" : v.toFixed(3).replace(/^0/, ""));

const gradePillClass = (g: string) => {
  if (g === "A+" || g === "A") return "bg-nba-green/15 text-nba-green";
  if (g === "B+" || g === "B") return "bg-primary/15 text-primary";
  if (g === "C+" || g === "C") return "bg-nba-yellow/15 text-nba-yellow";
  if (g === "D" || g === "F") return "bg-nba-red/15 text-nba-red";
  return "bg-secondary text-text3";
};

export default function MLBParlayBuilderContent() {
  const { rows, isLoading, error, oddsUpdatedAt } = useMLBParlayRows(true);
  const [sortKey, setSortKey] = useState<SortKey>("projected");
  const [sortAsc, setSortAsc] = useState(false);
  const [evOnly, setEvOnly] = useState(false);
  const [slipIds, setSlipIds] = useState<string[]>([]);

  const rowId = (r: ParlayRow) => `${r.apiName}|${r.game}`;

  const filtered = useMemo(() => {
    let r = rows;
    if (evOnly) r = r.filter(x => x.ev != null && x.ev > 0);
    return r;
  }, [rows, evOnly]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "projected": cmp = b.projected - a.projected; break;
        case "hitProb": cmp = b.hitProb - a.hitProb; break;
        case "ev": cmp = (b.ev ?? -999) - (a.ev ?? -999); break;
        case "marketEv": cmp = (b.marketEv ?? -999) - (a.marketEv ?? -999); break;
        case "edge": cmp = (b.edgePct ?? -999) - (a.edgePct ?? -999); break;
        case "implied": cmp = (b.marketConsensusProb ?? b.impliedProb ?? -999) - (a.marketConsensusProb ?? a.impliedProb ?? -999); break;
        case "odds": cmp = (b.overOdds ?? -99999) - (a.overOdds ?? -99999); break;
        case "bestOdds": cmp = (b.bestOverOdds ?? -99999) - (a.bestOverOdds ?? -99999); break;
        case "l10": cmp = b.l10 - a.l10; break;
        case "l5": cmp = b.l5 - a.l5; break;
        case "grade": cmp = (GRADE_ORDER[b.propGrade] ?? 0) - (GRADE_ORDER[a.propGrade] ?? 0); break;
      }
      return sortAsc ? -cmp : cmp;
    });
    return arr;
  }, [filtered, sortKey, sortAsc]);

  const slip = useMemo(() => {
    const byId = new Map(rows.map(r => [rowId(r), r] as const));
    return slipIds.map(id => byId.get(id)).filter((r): r is ParlayRow => !!r && r.overOdds != null);
  }, [slipIds, rows]);

  const parlay = useMemo(() => {
    if (slip.length === 0) return null;
    let modelProb = 1;
    let impliedProb = 1;
    let decimal = 1;
    let hasImplied = true;
    for (const leg of slip) {
      modelProb *= leg.hitProb;
      decimal *= americanToDecimal(leg.overOdds!);
      if (leg.impliedProb != null) impliedProb *= leg.impliedProb;
      else hasImplied = false;
    }
    const ev = (modelProb * decimal - 1) * 100;
    return {
      modelProb,
      impliedProb: hasImplied ? impliedProb : null,
      decimal,
      american: decimalToAmerican(decimal),
      ev,
      legs: slip.length,
    };
  }, [slip]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(false); }
  };

  const toggleSlip = (r: ParlayRow) => {
    const id = rowId(r);
    setSlipIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const SortHeader = ({ label, sk, className, title }: { label: string; sk: SortKey; className?: string; title?: string }) => (
    <TableHead
      title={title}
      className={`cursor-pointer select-none hover:text-foreground transition-colors whitespace-nowrap ${className || ""}`}
      onClick={() => handleSort(sk)}
    >
      {label} {sortKey === sk ? (sortAsc ? "↑" : "↓") : ""}
    </TableHead>
  );

  if (isLoading) return <div className="text-center py-12 text-text3">Loading 1+ hit cheatsheet…</div>;
  if (error) return <div className="text-center py-12 text-nba-red">Failed to load props.</div>;
  if (rows.length === 0) return <div className="text-center py-12 text-text3">No batter hit props available right now.</div>;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5">
      {/* ── Cheatsheet ── */}
      <div className="space-y-3">
        <div className="bg-card border border-border rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">1+ Hit Cheatsheet</h3>
              <p className="text-xs text-text3 mt-0.5">
                Every batter set to <span className="font-mono">1+ hit (Over 0.5)</span>, ranked by hit projection.
                {oddsUpdatedAt && (
                  <> · 1.5-line odds updated {new Date(oddsUpdatedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</>
                )}
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs text-text2 cursor-pointer">
              +EV only
              <Switch checked={evOnly} onCheckedChange={setEvOnly} />
            </label>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <Table className="text-xs [&_th]:h-auto [&_th]:px-2 [&_th]:py-2 [&_td]:px-2 [&_td]:py-1.5">
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="whitespace-nowrap">Batter</TableHead>
                  <TableHead className="whitespace-nowrap">Game</TableHead>
                  <SortHeader label="Proj. H" sk="projected" className="text-right" />
                  <SortHeader label="1+ Hit %" sk="hitProb" className="text-right" />
                  <SortHeader label="Odds" sk="odds" className="text-right" title="Consensus (average) 1+ hit price across all available US books." />
                  <SortHeader label="Market %" sk="implied" className="text-right" title="Consensus fair probability, de-vigged across available US books." />
                  <SortHeader label="Edge%" sk="edge" className="text-right" />
                  <SortHeader label="Model EV" sk="ev" className="text-right" />
                  <SortHeader label="Market EV" sk="marketEv" className="text-right" title="EV of the best available price vs the market consensus (line-shopping edge, independent of the model)." />
                  <SortHeader label="Best Odds" sk="bestOdds" className="text-right" title="Best available 1+ hit price across US books. Click a row's value to compare every book." />
                  <SortHeader label="L10" sk="l10" className="text-right" />
                  <SortHeader label="L5" sk="l5" className="text-right" />
                  <TableHead className="text-right whitespace-nowrap">Opp xBA</TableHead>
                  <TableHead className="text-right whitespace-nowrap">Opp K%</TableHead>
                  <SortHeader label="Grade" sk="grade" className="text-right" />
                  <TableHead className="text-center whitespace-nowrap">Slip</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((r) => {
                  const id = rowId(r);
                  const inSlip = slipIds.includes(id);
                  return (
                    <TableRow key={id} className="border-border hover:bg-secondary/50">
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-1.5">
                          <span>{r.batterName}</span>
                          {r.usedLineup && <span title="Confirmed lineup used" className="inline-block w-1.5 h-1.5 rounded-full bg-nba-green" />}
                          {r.platoonUsed && <span title="Platoon splits applied" className="text-[9px] font-bold text-primary uppercase tracking-wider">L/R</span>}
                          {r.lineupSlot && <span className="text-[10px] text-text3">#{r.lineupSlot}</span>}
                        </div>
                        {r.oppPitcher && (
                          <div className="text-[10px] text-text3 mt-0.5">
                            vs {r.oppPitcher}{r.oppPitcherHand && ` (${r.oppPitcherHand}HP)`}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-text3 text-xs whitespace-nowrap">
                        {r.game}<br /><span className="text-text3/60">{r.gameDate}</span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-medium">{r.projected.toFixed(2)}</TableCell>
                      <TableCell className="text-right tabular-nums font-semibold">{(r.hitProb * 100).toFixed(0)}%</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {formatAmerican(r.overOdds)}
                        {r.oddsSource === "alt" && r.overOdds != null && (
                          <span title="Pulled 1+ hit (Over 0.5) odds for this 1.5-line player" className="ml-1 text-[8px] font-mono text-accent">ALT</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-text2">
                        {r.impliedProb != null ? `${(r.impliedProb * 100).toFixed(0)}%` : "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {r.edgePct != null ? (
                          <span className={evClass(r.edgePct)}>{r.edgePct > 0 ? "+" : ""}{r.edgePct.toFixed(1)}</span>
                        ) : "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-semibold text-xs">
                        {r.ev != null ? (
                          <span className={evClass(r.ev)}>{r.ev > 0 ? "+" : ""}{r.ev.toFixed(1)}%</span>
                        ) : "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-semibold text-xs">
                        {r.marketEv != null ? (
                          <span className={evClass(r.marketEv)}>{r.marketEv > 0 ? "+" : ""}{r.marketEv.toFixed(1)}%</span>
                        ) : "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {r.bestOverOdds != null ? (
                          r.bookOdds && r.bookOdds.length > 1 ? (
                            <Popover>
                              <PopoverTrigger asChild>
                                <button className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-md px-1 py-0.5 hover:bg-secondary transition-colors cursor-pointer">
                                  <span className="font-medium text-nba-green">{formatAmerican(r.bestOverOdds)}</span>
                                  {r.bestOverBook && <span className="text-text3">{bookDisplayName(r.bestOverBook)}</span>}
                                  <ChevronDown size={11} className="text-text3" />
                                </button>
                              </PopoverTrigger>
                              <PopoverContent align="end" className="w-48 p-2">
                                <div className="text-[10px] uppercase tracking-wider text-text3 px-1 pb-1.5">All books · 1+ hit</div>
                                <div className="space-y-0.5">
                                  {r.bookOdds.map((b, i) => (
                                    <div
                                      key={b.book}
                                      className={`flex items-center justify-between rounded px-2 py-1 text-xs ${i === 0 ? "bg-nba-green/10" : ""}`}
                                    >
                                      <span className="text-text2">{bookDisplayName(b.book)}</span>
                                      <span className={`tabular-nums font-medium ${i === 0 ? "text-nba-green" : "text-foreground"}`}>
                                        {formatAmerican(b.odds)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </PopoverContent>
                            </Popover>
                          ) : (
                            <span className="whitespace-nowrap">
                              {formatAmerican(r.bestOverOdds)}
                              {r.bestOverBook && <span className="ml-1 text-text3">{bookDisplayName(r.bestOverBook)}</span>}
                            </span>
                          )
                        ) : "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs">{r.l10}/10</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">{r.l5}/5</TableCell>
                      <TableCell className={`text-right tabular-nums text-xs ${oppXbaClass(r.oppXBA)}`}>{fmt3(r.oppXBA)}</TableCell>
                      <TableCell className={`text-right tabular-nums text-xs ${oppKClass(r.oppK)}`}>{r.oppK != null ? `${(r.oppK * 100).toFixed(0)}%` : "—"}</TableCell>
                      <TableCell className="text-right">
                        <span className={`inline-block px-2 py-0.5 rounded-md text-xs font-bold ${gradePillClass(r.propGrade)}`}>{r.propGrade}</span>
                      </TableCell>
                      <TableCell className="text-center">
                        <button
                          onClick={() => toggleSlip(r)}
                          disabled={r.overOdds == null}
                          title={r.overOdds == null ? "No 1+ hit odds available" : inSlip ? "Remove from slip" : "Add to slip"}
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border transition-colors ${
                            r.overOdds == null
                              ? "border-border text-text3/40 cursor-not-allowed"
                              : inSlip
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border text-text2 hover:border-primary hover:text-primary"
                          }`}
                        >
                          {inSlip ? <X size={14} /> : <Plus size={14} />}
                        </button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      {/* ── Parlay Slip ── */}
      <div className="lg:sticky lg:top-4 h-fit">
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-border">
            <h3 className="text-sm font-semibold">Parlay Slip {slip.length > 0 && <span className="text-text3 font-normal">({slip.length})</span>}</h3>
            {slip.length > 0 && (
              <button onClick={() => setSlipIds([])} className="text-text3 hover:text-nba-red transition-colors" title="Clear slip">
                <Trash2 size={15} />
              </button>
            )}
          </div>

          {slip.length === 0 ? (
            <div className="p-6 text-center text-xs text-text3">
              Add batters with the <Plus size={11} className="inline" /> button to build a 1+ hit parlay.
            </div>
          ) : (
            <>
              <div className="divide-y divide-border max-h-[360px] overflow-y-auto">
                {slip.map((leg) => (
                  <div key={rowId(leg)} className="flex items-center justify-between gap-2 p-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{leg.batterName}</div>
                      <div className="text-[10px] text-text3">
                        1+ Hit · {(leg.hitProb * 100).toFixed(0)}% · {formatAmerican(leg.overOdds)}
                      </div>
                    </div>
                    <button onClick={() => toggleSlip(leg)} className="text-text3 hover:text-nba-red transition-colors shrink-0">
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>

              {parlay && (
                <div className="p-4 border-t border-border space-y-2 bg-secondary/30">
                  <div className="flex justify-between text-xs">
                    <span className="text-text3">Combined Odds</span>
                    <span className="font-mono font-semibold">{formatAmerican(parlay.american)} <span className="text-text3">({parlay.decimal.toFixed(2)})</span></span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-text3">Model Win Prob</span>
                    <span className="font-semibold tabular-nums">{(parlay.modelProb * 100).toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-text3">Fair (devig) Prob</span>
                    <span className="tabular-nums">{parlay.impliedProb != null ? `${(parlay.impliedProb * 100).toFixed(1)}%` : "—"}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm pt-2 border-t border-border">
                    <span className="font-semibold">Parlay EV</span>
                    <span className={`font-bold tabular-nums ${evClass(parlay.ev)}`}>{parlay.ev > 0 ? "+" : ""}{parlay.ev.toFixed(1)}%</span>
                  </div>
                  <p className="text-[10px] text-text3 pt-1">
                    EV = model win probability × payout − 1. Positive means the parlay is a long-term value play by the model.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
