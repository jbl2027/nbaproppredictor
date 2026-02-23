import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useGameData } from "@/hooks/useGameData";
import { useDailyProps } from "@/hooks/useDailyProps";
import { useInjuries } from "@/hooks/useInjuries";
import { useSeasonExclusions } from "@/hooks/useSeasonExclusions";
import { useDailyExclusions } from "@/hooks/useDailyExclusions";
import { buildNameCache } from "@/lib/nameMatching";
import { runSimulation } from "@/lib/simulation";
import { BestBetsTable, type BestBetRow } from "@/components/BestBetsTable";
import { AppNavigation } from "@/components/AppNavigation";
import { STAT_LABELS, type StatType } from "@/lib/types";
import logo from "@/assets/logo.png";
import { Instagram, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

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

const BestBets = () => {
  const { data: gameData, isLoading: dataLoading } = useGameData();
  const { data: propsData, isLoading: propsLoading, error: propsError, dataUpdatedAt } = useDailyProps();
  const { injuries } = useInjuries();
  const { exclusions: seasonExclusions } = useSeasonExclusions();
  const { exclusions: dailyExclusions } = useDailyExclusions();

  const [statFilter, setStatFilter] = useState("");
  const [confidenceFilter, setConfidenceFilter] = useState("");
  const [minEdge, setMinEdge] = useState(0);
  const [infoOpen, setInfoOpen] = useState(false);

  const rows: BestBetRow[] = useMemo(() => {
    if (!gameData || !propsData?.props?.length) return [];

    const datasetNames = Object.keys(gameData.players);
    const apiNames = [...new Set(propsData.props.map((p) => p.player_name).filter(Boolean))] as string[];
    const nameCache = buildNameCache(apiNames, datasetNames);

    const results: BestBetRow[] = [];

    for (const prop of propsData.props) {
      if (!prop.player_name || !prop.stat_type || prop.line == null) continue;

      const stat = prop.stat_type as StatType;
      if (!STAT_LABELS[stat]) continue;

      const matchedName = nameCache.get(prop.player_name);
      if (!matchedName) continue;

      // Determine opponent from the game
      const player = gameData.players[matchedName];
      if (!player) continue;

      const homeTeam = prop.home_team;
      const awayTeam = prop.away_team;

      // Look up the player's team from the Excel data
      const playerTeam = gameData.player_teams?.[matchedName];
      if (!playerTeam) continue;

      // Match player's team against home/away to determine opponent
      const playerIsHome =
        homeTeam.toLowerCase().includes(playerTeam.toLowerCase()) ||
        playerTeam.toLowerCase().includes(homeTeam.toLowerCase());
      const playerIsAway =
        awayTeam.toLowerCase().includes(playerTeam.toLowerCase()) ||
        playerTeam.toLowerCase().includes(awayTeam.toLowerCase());

      let opponent = "";
      if (playerIsHome) {
        opponent = gameData.teams.find(t =>
          awayTeam.toLowerCase().includes(t.toLowerCase()) ||
          t.toLowerCase().includes(awayTeam.toLowerCase())
        ) || awayTeam;
      } else if (playerIsAway) {
        opponent = gameData.teams.find(t =>
          homeTeam.toLowerCase().includes(t.toLowerCase()) ||
          t.toLowerCase().includes(homeTeam.toLowerCase())
        ) || homeTeam;
      } else {
        continue; // Can't determine matchup, skip
      }

      // Spread is stored as home team's spread
      // If the player is on the away team, flip the sign for their perspective
      const playerSpread = prop.spread != null
        ? (playerIsAway ? -prop.spread : prop.spread)
        : undefined;

      try {
        const simResult = runSimulation(
          gameData,
          matchedName,
          opponent,
          stat,
          prop.line,
          playerSpread,
          prop.total ?? undefined,
          injuries,
          seasonExclusions
        );

        if (simResult.overProb >= 0.90 || simResult.underProb >= 0.90) continue;

        results.push({
          playerName: matchedName,
          apiName: prop.player_name,
          game: `${awayTeam} @ ${homeTeam}`,
          gameDate: formatGameDate(prop.commence_time),
          stat,
          line: prop.line,
          projected: simResult.projected,
          edge: simResult.edge,
          edgePct: Math.abs(simResult.edge) / Math.max(prop.line, 1),
          overProb: simResult.overProb,
          underProb: simResult.underProb,
          confidence: simResult.confidence,
          direction: simResult.direction,
          spread: playerSpread ?? null,
          total: prop.total,
          opponent,
        });
      } catch {




        // Skip props that fail simulation
      }} // Filter out daily exclusions
    const dailyExcludedNames = new Set(dailyExclusions.map(e => e.player_name.toLowerCase()));
    const filtered = results.filter(r => !dailyExcludedNames.has(r.playerName.toLowerCase()));

    // Sort by confidence (high>medium>low), then probability descending
    const confOrder = { high: 3, medium: 2, low: 1 };filtered.sort((a, b) => {
      const c = confOrder[b.confidence] - confOrder[a.confidence];
      if (c !== 0) return c;
      return Math.max(b.overProb, b.underProb) - Math.max(a.overProb, a.underProb);
    });
    return filtered;
  }, [gameData, propsData, injuries, seasonExclusions, dailyExclusions]);

  const isLoading = dataLoading || propsLoading;

  return (
    <>
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />
      <div className="glow-orb glow-orb-blue" />

      <div className="max-w-[1200px] mx-auto px-5 py-8 pb-16 relative z-[1]">
        <header className="flex items-center gap-4 mb-6">
          <img src={logo} alt="Logo" className="w-14 h-14 rounded-xl" />
          <div>
            <h1 className="font-serif text-4xl font-normal tracking-tight gradient-title mb-0.5">Prop Predictor
            </h1>
            <p className="text-text3 text-xs font-light tracking-widest">
              MONTE CARLO SIMULATION · BAYESIAN PROJECTION
            </p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <button
              onClick={() => setInfoOpen(true)}
              className="text-amber-500 hover:text-amber-400 transition-colors"
              aria-label="Injury notice"
            >
              <AlertTriangle size={22} />
            </button>
            <a
              href="https://www.instagram.com/prop.predictor/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-text3 hover:text-foreground transition-colors"
              aria-label="Instagram"
            >
              <Instagram size={22} />
            </a>
          </div>
        </header>

        <Dialog open={infoOpen} onOpenChange={setInfoOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl font-normal text-amber-500 flex items-center gap-2">
                <AlertTriangle size={24} /> Injury Report Notice
              </DialogTitle>
            </DialogHeader>
            <div className="text-sm text-text2 leading-relaxed space-y-3">
              <p>Injuries are now tracked and <span className="text-foreground font-medium">updated throughout the day</span> on this app.</p>
              <p>However, the NBA does not release its <span className="text-foreground font-medium">official final injury report until 5:00 PM ET</span> each game day. Until then, injury data may be incomplete or subject to change.</p>
              <p>We recommend doing your own injury research before 5 PM ET, or at minimum being aware that projections may shift once the final report drops.</p>
            </div>
          </DialogContent>
        </Dialog>

        <AppNavigation />

        {isLoading ?
        <div className="text-center text-text3 py-20">
            <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin mx-auto mb-2.5" />
            {propsLoading ? "Fetching prop lines..." : "Loading data..."}
          </div> :
        propsError ?
        <div className="bg-card border border-border rounded-2xl p-10 text-center">
            <p className="text-nba-red mb-2">Failed to load prop lines</p>
            <p className="text-text3 text-sm">{(propsError as Error).message}</p>
          </div> :
        !gameData ?
        <div className="bg-card border border-border rounded-2xl p-10 text-center">
            <p className="text-text2 mb-4">No game data available yet.</p>
            <Link to="/admin" className="text-primary hover:underline text-sm">
              Admin: Upload game data →
            </Link>
          </div> :

        <>
            {/* Filters */}
            <div className="bg-card border border-border rounded-2xl p-5 mb-5 hover:border-border2 transition-colors">
              <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-4">
                Filters
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-text2 mb-1.5">Stat Type</label>
                  <select
                  value={statFilter}
                  onChange={(e) => setStatFilter(e.target.value)}
                  className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-2.5 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm">

                    <option value="">All Stats</option>
                    {Object.entries(STAT_LABELS).map(([k, v]) =>
                  <option key={k} value={k}>{v}</option>
                  )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-text2 mb-1.5">Confidence</label>
                  <select
                  value={confidenceFilter}
                  onChange={(e) => setConfidenceFilter(e.target.value)}
                  className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-2.5 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm">

                    <option value="">All</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-text2 mb-1.5">Min Edge</label>
                  <input
                  type="number"
                  value={minEdge}
                  onChange={(e) => setMinEdge(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  step="0.5"
                  className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-2.5 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm" />

                </div>
              </div>
            </div>

            {/* Summary */}
            <div className="flex items-center justify-between mb-4 px-1">
              <span className="text-text3 text-sm">
                {rows.length} props analyzed
                {propsData?.lastUpdated &&
              <span className="text-text3/60 ml-2">
                    · updated {new Date(propsData.lastUpdated).toLocaleString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, month: "short", day: "numeric" })}
                  </span>
              }
              </span>
              {rows.length > 0 &&
            <span className="text-text3 text-xs">
                  {rows.filter((r) => r.confidence === "high").length} high confidence
                </span>
            }
            </div>

            {rows.length === 0 && !propsData?.props?.length &&
          <div className="bg-card border border-border rounded-2xl p-10 text-center mb-5">
                <p className="text-text2 mb-2">No upcoming games with prop lines available</p>
                <p className="text-text3 text-sm">Lines refresh every 1–2 hours from 10 AM to 10:30 PM ET.</p>
              </div>
          }

            <BestBetsTable
            rows={rows}
            statFilter={statFilter}
            confidenceFilter={confidenceFilter}
            minEdge={minEdge} />

          </>
        }
      </div>
    </>);

};

export default BestBets;