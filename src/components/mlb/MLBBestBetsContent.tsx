import { useMemo, useState } from "react";
import { useSubscription } from "@/hooks/useSubscription";

import { useMLBPitcherData, useMLBTeamBatting, useMLBGameLogs } from "@/hooks/useMLBData";
import { useMLBDailyProps } from "@/hooks/useMLBDailyProps";
import { useMLBLineupData } from "@/hooks/useMLBLineupData";
import { useMLBBatterData } from "@/hooks/useMLBBatterData";
import { buildPrediction } from "@/lib/mlb/simulation";
import { simulateBatterProp, getPitcherRateForBatterProp, getPitcherSplitRateForBatterProp } from "@/lib/mlb/batterSimulation";
import { normalizeTeam, TEAM_ALIASES, DEFAULT_PARK_FACTORS, DEFAULT_HIT_PARK_FACTORS, DEFAULT_K_PARK_FACTORS } from "@/lib/mlb/constants";
import { MLBBestBetsTable, type MLBBestBetRow } from "./MLBBestBetsTable";
import { BATTER_STAT_LABELS, type BatterStatType } from "@/lib/mlb/batterTypes";
import { useAuth } from "@/hooks/useAuth";
import { downloadCsv } from "@/lib/csvExport";
import { Download } from "lucide-react";
import { MultiSelect } from "@/components/ui/multi-select";

const CSV_DOWNLOAD_EMAIL = "jiajakelasala@gmail.com";

function normalizeOddsTeamToAbbr(team: string): string {
  if (TEAM_ALIASES[team]) return TEAM_ALIASES[team];
  return normalizeTeam(team);
}

// Jaro-Winkler similarity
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

function findBestPitcherMatch(
  apiName: string,
  pitcherNames: string[],
  pitcherData: Record<string, any>,
  propTeamHome: string,
  propTeamAway: string,
): string | null {
  let bestName: string | null = null;
  let bestScore = 0;
  const homeAbbr = normalizeOddsTeamToAbbr(propTeamHome);
  const awayAbbr = normalizeOddsTeamToAbbr(propTeamAway);

  for (const name of pitcherNames) {
    const score = jaroWinkler(apiName, name);
    if (score < 0.85) continue;
    const seasons = pitcherData[name];
    const latestTeam = [...seasons].sort((a: any, b: any) => b.season - a.season)[0]?.team || "";
    const normalizedTeam = normalizeOddsTeamToAbbr(latestTeam);
    const teamMatch = normalizedTeam === homeAbbr || normalizedTeam === awayAbbr;
    const adjustedScore = teamMatch ? score + 0.1 : score;
    if (adjustedScore > bestScore) {
      bestScore = adjustedScore;
      bestName = name;
    }
  }
  return bestName;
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
    const adjustedScore = teamMatch ? score + 0.1 : score;
    if (adjustedScore > bestScore) {
      bestScore = adjustedScore;
      bestName = name;
    }
  }
  return bestName;
}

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

