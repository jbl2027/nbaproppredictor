import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { analyse, pct } from "@/lib/worldcup/engine";
import type { WorldCupFixture, TeamRating, ModelConstants, MatchOdds, MatchAnalysis, MarketCell } from "@/lib/worldcup/types";
import { Heatmap } from "./Heatmap";
import { GoalDist } from "./GoalDist";

export interface WorldCupRow {
  fixture: WorldCupFixture;
  eventId: string | null;
  odds: MatchOdds | null;
  hostOverride: boolean;
}

interface WorldCupTabProps {
  rows: WorldCupRow[];
  ratings: Record<string, TeamRating>;
  consts: ModelConstants;
  oddsConnected: boolean;
}

type SortKey = "match" | "model1x2" | "modelou" | "modelbtts" | "best";

const GRID_COLS = "minmax(150px,1.6fr) repeat(9, minmax(64px,1fr)) 40px";

function fmtDate(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, day || 1);
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function odds(n: number | null | undefined) {
  return n != null ? n.toFixed(2) : null;
}

function Ph() {
  return <span className="text-text3 border-b border-dashed border-text3">—</span>;
}

// Market odds cell (decimal) or placeholder.
function MktCell({ value }: { value: number | null }) {
  const v = odds(value);
  return v ? <span className="text-[13px] text-muted-foreground">{v}</span> : <Ph />;
}

// Edge cell: model% - implied%, green positive / red negative.
function EdgeCell({ cell }: { cell: MarketCell }) {
  if (cell.edge == null) return <Ph />;
  const pos = cell.edge >= 0;
  return (
    <span
      className="text-[13px] font-semibold"
      style={{ color: pos ? "hsl(var(--nba-green))" : "hsl(var(--muted-foreground))" }}
    >
      {pos ? "+" : ""}{cell.edge.toFixed(1)}%
    </span>
  );
}

function HeaderCell({
  label, sortKey, active, dir, onSort, align = "center",
}: {
  label: string; sortKey?: SortKey; active: boolean; dir: "asc" | "desc";
  onSort: (k: SortKey) => void; align?: "left" | "center";
}) {
  const clickable = !!sortKey;
  return (
    <button
      type="button"
      disabled={!clickable}
      onClick={() => sortKey && onSort(sortKey)}
      className={`px-2 py-3.5 text-[11px] font-semibold uppercase tracking-wider transition-colors ${
        align === "left" ? "text-left" : "text-center"
      } ${clickable ? "cursor-pointer hover:text-foreground" : "cursor-default"} ${
        active ? "text-foreground" : "text-muted-foreground"
      }`}
    >
      {label}{active && <span className="ml-1">{dir === "asc" ? "▲" : "▼"}</span>}
    </button>
  );
}

function MatchBox({ a, expanded, onToggle }: { a: MatchAnalysis; expanded: boolean; onToggle: () => void }) {
  const { fixture: fx, r, o1x2, ou, btts, best } = a;
  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <div
        onClick={onToggle}
        className="grid items-center cursor-pointer hover:bg-secondary/40 transition-colors"
        style={{ gridTemplateColumns: GRID_COLS }}
      >
        {/* Match */}
        <div className="px-3 py-4">
          <div className="text-[11px] text-accent tracking-wide uppercase">
            {fmtDate(fx.date)}{a.host && <span className="ml-1 text-text3">· host</span>}
          </div>
          <div className="text-[15px] font-bold text-foreground leading-tight">{fx.home}</div>
          <div className="text-[15px] font-bold text-foreground leading-tight">{fx.away}</div>
          <div className="text-[11px] text-muted-foreground mt-0.5">{fx.venue_country}</div>
        </div>
        {/* 1X2 */}
        <div className="px-2 py-4 text-center"><MktCell value={o1x2.odds} /></div>
        <div className="px-2 py-4 text-center">
          <div className="text-[14px] text-foreground">{o1x2.label}</div>
          <div className="text-[13px] font-bold text-foreground">{pct(o1x2.p)}</div>
        </div>
        <div className="px-2 py-4 text-center"><EdgeCell cell={o1x2} /></div>
        {/* O/U */}
        <div className="px-2 py-4 text-center"><MktCell value={ou.odds} /></div>
        <div className="px-2 py-4 text-center">
          <div className="text-[14px] text-foreground">{ou.label}</div>
          <div className="text-[13px] font-bold text-foreground">{pct(ou.p)}</div>
        </div>
        <div className="px-2 py-4 text-center"><EdgeCell cell={ou} /></div>
        {/* BTTS */}
        <div className="px-2 py-4 text-center"><MktCell value={btts.odds} /></div>
        <div className="px-2 py-4 text-center">
          <div className="text-[14px] text-foreground">{btts.label}</div>
          <div className="text-[13px] font-bold text-foreground">{pct(btts.p)}</div>
        </div>
        {/* Best Pick */}
        <div className="px-2 py-4 text-center">
          {best ? (
            <>
              <div className="text-[14px] font-bold text-foreground">{best.name}</div>
              <div className="text-[12px]" style={{ color: "hsl(var(--nba-green))" }}>
                +{best.edge.toFixed(1)}% edge
              </div>
            </>
          ) : (
            <div className="text-[12px] text-text3">no qualifying edge</div>
          )}
        </div>
        {/* expand control */}
        <div className="px-2 py-4 flex items-center justify-center text-muted-foreground">
          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </div>
      </div>

      {expanded && (
        <div className="border-t border-border px-8 pt-5 pb-6 bg-background/40">
          <div className="text-[12px] text-muted-foreground mb-4">
            Model expected goals:{" "}
            <b className="text-foreground">{fx.home} {r.xgH.toFixed(2)}</b>
            {"  —  "}
            <b className="text-foreground">{fx.away} {r.xgA.toFixed(2)}</b>
            {"   ·   "}1X2: {fx.home} {pct(r.homeWin)} / Draw {pct(r.draw)} / {fx.away} {pct(r.awayWin)}
          </div>
          <div className="flex gap-12 flex-wrap">
            <Heatmap grid={r.grid} home={fx.home} away={fx.away} />
            <GoalDist dist={r.goalDist} />
          </div>
        </div>
      )}
    </div>
  );
}

