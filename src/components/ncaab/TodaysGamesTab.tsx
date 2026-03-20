import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { runSimulation, getTeamData } from "@/lib/ncaab/simulation";
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from "@/components/ui/table";
import { Lock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { TeamData } from "@/lib/ncaab/types";

interface TodaysGamesTabProps {
  teamResults: Record<string, any>[] | null;
  fourFactors: Record<string, any>[] | null;
  gameLogs: Record<string, any>[] | null;
  availableTeams: string[];
  teamDataMap: Record<string, TeamData>;
  isPremium: boolean;
  onSelectMatchup?: (homeTeam: string, awayTeam: string) => void;
}

interface OddsRow {
  event_id: string;
  home_team: string;
  away_team: string;
  commence_time: string;
  spread_home: number | null;
  spread_away: number | null;
  total: number | null;
  home_ml: number | null;
  away_ml: number | null;
  bookmaker: string | null;
}

interface GameEdge {
  odds: OddsRow;
  homeTeamMatched: string;
  awayTeamMatched: string;
  simSpread: number;
  simTotal: number;
  simHomeWinPct: number;
  simAwayWinPct: number;
  spreadEdge: number;
  totalEdge: number;
  mlEdgeHome: number;
  mlEdgeAway: number;
  bestEdge: { type: string; value: number; pick: string };
}

// Normalize team name for comparison
function normTeam(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Common mascot/suffix words to strip when matching
const MASCOT_WORDS = new Set([
  "bulldogs", "bears", "tigers", "lions", "eagles", "hawks", "falcons",
  "wildcats", "panthers", "knights", "warriors", "wolves", "cougars",
  "mustangs", "hornets", "cardinals", "blue", "devils", "tar", "heels",
  "cavaliers", "hoosiers", "jayhawks", "wolverines", "spartans", "buckeyes",
  "crimson", "tide", "sooners", "longhorns", "aggies", "razorbacks",
  "volunteers", "seminoles", "hurricanes", "demon", "deacons", "owls",
  "rams", "broncos", "bobcats", "huskies", "beavers", "ducks", "utes",
  "buffaloes", "mountaineers", "cyclones", "cornhuskers", "boilermakers",
  "fighting", "irish", "orange", "orangemen", "golden", "gophers",
  "badgers", "nittany", "terrapins", "scarlet", "rainbow", "aztecs",
  "rebels", "commodores", "gamecocks", "hokies", "yellow", "jackets",
  "gaels", "friars", "pirates", "bruins", "trojans", "bison", "flyers",
  "explorers", "musketeers", "shockers", "billikens", "red", "storm",
  "peacocks", "leopards", "saints", "greyhounds", "dukes", "revolutionaries", "redbirds",
]);

function stripMascots(name: string): string {
  return name
    .split(" ")
    .filter(w => !MASCOT_WORDS.has(w))
    .join(" ")
    .trim();
}

// Well-known abbreviation mappings for NCAAB teams
const TEAM_ABBREVS: Record<string, string[]> = {
  "gw": ["george washington"],
  "gwu": ["george washington"],
  "smu": ["southern methodist"],
  "lsu": ["louisiana state"],
  "usc": ["southern california"],
  "ucf": ["central florida"],
  "vcu": ["virginia commonwealth"],
  "utep": ["texas el paso"],
  "utsa": ["texas san antonio"],
  "etsu": ["east tennessee st", "east tennessee state"],
  "mtsu": ["middle tennessee", "middle tennessee st"],
  "fiu": ["florida international"],
  "fau": ["florida atlantic"],
  "byu": ["brigham young"],
  "tcu": ["texas christian"],
  "uab": ["alabama birmingham"],
  "unc": ["north carolina"],
  "ole miss": ["mississippi"],
  "umass": ["massachusetts"],
  "uconn": ["connecticut"],
};

// Score how well an API name matches a dataset team name (higher = better, 0 = no match)
function matchScore(apiName: string, datasetName: string): number {
  const api = normTeam(apiName);
  const ds = normTeam(datasetName);

  // Exact match
  if (api === ds) return 100;

  // Strip mascots and compare
  const apiCore = stripMascots(api);
  const dsCore = stripMascots(ds);

  if (apiCore === dsCore) return 90;

  // Check abbreviation mappings (exact match only to avoid "connecticut" matching "central connecticut")
  for (const [abbr, expansions] of Object.entries(TEAM_ABBREVS)) {
    if (apiCore === abbr) {
      for (const exp of expansions) {
        if (dsCore === exp) return 85;
      }
    }
    if (dsCore === abbr) {
      for (const exp of expansions) {
        if (apiCore === exp) return 85;
      }
    }
  }

  // Expand common abbreviations for comparison
  const apiExpanded = api.replace(/\bst\b/g, "state").replace(/\bu\b/g, "university");
  const dsExpanded = ds.replace(/\bst\b/g, "state").replace(/\bu\b/g, "university");

  // Directional qualifiers — these fundamentally change the school identity
  const DIRECTIONAL = ["north", "south", "east", "west", "central", "southern", "northern", "eastern", "western"];
  const apiWords = apiExpanded.split(" ");
  const dsWords = dsExpanded.split(" ");
  const apiDirs = apiWords.filter(w => DIRECTIONAL.includes(w));
  const dsDirs = dsWords.filter(w => DIRECTIONAL.includes(w));

  // If one has a directional qualifier the other doesn't (or different ones), reject the match
  const dirMatch = apiDirs.length === dsDirs.length && apiDirs.every((d, i) => d === dsDirs[i]);
  if (!dirMatch && (apiDirs.length > 0 || dsDirs.length > 0)) return 0;

  // "State" suffix awareness — "Oklahoma St" should NOT match "Oklahoma"
  const apiCoreExpanded = stripMascots(apiExpanded);
  const dsCoreExpanded = stripMascots(dsExpanded);
  const apiHasState = apiCoreExpanded.includes("state");
  const dsHasState = dsCoreExpanded.includes("state");
  if (apiHasState !== dsHasState) return 0;

  // Qualifier awareness — "Texas Tech" should NOT match "Texas", etc.
  const QUALIFIERS = ["tech", "a&m", "am"];
  const apiHasQual = QUALIFIERS.some(q => apiCoreExpanded.split(" ").includes(q));
  const dsHasQual = QUALIFIERS.some(q => dsCoreExpanded.split(" ").includes(q));
  if (apiHasQual !== dsHasQual) return 0;

  if (apiExpanded.includes(dsExpanded) || dsExpanded.includes(apiExpanded)) return 80;
  if (apiExpanded.includes(dsCore) || dsCore.includes(apiExpanded)) return 70;

  // Core-to-core inclusion (but penalize short cores to avoid "NC" matching everything)
  if (apiCore.length >= 4 && dsCore.length >= 4) {
    if (apiCore.includes(dsCore)) return 60 + dsCore.length;
    if (dsCore.includes(apiCore)) return 60 + apiCore.length;
  }

  return 0;
}

function fuzzyMatchTeam(apiName: string, availableTeams: string[]): string | null {
  if (availableTeams.includes(apiName)) return apiName;

  let bestScore = 0;
  let bestMatch: string | null = null;

  for (const team of availableTeams) {
    const score = matchScore(apiName, team);
    if (score > bestScore) {
      bestScore = score;
      bestMatch = team;
    }
  }

  // Require a minimum score to avoid false positives
  return bestScore >= 60 ? bestMatch : null;
}

function mlToImpliedProb(ml: number): number {
  if (ml > 0) return 100 / (ml + 100);
  return Math.abs(ml) / (Math.abs(ml) + 100);
}

function formatML(ml: number | null): string {
  if (ml == null) return "—";
  return ml > 0 ? `+${ml}` : `${ml}`;
}

function formatSpread(spread: number | null): string {
  if (spread == null) return "—";
  return spread > 0 ? `+${spread.toFixed(1)}` : spread.toFixed(1);
}

function getEdgeColor(edge: number): string {
  const abs = Math.abs(edge);
  if (abs >= 5) return "text-green-400 font-bold";
  if (abs >= 3) return "text-green-400";
  if (abs >= 1.5) return "text-yellow-400";
  return "text-muted-foreground";
}

function getConfidence(absEdge: number): { label: string; color: string } {
  if (absEdge >= 5) return { label: "High", color: "bg-green-500/20 text-green-400 border-green-500/30" };
  if (absEdge >= 3) return { label: "Medium", color: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30" };
  return { label: "Low", color: "bg-muted text-muted-foreground border-border" };
}

export function TodaysGamesTab({ teamResults, fourFactors, gameLogs, availableTeams, teamDataMap, isPremium, onSelectMatchup }: TodaysGamesTabProps) {
  const navigate = useNavigate();
  const [odds, setOdds] = useState<OddsRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchOdds() {
      try {
        const { data, error } = await supabase
          .from("ncaab_daily_odds")
          .select("*")
          .gte("commence_time", new Date().toISOString())
          .order("commence_time", { ascending: true });
        if (error) throw error;
        setOdds((data as OddsRow[]) || []);
      } catch (err) {
        console.error("Failed to load NCAAB odds:", err);
      }
      setLoading(false);
    }
    fetchOdds();
  }, []);

  const gameEdges = useMemo(() => {
    if (!teamResults || !fourFactors || !gameLogs || odds.length === 0) return [];

    const edges: GameEdge[] = [];

    for (const row of odds) {
      const homeMatched = fuzzyMatchTeam(row.home_team, availableTeams);
      const awayMatched = fuzzyMatchTeam(row.away_team, availableTeams);

      if (!homeMatched || !awayMatched) continue;

      const homeData = teamDataMap[homeMatched];
      const awayData = teamDataMap[awayMatched];
      if (!homeData || !awayData) continue;

      // Run simulation (1000 sims for speed)
      const result = runSimulation(
        homeData, awayData,
        homeData.games, awayData.games,
        1000
      );

      // Sim spread is from home perspective (negative = home favored)
      const simSpread = result.predictedSpread; // already negative if team1 (home) favored
      const simTotal = result.predictedTotal;
      const simHomeWinPct = result.team1WinPct;
      const simAwayWinPct = result.team2WinPct;

      // Edge calculations
      const spreadEdge = row.spread_home != null ? (row.spread_home - simSpread) : 0;
      const totalEdge = row.total != null ? simTotal - row.total : 0;

      let mlEdgeHome = 0;
      let mlEdgeAway = 0;
      if (row.home_ml != null) {
        const marketHomeProb = mlToImpliedProb(row.home_ml);
        mlEdgeHome = (simHomeWinPct - marketHomeProb) * 100;
      }
      if (row.away_ml != null) {
        const marketAwayProb = mlToImpliedProb(row.away_ml);
        mlEdgeAway = (simAwayWinPct - marketAwayProb) * 100;
      }

      // Debug logging
      console.log(`[Edge Debug] ${row.away_team} @ ${row.home_team}`, {
        homeMatched, awayMatched,
        simSpread, simTotal, simHomeWinPct, simAwayWinPct,
        mktSpreadHome: row.spread_home, mktTotal: row.total,
        homeMl: row.home_ml, awayMl: row.away_ml,
        spreadEdge, totalEdge, mlEdgeHome, mlEdgeAway,
      });

      // Determine best edge — only consider edges with POSITIVE value (actual edge)
      // Spread: positive = home team edge, so we also consider flipped for away
      const edgeCandidates: { type: string; value: number; pick: string }[] = [];

      if (spreadEdge > 0) {
        edgeCandidates.push({ type: "Spread", value: spreadEdge, pick: `${homeMatched} ${formatSpread(row.spread_home)}` });
      } else if (spreadEdge < 0) {
        edgeCandidates.push({ type: "Spread", value: Math.abs(spreadEdge), pick: `${awayMatched} ${formatSpread(row.spread_away)}` });
      }

      if (totalEdge > 0) {
        edgeCandidates.push({ type: "Total", value: totalEdge, pick: `Over ${row.total}` });
      } else if (totalEdge < 0) {
        edgeCandidates.push({ type: "Total", value: Math.abs(totalEdge), pick: `Under ${row.total}` });
      }

      // Only include ML with positive edge AND odds no higher than +150 (avoid risky underdogs)
      if (mlEdgeHome > 0 && row.home_ml != null && row.home_ml <= 150) {
        edgeCandidates.push({ type: "ML", value: mlEdgeHome, pick: `${homeMatched} ML` });
      }
      if (mlEdgeAway > 0 && row.away_ml != null && row.away_ml <= 150) {
        edgeCandidates.push({ type: "ML", value: mlEdgeAway, pick: `${awayMatched} ML` });
      }

      const bestEdge = edgeCandidates.length > 0
        ? edgeCandidates.reduce((best, curr) => curr.value > best.value ? curr : best)
        : { type: "None", value: 0, pick: "No edge" };

      edges.push({
        odds: row,
        homeTeamMatched: homeMatched,
        awayTeamMatched: awayMatched,
        simSpread,
        simTotal,
        simHomeWinPct,
        simAwayWinPct,
        spreadEdge,
        totalEdge,
        mlEdgeHome,
        mlEdgeAway,
        bestEdge,
      });
    }

    // Sort by absolute best edge, descending
    edges.sort((a, b) => Math.abs(b.bestEdge.value) - Math.abs(a.bestEdge.value));
    return edges;
  }, [odds, teamResults, fourFactors, gameLogs, availableTeams, teamDataMap]);

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (odds.length === 0) {
    return (
      <div className="bg-card border border-border rounded-xl p-8 mb-6 text-center">
        <div className="text-3xl mb-3">🏀</div>
        <p className="text-sm text-muted-foreground">
          No NCAAB games with odds available today. Check back later!
        </p>
      </div>
    );
  }

  if (gameEdges.length === 0) {
    return (
      <div className="bg-card border border-border rounded-xl p-8 mb-6 text-center">
        <div className="text-3xl mb-3">⚠️</div>
        <p className="text-sm text-muted-foreground">
          Could not match today's games to simulation data. Ensure NCAAB data is uploaded.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-serif text-lg gradient-title">Upcoming Games</h2>
          <p className="text-xs text-muted-foreground">{gameEdges.length} games matched · Sorted by edge strength</p>
        </div>
        <span className="text-[10px] text-muted-foreground bg-muted px-2 py-1 rounded-md">
          {odds[0]?.bookmaker || "Market"}
        </span>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="border-border">
              <TableHead className="text-xs">Game</TableHead>
              <TableHead className="text-xs text-center">Mkt Spread</TableHead>
              <TableHead className="text-xs text-center">Sim Spread</TableHead>
              <TableHead className="text-xs text-center">Edge</TableHead>
              <TableHead className="text-xs text-center">Mkt Total</TableHead>
              <TableHead className="text-xs text-center">Sim Total</TableHead>
              <TableHead className="text-xs text-center">Edge</TableHead>
              <TableHead className="text-xs text-center">ML</TableHead>
              <TableHead className="text-xs text-center">Sim Win%</TableHead>
              <TableHead className="text-xs text-center">Best Pick</TableHead>
              <TableHead className="text-xs text-center">Conf</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {gameEdges.map((ge, idx) => {
              const gameDate = new Date(ge.odds.commence_time);
              const time = gameDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
              const date = gameDate.toLocaleDateString("en-US", { month: "short", day: "numeric" });
              const conf = getConfidence(Math.abs(ge.bestEdge.value));
              const isLocked = !isPremium && idx > 0;

              return (
                <TableRow
                  key={ge.odds.event_id}
                  className={`border-border cursor-pointer hover:bg-muted/50 transition-colors ${isLocked ? 'relative' : ''}`}
                  onClick={isLocked ? () => navigate('/pricing') : () => onSelectMatchup?.(ge.homeTeamMatched, ge.awayTeamMatched)}
                >
                  <TableCell className={`text-xs ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                    <div className="font-medium text-foreground">{ge.awayTeamMatched}</div>
                    <div className="text-muted-foreground">@ {ge.homeTeamMatched}</div>
                    <div className="text-[10px] text-muted-foreground">{date} · {time}</div>
                  </TableCell>
                  <TableCell className={`text-xs text-center font-mono ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                    <div>{formatSpread(ge.odds.spread_away)} <span className="text-muted-foreground text-[10px]">{ge.awayTeamMatched.slice(0,3).toUpperCase()}</span></div>
                    <div>{formatSpread(ge.odds.spread_home)} <span className="text-muted-foreground text-[10px]">{ge.homeTeamMatched.slice(0,3).toUpperCase()}</span></div>
                  </TableCell>
                  <TableCell className={`text-xs text-center font-mono ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                    {ge.simSpread.toFixed(1)}
                  </TableCell>
                  <TableCell className={`text-xs text-center font-mono ${isLocked ? 'blur-[5px] select-none' : ''} ${!isLocked ? getEdgeColor(ge.spreadEdge) : ''}`}>
                    {ge.spreadEdge > 0 ? "+" : ""}{ge.spreadEdge.toFixed(1)}
                  </TableCell>
                  <TableCell className={`text-xs text-center font-mono ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                    {ge.odds.total?.toFixed(1) ?? "—"}
                  </TableCell>
                  <TableCell className={`text-xs text-center font-mono ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                    {ge.simTotal.toFixed(1)}
                  </TableCell>
                  <TableCell className={`text-xs text-center font-mono ${isLocked ? 'blur-[5px] select-none' : ''} ${!isLocked ? getEdgeColor(ge.totalEdge) : ''}`}>
                    {ge.totalEdge > 0 ? "+" : ""}{ge.totalEdge.toFixed(1)}
                  </TableCell>
                  <TableCell className={`text-xs text-center font-mono ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                    <div>{formatML(ge.odds.away_ml)}</div>
                    <div>{formatML(ge.odds.home_ml)}</div>
                  </TableCell>
                  <TableCell className={`text-xs text-center font-mono ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                    <div>{(ge.simAwayWinPct * 100).toFixed(0)}%</div>
                    <div>{(ge.simHomeWinPct * 100).toFixed(0)}%</div>
                  </TableCell>
                  <TableCell className={`text-xs text-center ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                    <div className="font-medium text-foreground">{ge.bestEdge.pick}</div>
                    <div className={`text-[10px] ${getEdgeColor(ge.bestEdge.value)}`}>
                      {ge.bestEdge.type} · {ge.bestEdge.value > 0 ? "+" : ""}{ge.bestEdge.value.toFixed(1)}
                    </div>
                  </TableCell>
                  <TableCell className={`text-xs text-center ${isLocked ? 'blur-[5px] select-none' : ''}`}>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] border ${conf.color}`}>
                      {conf.label}
                    </span>
                  </TableCell>
                  {isLocked && (
                    <td className="absolute inset-0 flex items-center justify-center bg-card/60 backdrop-blur-[1px]">
                      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <Lock size={12} /> Upgrade to Premium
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
