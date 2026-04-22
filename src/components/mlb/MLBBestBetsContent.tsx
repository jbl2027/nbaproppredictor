import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { useMLBPitcherData, useMLBTeamBatting, useMLBGameLogs } from "@/hooks/useMLBData";
import { useMLBDailyProps } from "@/hooks/useMLBDailyProps";
import { useMLBLineupData } from "@/hooks/useMLBLineupData";
import { buildPrediction } from "@/lib/mlb/simulation";
import { normalizeTeam, TEAM_ALIASES } from "@/lib/mlb/constants";
import { MLBBestBetsTable, type MLBBestBetRow } from "./MLBBestBetsTable";

function normalizeOddsTeamToAbbr(team: string): string {
  if (TEAM_ALIASES[team]) return TEAM_ALIASES[team];
  return normalizeTeam(team);
}

// Jaro-Winkler similarity function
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
  propTeamAway: string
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

  const [statFilter, setStatFilter] = useState("");
  const [confidenceFilter, setConfidenceFilter] = useState("");

  const rows: MLBBestBetRow[] = useMemo(() => {
    if (!pitcherData || !propsData?.props?.length) return [];

    const pitcherNames = Object.keys(pitcherData);
    const results: MLBBestBetRow[] = [];

    for (const prop of propsData.props) {
      if (!prop.pitcher_name || !prop.stat_type || prop.line == null) continue;

      const matchedName = findBestPitcherMatch(
        prop.pitcher_name!,
        pitcherNames,
        pitcherData,
        prop.home_team,
        prop.away_team
      );
      if (!matchedName) continue;

      const seasons = pitcherData[matchedName];
      const latestSeason = [...seasons].sort((a, b) => b.season - a.season)[0];
      const pitcherTeam = normalizeOddsTeamToAbbr(latestSeason?.team || "");

      const homeAbbr = normalizeOddsTeamToAbbr(prop.home_team);
      const awayAbbr = normalizeOddsTeamToAbbr(prop.away_team);
      const oppTeam = pitcherTeam === homeAbbr ? awayAbbr : homeAbbr;

      // Find matching game in lineup data
      let lineupInput = null;
      if (lineupData) {
        const gameEntry = Object.values(lineupData).find(g => {
          const gHome = g.homeTeam;
          const gAway = g.awayTeam;
          return (gHome === pitcherTeam && gAway === oppTeam) || (gHome === oppTeam && gAway === pitcherTeam);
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

      const pred = buildPrediction(matchedName, pitcherTeam, oppTeam, "", pitcherData, teamBatting, gameLogs, lineupInput);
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
        oppTeam: oppTeam,
        teamKSource: pred.teamKSource,
        platoonUsed: pred.platoonUsed,
      });
    }

    const confOrder = { high: 3, medium: 2, low: 1 };
    results.sort((a, b) => {
      const c = confOrder[b.confidence] - confOrder[a.confidence];
      if (c !== 0) return c;
      return Math.max(b.overProb, b.underProb) - Math.max(a.overProb, a.underProb);
    });
    return results;
  }, [pitcherData, teamBatting, gameLogs, propsData, lineupData]);

  const isLoading = pdLoading || tbLoading || glLoading || propsLoading || lineupLoading;

  if (isLoading) {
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

  return (
    <>
      <div className="bg-primary/10 border border-primary/30 rounded-2xl p-4 mb-5 flex items-center gap-3">
        <Badge className="bg-primary text-primary-foreground text-xs font-bold px-2.5 py-0.5">BETA</Badge>
        <p className="text-sm text-text2">
          MLB projections are <span className="font-semibold text-foreground">free for all users</span> while our model calibrates for the 2026 season. Enjoy full access!
        </p>
      </div>

      <div className="bg-card border border-border rounded-2xl p-5 mb-5">
        <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-4">Filters</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-text2 mb-1.5">Stat Type</label>
            <select value={statFilter} onChange={(e) => setStatFilter(e.target.value)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-2.5 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm">
              <option value="">All Stats</option>
              <option value="strikeouts">Strikeouts</option>
              <option value="hits_allowed">Hits Allowed</option>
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
        </div>
      </div>

      <div className="flex items-center justify-between mb-4 px-1">
        <span className="text-text3 text-sm">
          {rows.length} props analyzed
          {propsData?.lastUpdated && (
            <span className="text-text3/60 ml-2">
              · updated {new Date(propsData.lastUpdated).toLocaleString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, month: "short", day: "numeric" })}
            </span>
          )}
        </span>
        {rows.length > 0 && <span className="text-text3 text-xs">{rows.filter(r => r.confidence === "high").length} high confidence</span>}
      </div>

      {rows.length === 0 && !propsData?.props?.length && (
        <div className="bg-card border border-border rounded-2xl p-10 text-center mb-5">
          <p className="text-text2 mb-2">No upcoming games with pitcher prop lines available</p>
          <p className="text-text3 text-sm">Lines refresh at 9 AM, 5 PM, and 11 PM ET.</p>
        </div>
      )}

      <MLBBestBetsTable rows={rows} statFilter={statFilter} confidenceFilter={confidenceFilter} onRowClick={onRowClick} />

      <div className="flex flex-wrap items-center gap-4 mt-3 px-1">
        <div className="flex items-center gap-1.5 text-[11px] text-text3">
          <span className="inline-block w-2 h-2 rounded-full bg-nba-green" />
          Confirmed lineup
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-text3">
          <span className="text-[9px] font-bold text-primary uppercase tracking-wider">L/R</span>
          Platoon splits active
        </div>
        <div className="text-[11px] text-text3/50">
          No indicator = using team season averages
        </div>
      </div>
    </>
  );
}