export function WorldCupTab({ rows, ratings, consts, oddsConnected }: WorldCupTabProps) {
  const [open, setOpen] = useState<number | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("match");
  const [dir, setDir] = useState<"asc" | "desc">("asc");

  const analyses = useMemo(() => {
    return rows
      .map((row) => analyse(row.fixture, ratings, consts, row.odds, row.hostOverride, row.eventId))
      .filter((a): a is MatchAnalysis => a !== null);
  }, [rows, ratings, consts]);

  const sorted = useMemo(() => {
    const arr = [...analyses];
    const mult = dir === "asc" ? 1 : -1;
    arr.sort((a, b) => {
      switch (sortKey) {
        case "match":
          return mult * (a.fixture.date.localeCompare(b.fixture.date) ||
            a.fixture.home.localeCompare(b.fixture.home));
        case "model1x2": return mult * (a.o1x2.p - b.o1x2.p);
        case "modelou": return mult * (a.ou.p - b.ou.p);
        case "modelbtts": return mult * (a.btts.p - b.btts.p);
        case "best": return mult * ((a.best?.edge ?? -999) - (b.best?.edge ?? -999));
        default: return 0;
      }
    });
    return arr;
  }, [analyses, sortKey, dir]);

  const handleSort = (k: SortKey) => {
    if (k === sortKey) setDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(k); setDir(k === "match" ? "asc" : "desc"); }
  };

  const skipped = rows.length - analyses.length;

  if (analyses.length === 0) {
    return (
      <div className="bg-card border border-border rounded-xl p-8 text-center">
        <div className="text-3xl mb-3">⚽</div>
        <p className="text-sm text-muted-foreground">
          No matches can be modeled yet — upload team ratings in the Admin tab.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-start mb-5 flex-wrap gap-3">
        <div>
          <h2 className="text-foreground text-2xl font-semibold mb-1">World Cup 2026</h2>
          <div className="text-muted-foreground text-[13px]">
            {analyses.length} matches · Sorted by kickoff
            {skipped > 0 && <span className="text-text3"> · {skipped} hidden (no ratings)</span>}
          </div>
        </div>
        <div
          className="text-[12px] px-3 py-1.5 rounded-md border"
          style={{
            background: "hsl(var(--card))",
            borderColor: "hsl(var(--border))",
            color: oddsConnected ? "hsl(var(--nba-green))" : "hsl(var(--muted-foreground))",
          }}
        >
          {oddsConnected ? "Odds: live" : "Odds: not connected"}
        </div>
      </div>

      {/* sortable header row */}
      <div className="grid bg-card border border-border rounded-xl mb-3" style={{ gridTemplateColumns: GRID_COLS }}>
        <HeaderCell label="Match" sortKey="match" active={sortKey === "match"} dir={dir} onSort={handleSort} align="left" />
        <HeaderCell label="Mkt 1X2" active={false} dir={dir} onSort={handleSort} />
        <HeaderCell label="Model 1X2" sortKey="model1x2" active={sortKey === "model1x2"} dir={dir} onSort={handleSort} />
        <HeaderCell label="Edge" active={false} dir={dir} onSort={handleSort} />
        <HeaderCell label="Mkt O/U" active={false} dir={dir} onSort={handleSort} />
        <HeaderCell label="Model O/U" sortKey="modelou" active={sortKey === "modelou"} dir={dir} onSort={handleSort} />
        <HeaderCell label="Edge" active={false} dir={dir} onSort={handleSort} />
        <HeaderCell label="Mkt BTTS" active={false} dir={dir} onSort={handleSort} />
        <HeaderCell label="Model BTTS" sortKey="modelbtts" active={sortKey === "modelbtts"} dir={dir} onSort={handleSort} />
        <HeaderCell label="Best Pick" sortKey="best" active={sortKey === "best"} dir={dir} onSort={handleSort} />
        <div />
      </div>

      <div className="flex flex-col gap-2.5">
        {sorted.map((a, i) => (
          <MatchBox
            key={`${a.fixture.date}-${a.fixture.home}-${a.fixture.away}`}
            a={a}
            expanded={open === i}
            onToggle={() => setOpen(open === i ? null : i)}
          />
        ))}
      </div>

      <div className="text-text3 text-[11px] mt-4 leading-relaxed">
        Model percentages run on the Dixon-Coles engine over uploaded team ratings.
        Market odds, edge (model % − implied %), and the best-pick gate use live odds refreshed daily.
        Click any row for the scoreline heatmap and total-goals distribution.
      </div>
    </div>
  );
}