export default function MLBBestBetsContent({ onRowClick }: { onRowClick?: (row: MLBBestBetRow) => void }) {
  const { data: pitcherData, isLoading: pdLoading } = useMLBPitcherData();
  const { data: teamBatting, isLoading: tbLoading } = useMLBTeamBatting();
  const { data: gameLogs, isLoading: glLoading } = useMLBGameLogs();
  const { data: propsData, isLoading: propsLoading, error: propsError } = useMLBDailyProps();
  const { data: lineupData, isLoading: lineupLoading } = useMLBLineupData();
  const { data: batterData, isLoading: bdLoading } = useMLBBatterData();
  const { user } = useAuth();
  const { tier, loading: tierLoading } = useSubscription();
  const canDownloadCsv = user?.email?.toLowerCase() === CSV_DOWNLOAD_EMAIL;

  const handleDownloadCsv = () => {
    const headers = [
      "Player","Type","Team","Opponent","Game","GameDate","Stat","Line","Projected","Edge",
      "Direction","OverProb","UnderProb","Confidence","OverOdds","UnderOdds","OppPitcher","PlatoonUsed","LineupConfirmed",
    ];
    const rows = filteredRows.map(r => [
      r.pitcherName, r.propCategory ?? "", r.pitcherTeam, r.oppTeam, r.game, r.gameDate, r.stat,
      r.line, r.projected.toFixed(2), r.edge.toFixed(2), r.direction,
      (r.overProb * 100).toFixed(1) + "%", (r.underProb * 100).toFixed(1) + "%",
      r.confidence, r.overOdds ?? "", r.underOdds ?? "",
      r.batterSim?.oppPitcher ?? "", r.platoonUsed ? "yes" : "no", r.teamKSource === "lineup" ? "yes" : "no",
    ]);
    const today = new Date().toISOString().slice(0, 10);
    downloadCsv(`mlb-best-bets-${today}.csv`, headers, rows);
  };

  const [statFilter, setStatFilter] = useState("");
  const [confidenceFilter, setConfidenceFilter] = useState("");
  const [propTypeFilter, setPropTypeFilter] = useState<"all" | "pitcher" | "batter">("all");
  const [minOdds, setMinOdds] = useState<string>("");
  const [gameFilter, setGameFilter] = useState<string[]>([]);

  const rows: MLBBestBetRow[] = useMemo(() => {
    const results: MLBBestBetRow[] = [];

    // ── Pitcher props ──
    if (pitcherData && propsData?.pitcherProps?.length) {
      const pitcherNames = Object.keys(pitcherData);

      for (const prop of propsData.pitcherProps) {
        if (!prop.pitcher_name || !prop.stat_type || prop.line == null) continue;

        const matchedName = findBestPitcherMatch(
          prop.pitcher_name!, pitcherNames, pitcherData, prop.home_team, prop.away_team,
        );
        if (!matchedName) continue;

        const seasons = pitcherData[matchedName];
        const latestSeason = [...seasons].sort((a, b) => b.season - a.season)[0];
        const pitcherTeam = normalizeOddsTeamToAbbr(latestSeason?.team || "");
        const homeAbbr = normalizeOddsTeamToAbbr(prop.home_team);
        const awayAbbr = normalizeOddsTeamToAbbr(prop.away_team);
        const oppTeam = pitcherTeam === homeAbbr ? awayAbbr : homeAbbr;

        let lineupInput = null;
        if (lineupData) {
          const propDate = prop.commence_time ? new Date(prop.commence_time).toISOString().slice(0, 10) : null;
          const gameEntry = Object.values(lineupData).find(g => {
            const gHome = g.homeTeam;
            const gAway = g.awayTeam;
            const teamsMatch = (gHome === pitcherTeam && gAway === oppTeam) || (gHome === oppTeam && gAway === pitcherTeam);
            if (!teamsMatch) return false;
            if (!propDate) return true;
            const gameDate = g.gameDate ? g.gameDate.slice(0, 10) : null;
            return gameDate === propDate;
          });
          if (gameEntry) {
            const pitcherIsHome = gameEntry.homeTeam === pitcherTeam;
            const opposingLineup = pitcherIsHome ? gameEntry.awayLineup : gameEntry.homeLineup;
            const splits = pitcherIsHome ? gameEntry.homePitcherSplits : gameEntry.awayPitcherSplits;
            if (opposingLineup || splits) {
              lineupInput = {
                lineupKRate: opposingLineup?.lineupKRate ?? null,
                pitcherSplits: splits ?? null,
                leftyCount: opposingLineup?.leftyCount ?? 0,
                rightyCount: opposingLineup?.rightyCount ?? 0,
              };
            }
          }
        }

        const pred = buildPrediction(matchedName, pitcherTeam, oppTeam, "", pitcherData, teamBatting?.kRates ?? null, teamBatting?.hRates ?? null, gameLogs, lineupInput);
        if (!pred) continue;

        const isKProp = prop.stat_type === "pitcher_strikeouts";
        const expected = isKProp ? pred.expectedK : pred.expectedH;
        const overProbs = isKProp ? pred.kOverProbs : pred.hOverProbs;
        const lineVal = prop.line;
        const closestLine = Object.keys(overProbs).map(Number).sort((a, b) => Math.abs(a - lineVal) - Math.abs(b - lineVal))[0];
        const overProb = closestLine != null ? overProbs[closestLine] : 0.5;
        const underProb = 1 - overProb;
        const edge = expected - lineVal;
        const direction: "OVER" | "UNDER" = edge >= 0 ? "OVER" : "UNDER";
        const prob = direction === "OVER" ? overProb : underProb;

        // Confidence thresholds calibrated for pitcher prop scale (K's: 0–10, hits: 0–9).
        // Edge thresholds are absolute, not normalized — adjust if changing prop types.
        let confidence: "high" | "medium" | "low" = "low";
        if (prob >= 0.65 && Math.abs(edge) >= 1.0) confidence = "high";
        else if (prob >= 0.55 && Math.abs(edge) >= 0.5) confidence = "medium";
        if (overProb >= 0.90 || underProb >= 0.90) continue;

        results.push({
          pitcherName: matchedName,
          apiName: prop.pitcher_name || "",
          game: `${prop.away_team} @ ${prop.home_team}`,
          gameDate: formatGameDate(prop.commence_time),
          stat: isKProp ? "strikeouts" : "hits_allowed",
          line: lineVal,
          projected: expected,
          edge,
          overProb,
          underProb,
          confidence,
          direction,
          overOdds: prop.over_odds,
          underOdds: prop.under_odds,
          pitcherTeam,
          oppTeam,
          teamKSource: pred.teamKSource,
          platoonUsed: pred.platoonUsed,
          propCategory: "pitcher",
        });
      }
    }

    // ── Batter props ──
    if (batterData && propsData?.batterProps?.length) {
      const batterNames = Object.keys(batterData);

      for (const prop of propsData.batterProps) {
        if (!prop.pitcher_name || !prop.stat_type || prop.line == null) continue;
        const stat = prop.stat_type as BatterStatType;
        if (!BATTER_STAT_LABELS[stat]) continue;

        const matchedName = findBestBatterMatch(
          prop.pitcher_name, batterNames, batterData, prop.home_team, prop.away_team,
        );
        if (!matchedName) continue;
        const batter = batterData[matchedName];
        if (!batter) continue;

        const homeAbbr = normalizeOddsTeamToAbbr(prop.home_team);
        const awayAbbr = normalizeOddsTeamToAbbr(prop.away_team);
        const batterTeam = normalizeOddsTeamToAbbr(batter.team);
        const oppTeam = batterTeam === homeAbbr ? awayAbbr : homeAbbr;

        // Lineup slot + opposing pitcher (from lineup data if available)
        let lineupSlot: number | null = null;
        let oppPitcherName: string | null = null;
        let oppPitcherHand: "L" | "R" | null = null;
        let oppPitcherSplits: any | null = null;
        let usedLineup = false;
        if (lineupData) {
          const propDate = prop.commence_time ? new Date(prop.commence_time).toISOString().slice(0, 10) : null;
          const gameEntry = Object.values(lineupData).find(g => {
            const teamsMatch = (g.homeTeam === batterTeam && g.awayTeam === oppTeam) ||
              (g.homeTeam === oppTeam && g.awayTeam === batterTeam);
            if (!teamsMatch) return false;
            if (!propDate) return true;
            const gameDate = g.gameDate ? g.gameDate.slice(0, 10) : null;
            return gameDate === propDate;
          });
          if (gameEntry) {
            const batterIsHome = gameEntry.homeTeam === batterTeam;
            const lineup = batterIsHome ? gameEntry.homeLineup : gameEntry.awayLineup;
            oppPitcherName = batterIsHome ? gameEntry.awayPitcher : gameEntry.homePitcher;
            oppPitcherHand = batterIsHome
              ? (gameEntry.awayPitcherHand || null)
              : (gameEntry.homePitcherHand || null);
            oppPitcherSplits = batterIsHome ? gameEntry.awayPitcherSplits : gameEntry.homePitcherSplits;

            // Mark lineup as used when confirmed, even if specific batter match fails
            if (lineup?.confirmed || oppPitcherName || oppPitcherSplits) usedLineup = true;

            if (lineup?.batters?.length) {
              const targetLower = matchedName.toLowerCase();
              const targetLast = matchedName.split(" ").pop()?.toLowerCase() || "";
              const targetFirst = matchedName.split(" ")[0]?.toLowerCase() || "";

              let idx = lineup.batters.findIndex(b => b.name.toLowerCase() === targetLower);

              if (idx < 0 && targetLast.length > 2) {
                const matches = lineup.batters
                  .map((b, i) => ({ b, i }))
                  .filter(({ b }) => {
                    const bLast = b.name.split(" ").pop()?.toLowerCase() || "";
                    const bFirst = b.name.split(" ")[0]?.toLowerCase() || "";
                    return bLast === targetLast && bFirst[0] === targetFirst[0];
                  });
                if (matches.length === 1) idx = matches[0].i;
              }

              if (idx < 0 && targetLast.length > 3) {
                const matches = lineup.batters
                  .map((b, i) => ({ b, i }))
                  .filter(({ b }) => b.name.split(" ").pop()?.toLowerCase() === targetLast);
                if (matches.length === 1) idx = matches[0].i;
              }

              if (idx >= 0) {
                lineupSlot = idx + 1;
                usedLineup = true;
              }
            }
          }
        }

        // Fallback: default pitcher hand to "R" (~70% of MLB) when unknown — better than disabling platoon
        if (!oppPitcherHand && oppPitcherName) {
          oppPitcherHand = "R";
        }

        // Opposing pitcher rate-allowed
        let oppPitcherRate: number | null = null;
        if (oppPitcherName) {
          oppPitcherRate = getPitcherSplitRateForBatterProp(stat, oppPitcherSplits, batter.batSide, oppPitcherHand);
        }
        if (oppPitcherRate == null && oppPitcherName && pitcherData) {
          // Best pitcher match
          const pitcherNames = Object.keys(pitcherData);
          const matchedPitcher = findBestPitcherMatch(
            oppPitcherName, pitcherNames, pitcherData, prop.home_team, prop.away_team,
          );
          if (matchedPitcher) {
            oppPitcherRate = getPitcherRateForBatterProp(stat, pitcherData, matchedPitcher, gameLogs);
          }
        }

        // Park factor (game is at home team's park)
        const parkFactor = stat === "batter_strikeouts"
          ? (DEFAULT_K_PARK_FACTORS[homeAbbr] || 100)
          : (DEFAULT_HIT_PARK_FACTORS[homeAbbr] || 100);

        try {
          const sim = simulateBatterProp({
            batter,
            stat,
            line: prop.line,
            lineupSlot,
            oppPitcherHand,
            oppPitcherRateAllowed: oppPitcherRate,
            parkFactor,
          });

          if (sim.overProb >= 0.90 || sim.underProb >= 0.90) continue;

          // Attach context for click-through
          sim.oppTeam = oppTeam;
          sim.oppPitcher = oppPitcherName;

          results.push({
            pitcherName: matchedName,
            apiName: prop.pitcher_name,
            game: `${prop.away_team} @ ${prop.home_team}`,
            gameDate: formatGameDate(prop.commence_time),
            stat,
            line: prop.line,
            projected: sim.projected,
            edge: sim.edge,
            overProb: sim.overProb,
            underProb: sim.underProb,
            confidence: sim.confidence,
            direction: sim.direction,
            overOdds: prop.over_odds,
            underOdds: prop.under_odds,
            pitcherTeam: batterTeam,
            oppTeam,
            teamKSource: usedLineup ? "lineup" : "team",
            platoonUsed: sim.platoonAdjusted,
            propCategory: "batter",
            batterSim: sim,
          });
        } catch {
          /* skip on simulation error */
        }
      }
    }

    const confOrder = { high: 3, medium: 2, low: 1 };
    results.sort((a, b) => {
      const c = confOrder[b.confidence] - confOrder[a.confidence];
      if (c !== 0) return c;
      return Math.max(b.overProb, b.underProb) - Math.max(a.overProb, a.underProb);
    });
    return results;
  }, [pitcherData, teamBatting, gameLogs, propsData, lineupData, batterData]);

  const filteredRows = useMemo(() => {
    let r = rows;
    if (propTypeFilter !== "all") r = r.filter(x => x.propCategory === propTypeFilter);
    if (gameFilter.length > 0) r = r.filter(x => gameFilter.includes(x.game));
    const minOddsNum = minOdds === "" ? null : Number(minOdds);
    if (minOddsNum != null && !Number.isNaN(minOddsNum)) {
      r = r.filter(x => {
        const o = x.direction === "OVER" ? x.overOdds : x.underOdds;
        return o != null && o >= minOddsNum;
      });
    }
    return r;
  }, [rows, propTypeFilter, minOdds, gameFilter]);

  const gameOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of rows) if (!seen.has(r.game)) seen.set(r.game, r.gameDate);
    return Array.from(seen.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [rows]);

  // Core data required to show anything: props + at least one player dataset.
  // Gate on data-presence so cached data never reverts to a spinner on tab switches.
  const coreLoading = (!propsData && propsLoading) || (!pitcherData && !batterData && pdLoading && bdLoading);
  // Secondary data that enhances but isn't required
  const secondaryLoading = tbLoading || glLoading || lineupLoading;

  if (coreLoading) {
    return (
      <div className="text-center text-text3 py-20">
        <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin mx-auto mb-2.5" />
        Loading MLB data...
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

  if (!pitcherData) {
    return (
      <div className="bg-card border border-border rounded-2xl p-10 text-center">
        <p className="text-text2 mb-4">No pitcher data uploaded yet.</p>
        <p className="text-text3 text-sm">Ask admin to upload pitcher stats CSV.</p>
      </div>
    );
  }

  const pitcherCount = rows.filter(r => r.propCategory === "pitcher").length;
  const batterCount = rows.filter(r => r.propCategory === "batter").length;

  return (
    <>



      {tier !== 'free' && (
        <div className="bg-card border border-border rounded-2xl p-5 mb-5">
          <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-4">Filters</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-text2 mb-1.5">Prop Type</label>
              <div className="flex gap-1 bg-surface2 border border-border rounded-[10px] p-1">
                {([
                  { id: "all", label: "All" },
                  { id: "pitcher", label: "Pitcher" },
                  { id: "batter", label: "Batter" },
                ] as const).map(opt => (
                  <button
                    key={opt.id}
                    onClick={() => setPropTypeFilter(opt.id)}
                    className={`flex-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-all border-none cursor-pointer ${
                      propTypeFilter === opt.id
                        ? "bg-primary text-primary-foreground shadow-md"
                        : "text-muted-foreground hover:text-foreground bg-transparent"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-text2 mb-1.5">Games</label>
              <MultiSelect
                options={gameOptions.map(([g, d]) => ({ value: g, label: g, sublabel: d }))}
                selected={gameFilter}
                onChange={setGameFilter}
                allLabel={`All Games (${gameOptions.length})`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text2 mb-1.5">Stat Type</label>
              <select value={statFilter} onChange={(e) => setStatFilter(e.target.value)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-2.5 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm">
                <option value="">All Stats</option>
                <option value="strikeouts">Pitcher K's</option>
                <option value="hits_allowed">Hits Allowed</option>
                <option value="batter_hits">Hits</option>
                <option value="batter_total_bases">Total Bases</option>
                <option value="batter_strikeouts">Batter K's</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-text2 mb-1.5">Confidence</label>
              <select value={confidenceFilter} onChange={(e) => setConfidenceFilter(e.target.value)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-2.5 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm">
                <option value="">All</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-text2 mb-1.5">Min Odds</label>
              <select value={minOdds} onChange={(e) => setMinOdds(e.target.value)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-2.5 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm">
                <option value="">Any</option>
                <option value="-300">-300 or better</option>
                <option value="-250">-250 or better</option>
                <option value="-200">-200 or better</option>
                <option value="-150">-150 or better</option>
                <option value="-120">-120 or better</option>
                <option value="-110">-110 or better</option>
                <option value="100">+100 or better</option>
                <option value="120">+120 or better</option>
                <option value="150">+150 or better</option>
                <option value="200">+200 or better</option>
              </select>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between mb-4 px-1">
        <span className="text-text3 text-sm">
          {filteredRows.length} props analyzed
          <span className="text-text3/60 ml-1">
            ({pitcherCount} pitcher, {batterCount} batter)
          </span>
          {propsData?.lastUpdated && (
            <span className="text-text3/60 ml-2">
              · updated {new Date(propsData.lastUpdated).toLocaleString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, month: "short", day: "numeric" })}
            </span>
          )}
        </span>
        <div className="flex items-center gap-3">
          {filteredRows.length > 0 && <span className="text-text3 text-xs">{filteredRows.filter(r => r.confidence === "high").length} high confidence</span>}
          {canDownloadCsv && filteredRows.length > 0 && (
            <button
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-secondary text-text2 hover:bg-secondary/80 transition-colors"
            >
              <Download size={12} /> CSV
            </button>
          )}
        </div>
      </div>

      {filteredRows.length === 0 && !propsData?.props?.length && (
        <div className="bg-card border border-border rounded-2xl p-10 text-center mb-5">
          <p className="text-text2 mb-2">No upcoming games with prop lines available</p>
          <p className="text-text3 text-sm">Lines refresh several times daily.</p>
        </div>
      )}

      {secondaryLoading && (
        <div className="flex items-center gap-2 text-[11px] text-text3 mb-2 px-1">
          <div className="w-3 h-3 border-2 border-border border-t-primary rounded-full animate-spin" />
          Enriching with lineup & matchup data...
        </div>
      )}

      {tierLoading ? (
        <div className="text-center py-10 text-text3">
          <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin mx-auto mb-2" />
          Loading...
        </div>
      ) : (
        <MLBBestBetsTable rows={filteredRows} statFilter={statFilter} confidenceFilter={confidenceFilter} onRowClick={onRowClick} tier={tier} />
      )}

      <div className="flex flex-wrap items-center gap-4 mt-3 px-1">
        <div className="flex items-center gap-1.5 text-[11px] text-text3">
          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-primary/15 text-primary">PIT</span>
          Pitcher prop
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-text3">
          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-accent/15 text-accent">BAT</span>
          Batter prop
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-text3">
          <span className="inline-block w-2 h-2 rounded-full bg-nba-green" />
          Confirmed lineup
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-text3">
          <span className="text-[9px] font-bold text-primary uppercase tracking-wider">L/R</span>
          Platoon splits active
        </div>
      </div>
    </>
  );
}
