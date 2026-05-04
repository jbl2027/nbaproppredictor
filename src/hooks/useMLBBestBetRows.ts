import { useMemo } from "react";
import { useMLBPitcherData, useMLBTeamBatting, useMLBGameLogs } from "@/hooks/useMLBData";
import { useMLBDailyProps } from "@/hooks/useMLBDailyProps";
import { useMLBLineupData } from "@/hooks/useMLBLineupData";
import { useMLBBatterData } from "@/hooks/useMLBBatterData";
import { buildPrediction } from "@/lib/mlb/simulation";
import { simulateBatterProp, getPitcherRateForBatterProp, getPitcherSplitRateForBatterProp } from "@/lib/mlb/batterSimulation";
import { normalizeTeam, TEAM_ALIASES, DEFAULT_HIT_PARK_FACTORS, DEFAULT_K_PARK_FACTORS } from "@/lib/mlb/constants";
import { BATTER_STAT_LABELS, type BatterStatType } from "@/lib/mlb/batterTypes";
import type { MLBBestBetRow } from "@/components/mlb/MLBBestBetsTable";

function normalizeOddsTeamToAbbr(team: string): string {
  if (TEAM_ALIASES[team]) return TEAM_ALIASES[team];
  return normalizeTeam(team);
}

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

function findBestPitcherMatch(apiName: string, pitcherNames: string[], pitcherData: Record<string, any>, h: string, a: string): string | null {
  let bestName: string | null = null;
  let bestScore = 0;
  const homeAbbr = normalizeOddsTeamToAbbr(h);
  const awayAbbr = normalizeOddsTeamToAbbr(a);
  for (const name of pitcherNames) {
    const score = jaroWinkler(apiName, name);
    if (score < 0.85) continue;
    const seasons = pitcherData[name];
    const latestTeam = [...seasons].sort((x: any, y: any) => y.season - x.season)[0]?.team || "";
    const teamMatch = normalizeOddsTeamToAbbr(latestTeam) === homeAbbr || normalizeOddsTeamToAbbr(latestTeam) === awayAbbr;
    const adj = teamMatch ? score + 0.1 : score;
    if (adj > bestScore) { bestScore = adj; bestName = name; }
  }
  return bestName;
}

