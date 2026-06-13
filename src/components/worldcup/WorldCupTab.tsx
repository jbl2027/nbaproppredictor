import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronRight } from "lucide-react";
import { analyse, pct } from "@/lib/worldcup/engine";
import type { WorldCupFixture, TeamRating, ModelConstants, MatchOdds, MatchAnalysis, MarketCell } from "@/lib/worldcup/types";
import { getFlagUrl } from "@/lib/worldcup/countryFlags";
import { Heatmap } from "./Heatmap";
import { GoalDist } from "./GoalDist";
import { BracketSimulator } from "./BracketSimulator";
import { PremiumGate } from "@/components/ncaab/PremiumGate";
import { useSubscription } from "@/hooks/useSubscription";

const BLUR = "blur-[6px] select-none";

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
type OddsFormat = "american" | "decimal";

const GRID_COLS = "minmax(150px,1.5fr) repeat(10, minmax(58px,1fr)) 40px";

function fmtDate(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, day || 1);
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// Format decimal odds into the requested display format.
function fmtOdds(dec: number | null | undefined, format: OddsFormat): string | null {
  if (dec == null || dec <= 1) return null;
  if (format === "decimal") return dec.toFixed(2);
  if (dec >= 2) return "+" + Math.round((dec - 1) * 100);
  return "" + Math.round(-100 / (dec - 1));
}

// max model probability across a market's outcomes (used for sorting)
function topP(cells: MarketCell[]) {
  return cells.reduce((m, c) => Math.max(m, c.p), 0);
}

function Ph() {
  return <span className="text-text3 border-b border-dashed border-text3">—</span>;
}

function FlagImg({ team, size = 18 }: { team: string; size?: number }) {
  const url = getFlagUrl(team);
  if (!url) return null;
  return (
    <img
      src={url}
      alt={`${team} flag`}
      width={size}
      height={size}
      className="inline-block rounded-sm object-cover shrink-0"
      style={{ width: size, height: size }}
      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
    />
  );
}

// Market odds cell (formatted) or placeholder.
function MktCell({ value, format }: { value: number | null; format: OddsFormat }) {
  const v = fmtOdds(value, format);
  return v ? <span className="text-[13px] text-muted-foreground tabular-nums">{v}</span> : <Ph />;
}

// Edge cell: model% - implied%, green positive / muted negative.
function EdgeCell({ cell, locked }: { cell: MarketCell; locked?: boolean }) {
  if (cell.edge == null) return <Ph />;
  const pos = cell.edge >= 0;
  return (
    <span
      className={`text-[13px] font-semibold tabular-nums ${locked ? BLUR : ""}`}
      style={{ color: pos ? "hsl(var(--nba-green))" : "hsl(var(--muted-foreground))" }}
    >
      {pos ? "+" : ""}{cell.edge.toFixed(1)}%
    </span>
  );
}

