import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useGameData } from "@/hooks/useGameData";
import { useDailyProps } from "@/hooks/useDailyProps";
import { useInjuries } from "@/hooks/useInjuries";
import { useSeasonExclusions } from "@/hooks/useSeasonExclusions";
import { useDailyExclusions } from "@/hooks/useDailyExclusions";
import { useSubscription } from "@/hooks/useSubscription";
import { buildNameCache } from "@/lib/nameMatching";
import { runSimulation } from "@/lib/simulation";
import { BestBetsTable, type BestBetRow } from "@/components/BestBetsTable";
import { STAT_LABELS, type StatType } from "@/lib/types";
import { useAuth } from "@/hooks/useAuth";
import { downloadCsv } from "@/lib/csvExport";
import { Download } from "lucide-react";
import { MultiSelect } from "@/components/ui/multi-select";

const CSV_DOWNLOAD_EMAIL = "jiajakelasala@gmail.com";

function formatGameDate(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const gameDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((gameDay.getTime() - today.getTime()) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

const BestBetsContent = () => {
  const { data: gameData, isLoading: dataLoading } = useGameData();
  const { data: propsData, isLoading: propsLoading, error: propsError } = useDailyProps();
  const { injuries } = useInjuries();
  const { exclusions: seasonExclusions } = useSeasonExclusions();
  const { exclusions: dailyExclusions } = useDailyExclusions();
  const { tier } = useSubscription();
  const { user } = useAuth();
  const canDownloadCsv = user?.email?.toLowerCase() === CSV_DOWNLOAD_EMAIL;

  const [statFilter, setStatFilter] = useState("");
  const [confidenceFilter, setConfidenceFilter] = useState("");
  const [minEdge, setMinEdge] = useState(0);
  const [gameFilter, setGameFilter] = useState<string[]>([]);

  const isMobile = typeof navigator !== "undefined" && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || window.innerWidth < 768);

  const rows: BestBetRow[] = useMemo(() => {
    if (!gameData || !propsData?.props?.length) return [];

    const datasetNames = Object.keys(gameData.players);
    const apiNames = [...new Set(propsData.props.map((p) => p.player_name).filter(Boolean))] as string[];
    const nameCache = buildNameCache(apiNames, datasetNames);

    const results: BestBetRow[] = [];

    const maxProps = isMobile ? 75 : 200;
    const propsToProcess = propsData.props.slice(0, maxProps);
    const simIterations = isMobile ? 5000 : 10000;

    for (const prop of propsToProcess) {
      if (!prop.player_name || !prop.stat_type || prop.line == null) continue;
      const stat = prop.stat_type as StatType;
      if (!STAT_LABELS[stat]) continue;
      const matchedName = nameCache.get(prop.player_name);
      if (!matchedName) continue;
      const player = gameData.players[matchedName];
      if (!player) continue;
      const homeTeam = prop.home_team;
      const awayTeam = prop.away_team;
      const playerTeam = gameData.player_teams?.[matchedName];
      if (!playerTeam) continue;
      const playerIsHome = homeTeam.toLowerCase().includes(playerTeam.toLowerCase()) || playerTeam.toLowerCase().includes(homeTeam.toLowerCase());
      const playerIsAway = awayTeam.toLowerCase().includes(playerTeam.toLowerCase()) || playerTeam.toLowerCase().includes(awayTeam.toLowerCase());
      let opponent = "";
      if (playerIsHome) {
        opponent = gameData.teams.find(t => awayTeam.toLowerCase().includes(t.toLowerCase()) || t.toLowerCase().includes(awayTeam.toLowerCase())) || awayTeam;
      } else if (playerIsAway) {
        opponent = gameData.teams.find(t => homeTeam.toLowerCase().includes(t.toLowerCase()) || t.toLowerCase().includes(homeTeam.toLowerCase())) || homeTeam;
      } else continue;
      const playerSpread = prop.spread != null ? (playerIsAway ? -prop.spread : prop.spread) : undefined;

      try {
        const simResult = runSimulation(gameData, matchedName, opponent, stat, prop.line, playerSpread, prop.total ?? undefined, injuries, seasonExclusions, simIterations);
        if (simResult.overProb >= 0.90 || simResult.underProb >= 0.90) continue;
        results.push({
          playerName: matchedName, apiName: prop.player_name, game: `${awayTeam} @ ${homeTeam}`,
          gameDate: formatGameDate(prop.commence_time), stat, line: prop.line, projected: simResult.projected,
          edge: simResult.edge, edgePct: Math.abs(simResult.edge) / Math.max(prop.line, 1),
          overProb: simResult.overProb, underProb: simResult.underProb, confidence: simResult.confidence,
          direction: simResult.direction, spread: playerSpread ?? null, total: prop.total, opponent,
          overOdds: prop.over_odds, underOdds: prop.under_odds,
        });
      } catch { /* skip */ }
    }

    const dailyExcludedNames = new Set(dailyExclusions.map(e => e.player_name.toLowerCase()));
    const filtered = results.filter(r => !dailyExcludedNames.has(r.playerName.toLowerCase()));
    const confOrder = { high: 3, medium: 2, low: 1 };
    filtered.sort((a, b) => {
      const c = confOrder[b.confidence] - confOrder[a.confidence];
      if (c !== 0) return c;
      return Math.max(b.overProb, b.underProb) - Math.max(a.overProb, a.underProb);
    });
    return filtered;
  }, [gameData, propsData, injuries, seasonExclusions, dailyExclusions, isMobile]);

  const totalAvailableProps = propsData?.props?.length ?? 0;
  const isCapped = isMobile && totalAvailableProps > 75;

  const gameOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of rows) if (!seen.has(r.game)) seen.set(r.game, r.gameDate);
    return Array.from(seen.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [rows]);

  const tableRows = useMemo(
    () => (gameFilter.length > 0 ? rows.filter(r => gameFilter.includes(r.game)) : rows),
    [rows, gameFilter]
  );

  const isLoading = dataLoading || propsLoading;

  if (isLoading) {
    return (
      <div className="text-center text-text3 py-20">
        <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin mx-auto mb-2.5" />
        {propsLoading ? "Fetching prop lines..." : "Loading data..."}
      </div>
    );
  }

  if (propsError) {
    return (
      <div className="bg-card border border-border rounded-2xl p-10 text-center">
        <p className="text-nba-red mb-2">Failed to load prop lines</p>
        <p className="text-text3 text-sm">{(propsError as Error).message}</p>
      </div>
    );
  }

  if (!gameData) {
    return (
      <div className="bg-card border border-border rounded-2xl p-10 text-center">
        <p className="text-text2 mb-4">No game data available yet.</p>
        <Link to="/admin" className="text-primary hover:underline text-sm">Admin: Upload game data →</Link>
      </div>
    );
  }

  return (
    <>
      {tier !== 'free' && (
        <div className="bg-card border border-border rounded-2xl p-5 mb-5 hover:border-border2 transition-colors">
          <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-4">Filters</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="nba-bb-games" className="block text-xs font-medium text-text2 mb-1.5">Games</label>
              <MultiSelect
                options={gameOptions.map(([g, d]) => ({ value: g, label: g, sublabel: d }))}
                selected={gameFilter}
                onChange={setGameFilter}
                allLabel={`All Games (${gameOptions.length})`}
              />
            </div>
            <div>
              <label htmlFor="nba-bb-stat" className="block text-xs font-medium text-text2 mb-1.5">Stat Type</label>
              <select id="nba-bb-stat" value={statFilter} onChange={(e) => setStatFilter(e.target.value)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-2.5 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm">
                <option value="">All Stats</option>
                {Object.entries(STAT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="nba-bb-confidence" className="block text-xs font-medium text-text2 mb-1.5">Confidence</label>
              <select id="nba-bb-confidence" value={confidenceFilter} onChange={(e) => setConfidenceFilter(e.target.value)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-2.5 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm">
                <option value="">All</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label htmlFor="nba-bb-min-edge" className="block text-xs font-medium text-text2 mb-1.5">Min Edge</label>
              <input id="nba-bb-min-edge" type="number" value={minEdge} onChange={(e) => setMinEdge(parseFloat(e.target.value) || 0)} placeholder="0" step="0.5" className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-2.5 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm" />
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between mb-4 px-1">
        <span className="text-text3 text-sm">
          {rows.length} props analyzed
          {propsData?.lastUpdated && (
            <span className="text-text3/60 ml-2">
              · updated {new Date(propsData.lastUpdated).toLocaleString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, month: "short", day: "numeric" })}
            </span>
          )}
        </span>
        <div className="flex items-center gap-3">
          {rows.length > 0 && <span className="text-text3 text-xs">{rows.filter((r) => r.confidence === "high").length} high confidence</span>}
          {canDownloadCsv && rows.length > 0 && (
            <button
              onClick={() => {
                const headers = ["Player","Team","Opponent","Game","GameDate","Stat","Line","Projected","Edge","Direction","OverProb","UnderProb","Confidence","Spread","Total","OverOdds","UnderOdds"];
                const data = rows.map(r => [
                  r.playerName, "", r.opponent, r.game, r.gameDate, r.stat, r.line,
                  r.projected.toFixed(2), r.edge.toFixed(2), r.direction,
                  (r.overProb * 100).toFixed(1) + "%", (r.underProb * 100).toFixed(1) + "%",
                  r.confidence, r.spread ?? "", r.total ?? "", r.overOdds ?? "", r.underOdds ?? "",
                ]);
                const today = new Date().toISOString().slice(0, 10);
                downloadCsv(`nba-best-bets-${today}.csv`, headers, data);
              }}
              className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-secondary text-text2 hover:bg-secondary/80 transition-colors"
            >
              <Download size={12} /> CSV
            </button>
          )}
        </div>
      </div>

      {isCapped && (
        <div className="bg-card border border-amber-500/30 rounded-2xl p-3 mb-4 text-xs text-text2">
          📱 Mobile mode: showing the top 75 of {totalAvailableProps} props for performance. Open on desktop for the full board.
        </div>
      )}

      {rows.length === 0 && !propsData?.props?.length && (
        <div className="bg-card border border-border rounded-2xl p-10 text-center mb-5">
          <p className="text-text2 mb-2">No upcoming games with prop lines available</p>
          <p className="text-text3 text-sm">Lines refresh every 1–2 hours from 10 AM to 10:30 PM ET.</p>
          <p className="text-text3/60 text-xs mt-3">NBA season runs Oct–Jun. Lines return in the fall.</p>
        </div>
      )}

      <BestBetsTable rows={tableRows} statFilter={statFilter} confidenceFilter={confidenceFilter} minEdge={minEdge} tier={tier} />
    </>
  );
};

export default BestBetsContent;
