import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useGameData } from "@/hooks/useGameData";
import { useDailyProps } from "@/hooks/useDailyProps";
import { useInjuries } from "@/hooks/useInjuries";
import { buildNameCache } from "@/lib/nameMatching";
import { runSimulation } from "@/lib/simulation";
import { BestBetsTable, type BestBetRow } from "@/components/BestBetsTable";
import { AppNavigation } from "@/components/AppNavigation";
import { STAT_LABELS, type StatType } from "@/lib/types";
import logo from "@/assets/logo.png";
import { Instagram, Info } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { InfoModalContent } from "@/components/InfoModalContent";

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

      // Determine opponent by checking which game team appears
      // in the player's recent opponents list
      const recentOpps = (player.recent?.slice(0, 10) || []).map(g => g.opp.toLowerCase());

      const homeMatches = recentOpps.some(opp =>
        homeTeam.toLowerCase().includes(opp) || opp.includes(homeTeam.toLowerCase())
      );
      const awayMatches = recentOpps.some(opp =>
        awayTeam.toLowerCase().includes(opp) || opp.includes(awayTeam.toLowerCase())
      );

      let opponent = "";
      if (homeMatches && !awayMatches) {
        opponent = gameData.teams.find(t =>
          t.toLowerCase().includes(homeTeam.toLowerCase()) ||
          homeTeam.toLowerCase().includes(t.toLowerCase())
        ) || homeTeam;
      } else if (awayMatches && !homeMatches) {
        opponent = gameData.teams.find(t =>
          t.toLowerCase().includes(awayTeam.toLowerCase()) ||
          awayTeam.toLowerCase().includes(t.toLowerCase())
        ) || awayTeam;
      } else {
        for (const teamCandidate of [homeTeam, awayTeam]) {
          const found = gameData.teams.find(t =>
            t.toLowerCase() === teamCandidate.toLowerCase() ||
            teamCandidate.toLowerCase().includes(t.toLowerCase()) ||
            t.toLowerCase().includes(teamCandidate.toLowerCase())
          );
          if (found) { opponent = found; break; }
        }
      }

      if (!opponent) {
        // Fallback: use the first team that exists in our teams list
        opponent = gameData.teams[0] || "";
      }

      // prop.spread is always stored as the HOME team's spread.
      // If the opponent is the home team, the player is on the away team → flip the sign.
      const opponentIsHomeTeam =
        homeTeam.toLowerCase().includes(opponent.toLowerCase()) ||
        opponent.toLowerCase().includes(homeTeam.toLowerCase());

      const playerSpread = prop.spread != null
        ? (opponentIsHomeTeam ? -prop.spread : prop.spread)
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
          injuries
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
      }} // Sort by confidence (high>medium>low), then probability descending
    const confOrder = { high: 3, medium: 2, low: 1 };results.sort((a, b) => {
      const c = confOrder[b.confidence] - confOrder[a.confidence];
      if (c !== 0) return c;
      return Math.max(b.overProb, b.underProb) - Math.max(a.overProb, a.underProb);
    });
    return results;
  }, [gameData, propsData, injuries]);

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
              className="text-text3 hover:text-foreground transition-colors"
              aria-label="How it works"
            >
              <Info size={22} />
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
          <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl font-normal gradient-title">How Prop Predictor Works</DialogTitle>
            </DialogHeader>
            <InfoModalContent />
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
                <p className="text-text3 text-sm">Lines are refreshed daily at 12:00 PM, 5:30 PM, and 9:00 PM ET.</p>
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