// A market group: three stacked sub-columns (Mkt odds | Model label+prob | Edge),
// one row per outcome, aligned across the columns.
function MarketGroup({ cells, format, locked }: { cells: MarketCell[]; format: OddsFormat; locked?: boolean }) {
  return (
    <>
      <div className="px-2 py-4 flex flex-col gap-2 items-center justify-center">
        {cells.map((c) => (
          <div key={c.label} className="h-[18px] flex items-center"><MktCell value={c.odds} format={format} /></div>
        ))}
      </div>
      <div className="px-2 py-4 flex flex-col gap-2 justify-center">
        {cells.map((c) => (
          <div key={c.label} className="h-[18px] flex items-center justify-between gap-1.5 text-[13px] leading-none">
            <span className="text-muted-foreground truncate">{c.label}</span>
            <span className={`font-bold text-foreground tabular-nums ${locked ? BLUR : ""}`}>{pct(c.p)}</span>
          </div>
        ))}
      </div>
      <div className="px-2 py-4 flex flex-col gap-2 items-center justify-center">
        {cells.map((c) => (
          <div key={c.label} className="h-[18px] flex items-center"><EdgeCell cell={c} locked={locked} /></div>
        ))}
      </div>
    </>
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

function MatchBox({ a, format, expanded, onToggle, locked }: { a: MatchAnalysis; format: OddsFormat; expanded: boolean; onToggle: () => void; locked?: boolean }) {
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
          <div className="text-[15px] font-bold text-foreground leading-tight flex items-center gap-1.5">
            <FlagImg team={fx.home} size={16} /> {fx.home}
          </div>
          <div className="text-[15px] font-bold text-foreground leading-tight flex items-center gap-1.5">
            <FlagImg team={fx.away} size={16} /> {fx.away}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">{fx.venue_country}</div>
        </div>

        {/* 1X2 */}
        <MarketGroup cells={o1x2} format={format} locked={locked} />
        {/* O/U */}
        <MarketGroup cells={ou} format={format} locked={locked} />
        {/* BTTS */}
        <MarketGroup cells={btts} format={format} locked={locked} />

        {/* Biggest Edge */}
        <div className="px-2 py-4 text-center">
          {best ? (
            <>
              <div className={`text-[14px] font-bold text-foreground ${locked ? BLUR : ""}`}>{best.name}</div>
              <div className={`text-[12px] font-semibold ${locked ? BLUR : ""}`} style={{ color: best.edge >= 0 ? "hsl(var(--nba-green))" : "hsl(var(--muted-foreground))" }}>
                {best.edge >= 0 ? "+" : ""}{best.edge.toFixed(1)}% edge
              </div>
            </>
          ) : (
            <div className="text-[12px] text-text3">no odds</div>
          )}
        </div>
        {/* expand control */}
        <div className="px-2 py-4 flex items-center justify-center text-muted-foreground">
          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </div>
      </div>


      {expanded && (
        <div className="border-t border-border px-8 pt-5 pb-6 bg-background/40">
          <div className="flex gap-12 flex-wrap items-start">
            <Heatmap grid={r.grid} home={fx.home} away={fx.away} />
            <div className="flex-1 min-w-[260px] flex flex-col">
              <GoalDist dist={r.goalDist} height={236} />
            </div>
            <div className="min-w-[200px] flex flex-col justify-center gap-4">
              <div>
                <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">
                  Model expected goals
                </div>
                <div className={`text-2xl font-bold text-foreground leading-tight flex items-center gap-2 ${locked ? BLUR : ""}`}>
                  <FlagImg team={fx.home} size={22} /> {fx.home} {r.xgH.toFixed(2)}
                </div>
                <div className={`text-2xl font-bold text-foreground leading-tight flex items-center gap-2 ${locked ? BLUR : ""}`}>
                  <FlagImg team={fx.away} size={22} /> {fx.away} {r.xgA.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">
                  1X2 win probability
                </div>
                <div className={`text-[15px] text-foreground leading-relaxed ${locked ? BLUR : ""}`}>
                  <div className="flex items-center gap-1.5"><FlagImg team={fx.home} size={16} /> {fx.home} <b>{pct(r.homeWin)}</b></div>
                  <div>Draw <b>{pct(r.draw)}</b></div>
                  <div className="flex items-center gap-1.5"><FlagImg team={fx.away} size={16} /> {fx.away} <b>{pct(r.awayWin)}</b></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function WorldCupTab({ rows, ratings, consts, oddsConnected }: WorldCupTabProps) {
  const { tier } = useSubscription();
  const locked = tier !== "premium";
  const [mainTab, setMainTab] = useState<"table" | "bracket">("table");
  const [open, setOpen] = useState<number | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("match");
  const [dir, setDir] = useState<"asc" | "desc">("asc");
  const [format, setFormat] = useState<OddsFormat>("american");


  const analyses = useMemo(() => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    return rows
      .filter((row) => row.fixture.date >= todayStr)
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
        case "model1x2": return mult * (topP(a.o1x2) - topP(b.o1x2));
        case "modelou": return mult * (topP(a.ou) - topP(b.ou));
        case "modelbtts": return mult * (topP(a.btts) - topP(b.btts));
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

  const tabBar = (
    <div className="flex gap-1 bg-card border border-border rounded-xl p-1 mb-6 w-fit">
      {([["table", "Match Table"], ["bracket", "32 Team Bracket Simulator"]] as const).map(([id, label]) => (
        <button
          key={id}
          onClick={() => setMainTab(id)}
          className={`px-4 py-2 rounded-lg text-xs font-mono font-semibold uppercase tracking-wide transition-all border-none cursor-pointer ${
            mainTab === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground bg-transparent"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (mainTab === "bracket") {
    return (
      <div>
        {tabBar}
        {locked ? (
          <PremiumGate>
            <BracketSimulator ratings={ratings} consts={consts} />
          </PremiumGate>
        ) : (
          <BracketSimulator ratings={ratings} consts={consts} />
        )}
      </div>
    );
  }

  if (analyses.length === 0) {
    return (
      <div>
        {tabBar}
        <div className="bg-card border border-border rounded-xl p-8 text-center">
          <div className="text-3xl mb-3">⚽</div>
          <p className="text-sm text-muted-foreground">
            No matches can be modeled yet — upload team ratings in the Admin tab.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      {tabBar}
      <div className="flex justify-between items-start mb-5 flex-wrap gap-3">
        <div>
          <h2 className="text-foreground text-2xl font-semibold mb-1">World Cup 2026</h2>
          <div className="text-muted-foreground text-[13px]">
            {analyses.length} matches · Sorted by kickoff
            {skipped > 0 && <span className="text-text3"> · {skipped} hidden (no ratings)</span>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* odds format toggle */}
          <div className="flex rounded-md border border-border overflow-hidden text-[11px] font-semibold uppercase tracking-wider">
            {(["american", "decimal"] as OddsFormat[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                className={`px-3 py-1.5 transition-colors ${
                  format === f ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {f === "american" ? "American" : "Decimal"}
              </button>
            ))}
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
        <HeaderCell label="Edge" active={false} dir={dir} onSort={handleSort} />
        <HeaderCell label="Biggest Edge" sortKey="best" active={sortKey === "best"} dir={dir} onSort={handleSort} />
        <div />
      </div>

      {locked && (
        <div className="bg-card border border-border rounded-xl px-4 py-3 mb-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="text-[13px] text-muted-foreground">
            🔒 Model probabilities and edges are blurred. Unlock the full World Cup model with Premium.
          </div>
          <Link
            to="/pricing"
            className="px-5 py-2 rounded-lg font-mono text-xs font-bold tracking-wide bg-gradient-to-br from-accent to-primary text-primary-foreground shadow-lg hover:-translate-y-0.5 transition-all shrink-0"
          >
            UPGRADE TO PREMIUM
          </Link>
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        {sorted.map((a, i) => (
          <MatchBox
            key={`${a.fixture.date}-${a.fixture.home}-${a.fixture.away}`}
            a={a}
            format={format}
            expanded={open === i}
            onToggle={() => setOpen(open === i ? null : i)}
            locked={locked}
          />
        ))}
      </div>

      <div className="text-text3 text-[11px] mt-4 leading-relaxed">
        Model percentages run on the Dixon-Coles engine over uploaded team ratings.
        Each market shows all outcomes with market odds (American by default — toggle to decimal),
        model probability, and edge (model % − implied %). The biggest edge column picks the largest edge across all 7 outcomes. Odds are refreshed daily.
        Click any row for the scoreline heatmap and total-goals distribution.
      </div>
    </div>
  );
}
