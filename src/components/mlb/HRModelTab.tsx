// HR Probability tab — restricted to batters appearing in MLB Best Bets (props batterProps)
import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useMLBBatterData } from "@/hooks/useMLBBatterData";
import { useMLBPitcherData, useMLBGameLogs } from "@/hooks/useMLBData";
import { useMLBLineupData } from "@/hooks/useMLBLineupData";
import { useMLBDailyProps } from "@/hooks/useMLBDailyProps";
import { useMLBWeather } from "@/hooks/useMLBWeather";
import { useSubscription } from "@/hooks/useSubscription";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { simulateHRProbability, type HRSimulationResult, type StatcastLookup, type PitcherStatcastLookup } from "@/lib/mlb/hrSimulation";
import { normalizeTeam, TEAM_ALIASES } from "@/lib/mlb/constants";
import { Info, ChevronDown, ChevronUp, Zap, BarChart3, Lock } from "lucide-react";

function useStatcastData() {
  return useQuery({
    queryKey: ["mlb-statcast-data"],
    queryFn: async (): Promise<StatcastLookup | null> => {
      const { data, error } = await (supabase as any)
        .from("mlb_statcast_data")
        .select("data")
        .eq("validated", true)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) {
        console.warn("Statcast table empty/missing — running without Statcast data");
        return null;
      }
      if (!data?.length) return null;
      return (data[0].data as StatcastLookup) || null;
    },
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
}

function usePitcherStatcastData() {
  return useQuery({
    queryKey: ["mlb-pitcher-statcast"],
    queryFn: async (): Promise<PitcherStatcastLookup | null> => {
      const { data, error } = await (supabase as any)
        .from("mlb_pitcher_statcast")
        .select("data")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error || !data?.length) return null;
      return (data[0].data as PitcherStatcastLookup) || null;
    },
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
}

function normalizeOddsTeamToAbbr(name: string): string {
  if (TEAM_ALIASES[name]) return TEAM_ALIASES[name];
  return normalizeTeam(name);
}

// Jaro-Winkler
function jaroWinkler(s1: string, s2: string): number {
  const a = s1.toLowerCase();
  const b = s2.toLowerCase();
  if (a === b) return 1;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aMatches = new Array(a.length).fill(false);
  const bMatches = new Array(b.length).fill(false);
  let matches = 0, transpositions = 0;
  for (let i = 0; i < a.length; i++) {
    const lo = Math.max(0, i - range);
    const hi = Math.min(b.length - 1, i + range);
    for (let j = lo; j <= hi; j++) {
      if (bMatches[j] || a[i] !== b[j]) continue;
      aMatches[i] = bMatches[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0;
  let k = 0;
  for (let i = 0; i < a.length; i++) {
    if (!aMatches[i]) continue;
    while (!bMatches[k]) k++;
    if (a[i] !== b[k]) transpositions++;
    k++;
  }
  const jaro = (matches / a.length + matches / b.length + (matches - transpositions / 2) / matches) / 3;
  let prefix = 0;
  for (let i = 0; i < Math.min(4, Math.min(a.length, b.length)); i++) {
    if (a[i] === b[i]) prefix++;
    else break;
  }
  return jaro + prefix * 0.1 * (1 - jaro);
}

function findBestBatterMatch(
  apiName: string,
  batterNames: string[],
  batterData: Record<string, any>,
  propTeamHome: string,
  propTeamAway: string,
): string | null {
  let bestName: string | null = null;
  let bestScore = 0;
  const homeAbbr = normalizeOddsTeamToAbbr(propTeamHome);
  const awayAbbr = normalizeOddsTeamToAbbr(propTeamAway);
  for (const name of batterNames) {
    const score = jaroWinkler(apiName, name);
    if (score < 0.85) continue;
    const team = normalizeOddsTeamToAbbr(batterData[name]?.team || "");
    const teamMatch = team === homeAbbr || team === awayAbbr;
    const adjusted = teamMatch ? score + 0.1 : score;
    if (adjusted > bestScore) { bestScore = adjusted; bestName = name; }
  }
  return bestName;
}

// ── Color helpers (consistent palette) ──
const GREEN = "bg-emerald-500/15 text-emerald-400";
const YELLOW = "bg-yellow-500/12 text-yellow-400";
const RED = "bg-red-500/10 text-red-400";
const NEUTRAL = "text-zinc-500";
const NEUTRAL_BADGE = "bg-zinc-500/10 text-zinc-400";

function tierColor(value: number | null, green: number, yellow: number, higherBetter = true): string {
  if (value == null) return NEUTRAL;
  if (higherBetter) {
    if (value >= green) return GREEN;
    if (value >= yellow) return YELLOW;
    return RED;
  }
  if (value <= green) return GREEN;
  if (value <= yellow) return YELLOW;
  return RED;
}

function launchAngleColor(la: number | null): string {
  if (la == null) return NEUTRAL;
  if (la < 8 || la > 25) return RED;
  if (la >= 12 && la <= 18) return GREEN;
  return YELLOW;
}

function hrProbColor(prob: number): string {
  if (prob >= 0.22) return "bg-emerald-500/20 text-emerald-400";
  if (prob >= 0.18) return GREEN;
  if (prob >= 0.14) return "bg-green-500/12 text-green-400";
  if (prob >= 0.11) return YELLOW;
  if (prob >= 0.08) return "bg-orange-500/12 text-orange-400";
  return RED;
}

function hrProbBgGradient(prob: number): string {
  if (prob >= 0.20) return "from-emerald-500/8 to-transparent";
  if (prob >= 0.15) return "from-green-500/6 to-transparent";
  if (prob >= 0.10) return "from-yellow-500/5 to-transparent";
  return "from-transparent to-transparent";
}

function confBadge(conf: "high" | "medium" | "low") {
  if (conf === "high") return "bg-green-500/20 text-green-400 border-green-500/30";
  if (conf === "medium") return "bg-yellow-500/20 text-yellow-400 border-yellow-500/30";
  return "bg-zinc-500/20 text-zinc-400 border-zinc-500/30";
}

function HRDetailPanel({ result }: { result: HRSimulationResult }) {
  const rows = [
    { label: "Raw HR/PA (season)", value: (result.rawHRRate * 100).toFixed(2) + "%" },
    { label: "Regressed HR/PA (K=170)", value: (result.regressedHRRate * 100).toFixed(2) + "%" },
    { label: "Prior Year HR/PA", value: result.priorYearRate != null ? (result.priorYearRate * 100).toFixed(2) + "%" : "—" },
    { label: "Season PA", value: result.currentSeasonPA.toString() },
    { label: "Platoon Split", value: result.platoonAdjusted ? (result.platoonRate! * 100).toFixed(2) + "%" : "Not applied" },
    { label: "Opp Pitcher HR/BF", value: result.pitcherHRPerBF != null ? (result.pitcherHRPerBF * 100).toFixed(2) + "%" : "— (no data)" },
    { label: "Pitcher Est. FB%", value: result.pitcherEstFBPct != null ? (result.pitcherEstFBPct * 100).toFixed(1) + "%" : "—" },
    { label: "Log5 Matchup Rate", value: (result.matchupRate * 100).toFixed(2) + "%" },
    { label: "HR Park Factor", value: result.parkFactor.toString(), highlight: result.parkFactor >= 108 || result.parkFactor <= 92 },
    { label: "Final Per-PA Rate", value: (result.perPARate * 100).toFixed(2) + "%", highlight: true },
    { label: "Est. PA", value: result.estPA.toFixed(1) },
    { label: "Barrel Rate", value: result.barrelRate != null ? (result.barrelRate * 100).toFixed(1) + "%" : "No Statcast data" },
    { label: "Exit Velocity", value: result.exitVeloAvg != null ? result.exitVeloAvg.toFixed(1) + " mph" : "—" },
    { label: "Sweet Spot %", value: result.sweetSpotPct != null ? (result.sweetSpotPct * 100).toFixed(1) + "%" : "—" },
    { label: "Hard Hit %", value: result.hardHitPct != null ? (result.hardHitPct * 100).toFixed(1) + "%" : "—" },
    { label: "xwOBA", value: result.xwOBA != null && result.xwOBA > 0 ? result.xwOBA.toFixed(3) : "—" },
    { label: "Season HR", value: result.seasonHR.toString() },
    { label: "Statcast Modifier", value: result.statcastModifier != null ? result.statcastModifier.toFixed(3) + "x" : "—" },
    { label: "Temp / Humidity", value: result.isDome ? "DOME" : result.tempF != null ? `${result.tempF.toFixed(0)}°F · ${result.humidity?.toFixed(0) ?? "—"}%` : "—" },
    { label: "Weather Modifier", value: result.weatherModifier != null && !result.isDome ? result.weatherModifier.toFixed(3) + "x" : result.isDome ? "Neutral (dome)" : "—" },
    { label: "Expected HR", value: result.expectedHR.toFixed(3) },
  ];
  return (
    <div className="bg-black/20 border-t border-border/40 px-4 py-3">
      <div className="text-[10px] font-bold uppercase tracking-wider text-primary mb-2 font-mono">Projection Breakdown</div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-1">
        {rows.map(r => (
          <div key={r.label} className="flex justify-between items-center py-1 border-b border-border/20 last:border-0">
            <span className="text-[11px] text-text3">{r.label}</span>
            <span className={`text-[11px] font-mono font-medium ${(r as any).highlight ? "text-primary" : "text-foreground"}`}>{r.value}</span>
          </div>
        ))}
      </div>
      <div className="mt-2 text-[10px] text-text3 italic">{result.confidenceNote}</div>
    </div>
  );
}

export default function HRModelTab() {
  const navigate = useNavigate();
  const { tier } = useSubscription();
  const isPremium = tier === 'premium';
  const { data: batterData, isLoading: bdLoading } = useMLBBatterData();
  const { data: pitcherData } = useMLBPitcherData();
  const { data: gameLogs, isLoading: glLoading } = useMLBGameLogs();
  const { data: lineupData, isLoading: luLoading } = useMLBLineupData();
  const { data: propsData, isLoading: propsLoading } = useMLBDailyProps();
  const { data: statcastData, isLoading: scLoading } = useStatcastData();
  const { data: pitcherStatcast } = usePitcherStatcastData();
  const { data: weatherData } = useMLBWeather();

  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<"prob" | "park" | "barrel">("prob");
  const [minProb, setMinProb] = useState<string>("");
  const [confFilter, setConfFilter] = useState<string>("");

  // Core: need batters + props to compute anything. Once data is cached,
  // never revert to a spinner on tab/route switches.
  const coreLoading = (!batterData && bdLoading) || (!propsData && propsLoading);
  // Enhancement data loads in background
  const enhancementLoading = glLoading || luLoading || scLoading;

  const results: HRSimulationResult[] = useMemo(() => {
    if (!batterData || !propsData?.batterProps?.length) return [];
    const batterNames = Object.keys(batterData);

    type BBKey = { name: string; homeTeam: string; awayTeam: string; game: string };
    const allowed: BBKey[] = [];
    const seenAllowed = new Set<string>();
    for (const prop of propsData.batterProps) {
      if (!prop.pitcher_name) continue;
      const matched = findBestBatterMatch(prop.pitcher_name, batterNames, batterData, prop.home_team, prop.away_team);
      if (!matched) continue;
      const home = normalizeOddsTeamToAbbr(prop.home_team);
      const away = normalizeOddsTeamToAbbr(prop.away_team);
      const game = `${away} @ ${home}`;
      const key = `${matched}|${game}`;
      if (seenAllowed.has(key)) continue;
      seenAllowed.add(key);
      allowed.push({ name: matched, homeTeam: home, awayTeam: away, game });
    }

    const output: HRSimulationResult[] = [];

    for (const entry of allowed) {
      const batter = batterData[entry.name];
      if (!batter) continue;

      const batterTeam = normalizeTeam(batter.team);
      const isHome = batterTeam === entry.homeTeam;
      const oppTeam = isHome ? entry.awayTeam : entry.homeTeam;
      const parkTeam = entry.homeTeam;

      let lineupSlot: number | null = null;
      let oppPitcherName: string | null = null;
      let oppPitcherHand: "L" | "R" | null = null;

      if (lineupData) {
        const gameEntry = Object.values(lineupData).find(g =>
          (g.homeTeam === entry.homeTeam && g.awayTeam === entry.awayTeam)
        );
        if (gameEntry) {
          const lineup = isHome ? gameEntry.homeLineup : gameEntry.awayLineup;
          oppPitcherName = isHome ? gameEntry.awayPitcher : gameEntry.homePitcher;
          oppPitcherHand = isHome
            ? (gameEntry.awayPitcherHand || null)
            : (gameEntry.homePitcherHand || null);
          if (!oppPitcherHand && oppPitcherName) oppPitcherHand = "R";

          if (lineup?.batters?.length) {
            const targetLower = entry.name.toLowerCase();
            const targetLast = entry.name.split(" ").pop()?.toLowerCase() || "";
            let idx = lineup.batters.findIndex((b: any) => b.name.toLowerCase() === targetLower);
            if (idx < 0 && targetLast.length > 2) {
              const matches = lineup.batters
                .map((b: any, i: number) => ({ b, i }))
                .filter(({ b }: any) => b.name.split(" ").pop()?.toLowerCase() === targetLast);
              if (matches.length === 1) idx = matches[0].i;
            }
            if (idx >= 0) lineupSlot = idx + 1;
          }
        }
      }

      const weather = weatherData?.[parkTeam] || null;

      try {
        const result = simulateHRProbability({
          batter,
          lineupSlot,
          oppPitcherHand,
          oppPitcherName,
          oppTeam,
          game: entry.game,
          parkTeam,
          gameLogs: gameLogs || null,
          statcastData: statcastData || null,
          pitcherStatcast: pitcherStatcast || null,
          weather,
        });
        output.push(result);
      } catch (e) {
        console.warn(`HR sim failed for ${entry.name}:`, e);
      }
    }
    return output;
  }, [batterData, propsData, lineupData, gameLogs, statcastData, pitcherStatcast, weatherData]);

  const filteredResults = useMemo(() => {
    let r = [...results];
    const minP = minProb ? parseFloat(minProb) / 100 : 0;
    if (minP > 0) r = r.filter(x => x.hrProbability >= minP);
    if (confFilter) r = r.filter(x => x.confidence === confFilter);
    r.sort((a, b) => {
      if (sortKey === "prob") return b.hrProbability - a.hrProbability;
      if (sortKey === "park") return b.parkFactor - a.parkFactor;
      if (sortKey === "barrel") return (b.barrelRate ?? 0) - (a.barrelRate ?? 0);
      return 0;
    });
    return r;
  }, [results, sortKey, minProb, confFilter]);

  if (coreLoading) {
    return (
      <div className="text-center text-text3 py-20">
        <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin mx-auto mb-2.5" />
        Loading HR model data...
      </div>
    );
  }

  const hasStatcast = statcastData && Object.keys(statcastData).length > 0;
  const hasWeather = weatherData && Object.keys(weatherData).length > 0;
  const confirmedLineups = results.filter(r => r.lineupSlot != null).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl text-foreground flex items-center gap-2">
            <Zap size={22} className="text-yellow-400" />
            HR Probability Model
          </h2>
          <p className="text-sm text-text3 mt-1">
            {results.length} batters from Best Bets · {confirmedLineups} in confirmed lineups
            {hasStatcast && <span className="text-primary ml-1">· Statcast active</span>}
            {hasWeather && <span className="text-emerald-400 ml-1">· Weather active</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={confFilter} onChange={e => setConfFilter(e.target.value)}
            className="bg-surface2 border border-border rounded-lg px-3 py-1.5 text-xs text-foreground outline-none">
            <option value="">All Confidence</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <input type="number" placeholder="Min HR%" value={minProb} onChange={e => setMinProb(e.target.value)}
            className="bg-surface2 border border-border rounded-lg px-3 py-1.5 text-xs text-foreground outline-none w-20" />
        </div>
      </div>

      {!scLoading && !hasStatcast && (
        <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl px-4 py-3 flex items-start gap-2">
          <Info size={14} className="text-yellow-400 mt-0.5 shrink-0" />
          <div className="text-xs text-yellow-300/80">
            <span className="font-semibold">Statcast data not loaded.</span> Upload a Baseball Savant CSV in Admin → MLB Data to enable barrel rate adjustments.
          </div>
        </div>
      )}

      {enhancementLoading && (
        <div className="flex items-center gap-2 text-[11px] text-text3 px-1">
          <div className="w-3 h-3 border-2 border-border border-t-primary rounded-full animate-spin" />
          Loading lineup & Statcast enhancements...
        </div>
      )}

      {!isPremium && filteredResults.length > 0 && (
        <div className="bg-card border border-primary/30 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm text-text2">
            <Lock size={14} className="text-primary" />
            <span>Showing 1 of {filteredResults.length} HR projections.</span>
          </div>
          <button
            onClick={() => navigate('/pricing')}
            className="text-sm font-semibold text-primary hover:underline whitespace-nowrap"
          >
            Upgrade to Premium to see all HR data →
          </button>
        </div>
      )}

      {filteredResults.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-10 text-center">
          <BarChart3 size={32} className="text-text3 mx-auto mb-3" />
          <p className="text-text2 mb-2">No HR projections available</p>
          <p className="text-text3 text-sm">
            {results.length === 0 ? "No batter props on Best Bets to model." : "No batters match your filters."}
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[900px] lg:min-w-0">
              {/* Tier group headers (desktop only) */}
              <thead className="hidden lg:table-header-group">
                <tr className="border-b border-border/40 bg-secondary/20 text-[9px] font-bold uppercase tracking-widest">
                  <th colSpan={2} className="py-1.5 px-3 text-left text-text3">Player</th>
                  <th colSpan={4} className="py-1.5 px-2 text-center text-blue-400 border-l border-border/30">Statcast</th>
                  <th colSpan={2} className="py-1.5 px-2 text-center text-emerald-400 border-l border-border/30">Batter</th>
                  <th colSpan={3} className="py-1.5 px-2 text-center text-purple-400 border-l border-border/30">Venue</th>
                  <th colSpan={2} className="py-1.5 px-2 text-center text-orange-400 border-l border-border/30">Pitcher</th>
                  <th colSpan={1} className="py-1.5 px-2 text-center text-yellow-400 border-l border-border/30">Matchup</th>
                  <th colSpan={2} className="py-1.5 px-2 text-center text-primary border-l border-border/30">Result</th>
                  <th />
                </tr>
              </thead>
              <thead>
                <tr className="border-b border-border bg-secondary/30 text-[10px] font-medium uppercase tracking-wider">
                  <th className="text-left py-2.5 px-3 text-text3">Player</th>
                  <th className="text-left py-2.5 px-2 text-text3 hidden sm:table-cell">Game</th>
                  {/* Statcast */}
                  <th className="text-right py-2.5 px-2 text-text3 hidden lg:table-cell cursor-pointer hover:text-foreground" onClick={() => setSortKey("barrel")}>
                    <span className={sortKey === "barrel" ? "text-primary" : ""}>Barrel% {sortKey === "barrel" && "▼"}</span>
                  </th>
                  <th className="text-right py-2.5 px-2 text-text3 hidden lg:table-cell">EV</th>
                  <th className="text-right py-2.5 px-2 text-text3 hidden lg:table-cell">SwSpot%</th>
                  <th className="text-right py-2.5 px-2 text-text3 hidden lg:table-cell">HardHit%</th>
                  {/* Batter */}
                  <th className="text-right py-2.5 px-2 text-text3 hidden md:table-cell">HR/PA</th>
                  <th className="text-right py-2.5 px-2 text-text3 hidden md:table-cell">HR</th>
                  {/* Venue */}
                  <th className="text-right py-2.5 px-2 text-text3 hidden md:table-cell cursor-pointer hover:text-foreground" onClick={() => setSortKey("park")}>
                    <span className={sortKey === "park" ? "text-primary" : ""}>Park {sortKey === "park" && "▼"}</span>
                  </th>
                  <th className="text-right py-2.5 px-2 text-text3 hidden md:table-cell">Temp</th>
                  <th className="text-right py-2.5 px-2 text-text3 hidden lg:table-cell">Hum</th>
                  {/* Pitcher */}
                  <th className="text-right py-2.5 px-2 text-text3 hidden lg:table-cell">FB%</th>
                  <th className="text-right py-2.5 px-2 text-text3 hidden lg:table-cell">P-HR/BF</th>
                  {/* Matchup */}
                  <th className="text-center py-2.5 px-2 text-text3 hidden lg:table-cell">Platoon</th>
                  {/* Result */}
                  <th className="text-right py-2.5 px-2 cursor-pointer hover:text-foreground" onClick={() => setSortKey("prob")}>
                    <span className={sortKey === "prob" ? "text-primary" : "text-text3"}>HR% {sortKey === "prob" && "▼"}</span>
                  </th>
                  <th className="text-center py-2.5 px-2 text-text3">Conf</th>
                  <th className="w-6" />
                </tr>
              </thead>
              <tbody>
                {filteredResults.map((result, i) => {
                  const isExpanded = expandedRow === `${result.batterName}-${result.game}`;
                  const isLocked = !isPremium && i > 0;
                  return (
                    <HRRow key={`${result.batterName}-${result.game}`} result={result} rank={i + 1}
                      isExpanded={isExpanded}
                      isLocked={isLocked}
                      onLockedClick={() => navigate('/pricing')}
                      onToggle={() => setExpandedRow(isExpanded ? null : `${result.batterName}-${result.game}`)} />
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-border px-4 py-2.5 flex flex-wrap items-center gap-3 text-[10px] text-text3">
            <span>Beta-Binomial closed-form · K=170 Bayesian regression · Log5 matchup · Log-odds park/weather adjustment</span>
            {hasStatcast && <span className="text-primary">· Statcast active</span>}
            {hasWeather && <span className="text-emerald-400">· Weather active</span>}
          </div>
        </div>
      )}
    </div>
  );
}

function Cell({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <td className={`py-2.5 px-2 text-right font-mono text-xs ${className}`}>{children}</td>;
}

function colored(text: string, colorClass: string) {
  return <span className={`inline-block px-1.5 py-0.5 rounded ${colorClass}`}>{text}</span>;
}

function HRRow({ result, rank, isExpanded, isLocked = false, onLockedClick, onToggle }: {
  result: HRSimulationResult;
  rank: number;
  isExpanded: boolean;
  isLocked?: boolean;
  onLockedClick?: () => void;
  onToggle: () => void;
}) {
  const probPct = (result.hrProbability * 100).toFixed(1);
  const colorClass = hrProbColor(result.hrProbability);
  const gradientClass = hrProbBgGradient(result.hrProbability);
  const conf = confBadge(result.confidence);

  // Statcast cells
  const barrelPct = result.barrelRate != null ? result.barrelRate * 100 : null;
  const barrelColor = tierColor(barrelPct, 12, 8);
  const evColor = tierColor(result.exitVeloAvg, 92, 88);
  const sweetPct = result.sweetSpotPct != null ? result.sweetSpotPct * 100 : null;
  const sweetColor = tierColor(sweetPct, 38, 30);
  const hardPct = result.hardHitPct != null ? result.hardHitPct * 100 : null;
  const hardColor = tierColor(hardPct, 50, 38);

  // Batter
  const hrpaPct = result.regressedHRRate * 100;
  const hrpaColor = tierColor(hrpaPct, 5, 3);

  // Venue
  const parkColor = tierColor(result.parkFactor, 108, 97);
  const tempColor = result.isDome ? NEUTRAL_BADGE : tierColor(result.tempF, 80, 65);
  const humColor = result.isDome ? NEUTRAL_BADGE : tierColor(result.humidity, 60, 35);

  // Pitcher
  const fbPct = result.pitcherEstFBPct != null ? result.pitcherEstFBPct * 100 : null;
  const fbColor = tierColor(fbPct, 40, 30);
  const phrPct = result.pitcherHRPerBF != null ? result.pitcherHRPerBF * 100 : null;
  const phrColor = tierColor(phrPct, 3.5, 2);

  // Platoon: green if platoon-adjusted rate > base regressed
  const platoonFavorable = result.platoonAdjusted && result.platoonRate != null && result.platoonRate > result.regressedHRRate;
  const platoonColor = platoonFavorable ? GREEN : NEUTRAL_BADGE;

  const blurClass = isLocked ? "blur-[5px] select-none pointer-events-none" : "";
  const handleClick = isLocked ? (onLockedClick ?? (() => {})) : onToggle;

  return (
    <>
      <tr className={`border-b border-border/40 hover:bg-secondary/20 cursor-pointer transition-colors bg-gradient-to-r ${gradientClass} ${isLocked ? "relative" : ""}`} onClick={handleClick}>
        <td className={`py-2.5 px-3 ${blurClass}`}>{/* keep player col for layout but blur */}</td>
        <td className={`py-2.5 px-2 text-xs text-text2 hidden sm:table-cell ${blurClass}`}>{result.game}</td>
        <Cell className={`hidden lg:table-cell ${blurClass}`}>—</Cell>
        <Cell className={`hidden lg:table-cell ${blurClass}`}>—</Cell>
        <Cell className={`hidden lg:table-cell ${blurClass}`}>—</Cell>
        <Cell className={`hidden lg:table-cell ${blurClass}`}>—</Cell>
        <Cell className={`hidden md:table-cell ${blurClass}`}>—</Cell>
        <Cell className={`hidden md:table-cell ${blurClass}`}>—</Cell>
        <Cell className={`hidden md:table-cell ${blurClass}`}>—</Cell>
        <Cell className={`hidden md:table-cell ${blurClass}`}>—</Cell>
        <Cell className={`hidden lg:table-cell ${blurClass}`}>—</Cell>
        <Cell className={`hidden lg:table-cell ${blurClass}`}>—</Cell>
        <Cell className={`hidden lg:table-cell ${blurClass}`}>—</Cell>
        <td className={`py-2.5 px-2 text-center hidden lg:table-cell ${blurClass}`}>—</td>
        <td className="py-2.5 px-2 text-right">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text3 whitespace-nowrap">
            <Lock size={12} /> Locked
          </span>
        </td>
        <td className="py-2.5 px-2 text-center" />
        <td className="py-2.5 px-2 text-center" />
      </tr>
    </>
  );
}

function HRRowFull({ result, rank, isExpanded, onToggle }: {
  result: HRSimulationResult;
  rank: number;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const probPct = (result.hrProbability * 100).toFixed(1);
  const colorClass = hrProbColor(result.hrProbability);
  const gradientClass = hrProbBgGradient(result.hrProbability);
  const conf = confBadge(result.confidence);

  const barrelPct = result.barrelRate != null ? result.barrelRate * 100 : null;
  const barrelColor = tierColor(barrelPct, 12, 8);
  const evColor = tierColor(result.exitVeloAvg, 92, 88);
  const sweetPct = result.sweetSpotPct != null ? result.sweetSpotPct * 100 : null;
  const sweetColor = tierColor(sweetPct, 38, 30);
  const hardPct = result.hardHitPct != null ? result.hardHitPct * 100 : null;
  const hardColor = tierColor(hardPct, 50, 38);

  const hrpaPct = result.regressedHRRate * 100;
  const hrpaColor = tierColor(hrpaPct, 5, 3);

  const parkColor = tierColor(result.parkFactor, 108, 97);
  const tempColor = result.isDome ? NEUTRAL_BADGE : tierColor(result.tempF, 80, 65);
  const humColor = result.isDome ? NEUTRAL_BADGE : tierColor(result.humidity, 60, 35);

  const fbPct = result.pitcherEstFBPct != null ? result.pitcherEstFBPct * 100 : null;
  const fbColor = tierColor(fbPct, 40, 30);
  const phrPct = result.pitcherHRPerBF != null ? result.pitcherHRPerBF * 100 : null;
  const phrColor = tierColor(phrPct, 3.5, 2);

  const platoonFavorable = result.platoonAdjusted && result.platoonRate != null && result.platoonRate > result.regressedHRRate;
  const platoonColor = platoonFavorable ? GREEN : NEUTRAL_BADGE;

  return (
    <>
      <tr className={`border-b border-border/40 hover:bg-secondary/20 cursor-pointer transition-colors bg-gradient-to-r ${gradientClass}`} onClick={onToggle}>
        <td className="py-2.5 px-3">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-text3 w-5">{rank}</span>
            <div>
              <div className="font-medium text-foreground text-sm">{result.batterName}</div>
              <div className="text-[11px] text-text3 flex items-center gap-1">
                {result.batterTeam}
                {result.lineupSlot && (
                  <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-primary/15 text-primary">#{result.lineupSlot}</span>
                )}
              </div>
            </div>
          </div>
        </td>
        <td className="py-2.5 px-2 text-xs text-text2 hidden sm:table-cell">{result.game}</td>

        {/* Statcast */}
        <Cell className="hidden lg:table-cell">
          {barrelPct != null ? colored(barrelPct.toFixed(1) + "%", barrelColor) : <span className={NEUTRAL}>—</span>}
        </Cell>
        <Cell className="hidden lg:table-cell">
          {result.exitVeloAvg ? colored(result.exitVeloAvg.toFixed(1), evColor) : <span className={NEUTRAL}>—</span>}
        </Cell>
        <Cell className="hidden lg:table-cell">
          {sweetPct != null ? colored(sweetPct.toFixed(1) + "%", sweetColor) : <span className={NEUTRAL}>—</span>}
        </Cell>
        <Cell className="hidden lg:table-cell">
          {hardPct != null ? colored(hardPct.toFixed(1) + "%", hardColor) : <span className={NEUTRAL}>—</span>}
        </Cell>

        {/* Batter */}
        <Cell className="hidden md:table-cell">{colored(hrpaPct.toFixed(2) + "%", hrpaColor)}</Cell>
        <Cell className="hidden md:table-cell"><span className="text-foreground">{result.seasonHR}</span></Cell>

        {/* Venue */}
        <Cell className="hidden md:table-cell">{colored(String(result.parkFactor), parkColor)}</Cell>
        <Cell className="hidden md:table-cell">
          {result.isDome ? colored("DOME", NEUTRAL_BADGE) : result.tempF != null ? colored(result.tempF.toFixed(0) + "°", tempColor) : <span className={NEUTRAL}>—</span>}
        </Cell>
        <Cell className="hidden lg:table-cell">
          {result.isDome ? colored("DOME", NEUTRAL_BADGE) : result.humidity != null ? colored(result.humidity.toFixed(0) + "%", humColor) : <span className={NEUTRAL}>—</span>}
        </Cell>

        {/* Pitcher */}
        <Cell className="hidden lg:table-cell">
          {fbPct != null ? colored(fbPct.toFixed(0) + "%", fbColor) : <span className={NEUTRAL}>—</span>}
        </Cell>
        <Cell className="hidden lg:table-cell">
          {phrPct != null ? colored(phrPct.toFixed(2) + "%", phrColor) : <span className={NEUTRAL}>—</span>}
        </Cell>

        {/* Matchup */}
        <td className="py-2.5 px-2 text-center hidden lg:table-cell">
          {result.platoonAdjusted ? (
            <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-mono ${platoonColor}`}>
              {result.oppPitcherHand === "L" ? "vL" : "vR"} {(result.platoonRate! * 100).toFixed(1)}%
            </span>
          ) : <span className={NEUTRAL}>—</span>}
        </td>

        {/* Result */}
        <td className="py-2.5 px-2 text-right">
          <span className={`inline-block px-2.5 py-1 rounded-lg font-mono font-bold text-sm ${colorClass}`}>{probPct}%</span>
        </td>
        <td className="py-2.5 px-2 text-center">
          <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-semibold uppercase tracking-wider border ${conf}`}>{result.confidence}</span>
        </td>
        <td className="py-2.5 px-2 text-center">
          {isExpanded ? <ChevronUp size={14} className="text-text3" /> : <ChevronDown size={14} className="text-text3" />}
        </td>
      </tr>
      {isExpanded && (
        <tr><td colSpan={16}><HRDetailPanel result={result} /></td></tr>
      )}
    </>
  );
}