function findBestBatterMatch(apiName: string, batterNames: string[], batterData: Record<string, any>, h: string, a: string): string | null {
  let bestName: string | null = null;
  let bestScore = 0;
  const homeAbbr = normalizeOddsTeamToAbbr(h);
  const awayAbbr = normalizeOddsTeamToAbbr(a);
  for (const name of batterNames) {
    const score = jaroWinkler(apiName, name);
    if (score < 0.85) continue;
    const team = normalizeOddsTeamToAbbr(batterData[name]?.team || "");
    const teamMatch = team === homeAbbr || team === awayAbbr;
    const adj = teamMatch ? score + 0.1 : score;
    if (adj > bestScore) { bestScore = adj; bestName = name; }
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

export interface MLBBestBetsState {
  rows: MLBBestBetRow[];
  isLoading: boolean;
  error: unknown;
}

export function useMLBBestBetRows(enabled: boolean = true): MLBBestBetsState {
  const { data: pitcherData, isLoading: pdLoading } = useMLBPitcherData();
  const { data: teamBatting, isLoading: tbLoading } = useMLBTeamBatting();
  const { data: gameLogs, isLoading: glLoading } = useMLBGameLogs();
  const { data: propsData, isLoading: propsLoading, error: propsError } = useMLBDailyProps();
  const { data: lineupData, isLoading: lineupLoading } = useMLBLineupData();
  const { data: batterData, isLoading: bdLoading } = useMLBBatterData();

  const rows = useMemo<MLBBestBetRow[]>(() => {
    if (!enabled) return [];
    const results: MLBBestBetRow[] = [];

    if (pitcherData && propsData?.pitcherProps?.length) {
      const pitcherNames = Object.keys(pitcherData);
      for (const prop of propsData.pitcherProps) {
        if (!prop.pitcher_name || !prop.stat_type || prop.line == null) continue;
        const matchedName = findBestPitcherMatch(prop.pitcher_name, pitcherNames, pitcherData, prop.home_team, prop.away_team);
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
            const teamsMatch = (g.homeTeam === pitcherTeam && g.awayTeam === oppTeam) || (g.homeTeam === oppTeam && g.awayTeam === pitcherTeam);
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
        // Pick direction by higher probability so stored win_prob is always >= 50%.
        const direction: "OVER" | "UNDER" = overProb >= underProb ? "OVER" : "UNDER";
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
          line: lineVal, projected: expected, edge, overProb, underProb, confidence, direction,
          overOdds: prop.over_odds, underOdds: prop.under_odds,
          pitcherTeam, oppTeam,
          teamKSource: pred.teamKSource, platoonUsed: pred.platoonUsed,
          propCategory: "pitcher",
        });
      }
    }

    if (batterData && propsData?.batterProps?.length) {
      const batterNames = Object.keys(batterData);
      for (const prop of propsData.batterProps) {
        if (!prop.pitcher_name || !prop.stat_type || prop.line == null) continue;
        const stat = prop.stat_type as BatterStatType;
        if (!BATTER_STAT_LABELS[stat]) continue;

        const matchedName = findBestBatterMatch(prop.pitcher_name, batterNames, batterData, prop.home_team, prop.away_team);
        if (!matchedName) continue;
        const batter = batterData[matchedName];
        if (!batter) continue;

        const homeAbbr = normalizeOddsTeamToAbbr(prop.home_team);
        const awayAbbr = normalizeOddsTeamToAbbr(prop.away_team);
        const batterTeam = normalizeOddsTeamToAbbr(batter.team);
        const oppTeam = batterTeam === homeAbbr ? awayAbbr : homeAbbr;

        let lineupSlot: number | null = null;
        let oppPitcherName: string | null = null;
        let oppPitcherHand: "L" | "R" | null = null;
        let oppPitcherSplits: any | null = null;
        let usedLineup = false;
        if (lineupData) {
          const propDate = prop.commence_time ? new Date(prop.commence_time).toISOString().slice(0, 10) : null;
          const gameEntry = Object.values(lineupData).find(g => {
            const teamsMatch = (g.homeTeam === batterTeam && g.awayTeam === oppTeam) || (g.homeTeam === oppTeam && g.awayTeam === batterTeam);
            if (!teamsMatch) return false;
            if (!propDate) return true;
            const gameDate = g.gameDate ? g.gameDate.slice(0, 10) : null;
            return gameDate === propDate;
          });
          if (gameEntry) {
            const batterIsHome = gameEntry.homeTeam === batterTeam;
            const lineup = batterIsHome ? gameEntry.homeLineup : gameEntry.awayLineup;
            oppPitcherName = batterIsHome ? gameEntry.awayPitcher : gameEntry.homePitcher;
            oppPitcherHand = batterIsHome ? (gameEntry.awayPitcherHand || null) : (gameEntry.homePitcherHand || null);
            oppPitcherSplits = batterIsHome ? gameEntry.awayPitcherSplits : gameEntry.homePitcherSplits;
            if (lineup?.confirmed || oppPitcherName || oppPitcherSplits) usedLineup = true;
            if (lineup?.batters?.length) {
              const targetLower = matchedName.toLowerCase();
              const targetLast = matchedName.split(" ").pop()?.toLowerCase() || "";
              const targetFirst = matchedName.split(" ")[0]?.toLowerCase() || "";
              let idx = lineup.batters.findIndex(b => b.name.toLowerCase() === targetLower);
              if (idx < 0 && targetLast.length > 2) {
                const matches = lineup.batters.map((b, i) => ({ b, i })).filter(({ b }) => {
                  const bLast = b.name.split(" ").pop()?.toLowerCase() || "";
                  const bFirst = b.name.split(" ")[0]?.toLowerCase() || "";
                  return bLast === targetLast && bFirst[0] === targetFirst[0];
                });
                if (matches.length === 1) idx = matches[0].i;
              }
              if (idx < 0 && targetLast.length > 3) {
                const matches = lineup.batters.map((b, i) => ({ b, i })).filter(({ b }) => b.name.split(" ").pop()?.toLowerCase() === targetLast);
                if (matches.length === 1) idx = matches[0].i;
              }
              if (idx >= 0) { lineupSlot = idx + 1; usedLineup = true; }
            }
          }
        }

        if (!oppPitcherHand && oppPitcherName) oppPitcherHand = "R";

        let oppPitcherRate: number | null = null;
        if (oppPitcherName) {
          oppPitcherRate = getPitcherSplitRateForBatterProp(stat, oppPitcherSplits, batter.batSide, oppPitcherHand);
        }
        if (oppPitcherRate == null && oppPitcherName && pitcherData) {
          const pitcherNames = Object.keys(pitcherData);
          const matchedPitcher = findBestPitcherMatch(oppPitcherName, pitcherNames, pitcherData, prop.home_team, prop.away_team);
          if (matchedPitcher) {
            oppPitcherRate = getPitcherRateForBatterProp(stat, pitcherData, matchedPitcher, gameLogs);
          }
        }

        const parkFactor = stat === "batter_strikeouts"
          ? (DEFAULT_K_PARK_FACTORS[homeAbbr] || 100)
          : (DEFAULT_HIT_PARK_FACTORS[homeAbbr] || 100);

        try {
          const sim = simulateBatterProp({
            batter, stat, line: prop.line, lineupSlot,
            oppPitcherHand, oppPitcherRateAllowed: oppPitcherRate, parkFactor,
          });
          if (sim.overProb >= 0.90 || sim.underProb >= 0.90) continue;
          sim.oppTeam = oppTeam;
          sim.oppPitcher = oppPitcherName;

          results.push({
            pitcherName: matchedName, apiName: prop.pitcher_name,
            game: `${prop.away_team} @ ${prop.home_team}`,
            gameDate: formatGameDate(prop.commence_time),
            stat, line: prop.line, projected: sim.projected, edge: sim.edge,
            overProb: sim.overProb, underProb: sim.underProb,
            confidence: sim.confidence, direction: sim.direction,
            overOdds: prop.over_odds, underOdds: prop.under_odds,
            pitcherTeam: batterTeam, oppTeam,
            teamKSource: usedLineup ? "lineup" : "team",
            platoonUsed: sim.platoonAdjusted,
            propCategory: "batter", batterSim: sim,
          });
        } catch { /* skip */ }
      }
    }

    const confOrder = { high: 3, medium: 2, low: 1 };
    results.sort((a, b) => {
      const c = confOrder[b.confidence] - confOrder[a.confidence];
      if (c !== 0) return c;
      return Math.max(b.overProb, b.underProb) - Math.max(a.overProb, a.underProb);
    });
    return results;
  }, [enabled, pitcherData, teamBatting, gameLogs, propsData, lineupData, batterData]);

  return {
    rows,
    isLoading: enabled && (pdLoading || tbLoading || glLoading || propsLoading || lineupLoading || bdLoading),
    error: propsError,
  };
}
