import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useMLBPitcherData, useMLBTeamBatting, useMLBGameLogs } from "@/hooks/useMLBData";
import { useMLBDailyProps } from "@/hooks/useMLBDailyProps";
import { useMLBLineupData } from "@/hooks/useMLBLineupData";
import { useMLBBatterData } from "@/hooks/useMLBBatterData";
import { useMLBAltHitOdds } from "@/hooks/useMLBAltHitOdds";
import { useMLBBatterGameLogs } from "@/hooks/useMLBBatterGameLogs";
import { simulateBatterProp, getPitcherRateForBatterProp, getPitcherSplitRateForBatterProp } from "@/lib/mlb/batterSimulation";
import { normalizeTeam, TEAM_ALIASES, DEFAULT_HIT_PARK_FACTORS } from "@/lib/mlb/constants";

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

function americanToImpliedProb(odds: number): number {
  if (odds === 0) return 0;
  return odds < 0 ? Math.abs(odds) / (Math.abs(odds) + 100) : 100 / (odds + 100);
}
function devigTwoSided(pickOdds: number, otherOdds: number): number {
  const rawPick = americanToImpliedProb(pickOdds);
  const rawOther = americanToImpliedProb(otherOdds);
  const total = rawPick + rawOther;
  return total <= 0 ? rawPick : rawPick / total;
}

// ── Opposing-pitcher Statcast helpers ──
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function toNum(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[%"]/g, "").trim());
  return Number.isFinite(n) ? n : null;
}

function readField(obj: any, names: string[]): number | null {
  if (!obj || typeof obj !== "object") return null;
  for (const n of names) {
    if (obj[n] != null) {
      const x = toNum(obj[n]);
      if (x != null) return x;
    }
  }
  return null;
}

const XBA_NAMES = ["xba", "est_ba", "estimated_ba", "expected_ba"];
const WOBA_NAMES = ["woba", "wobacon"];
const XWOBA_NAMES = ["xwoba", "est_woba", "estimated_woba", "expected_woba"];
const K_NAMES = ["k_percent", "kPercent", "kPct", "kRate", "k_rate", "strikeout_pct", "soPct", "so_pct", "k"];

function extractOppStatcast(record: any): { oppXBA: number | null; oppK: number | null; oppRegFlag: number | null } {
  if (!record) return { oppXBA: null, oppK: null, oppRegFlag: null };

  const oppXBA = readField(record, XBA_NAMES);
  const woba = readField(record, WOBA_NAMES);
  const xwoba = readField(record, XWOBA_NAMES);

  let oppK = readField(record, K_NAMES);
  // k_percent is stored as a whole number (16.5 = 16.5%) — normalize to decimal.
  if (oppK != null && oppK > 1) oppK = oppK / 100;

  // Positive reg flag = pitcher has been unlucky (xwoba > woba) and is due for more damage.
  const oppRegFlag = xwoba != null && woba != null ? xwoba - woba : null;

  return { oppXBA, oppK, oppRegFlag };
}

function computePropGrade(opts: {
  ev: number | null;
  marketEv: number | null;
  l10: number;
  l5: number;
  oppXBA: number | null;
  oppK: number | null;
  oppRegFlag: number | null;
}): string {
  const { ev, marketEv, l10, l5, oppXBA, oppK, oppRegFlag } = opts;
  if (ev == null) return "—";

  const evScore = clamp((ev + 5) / 15, 0, 1);
  const marketEvScore = marketEv != null ? clamp((marketEv + 2) / 6, 0, 1) : 0.5;
  const formScore = (l10 / 10) * 0.6 + (l5 / 5) * 0.4;

  let hitScore: number;
  if (oppXBA == null && oppRegFlag == null) {
    hitScore = 0.5;
  } else {
    const xbaPart = oppXBA != null ? clamp((oppXBA - 0.220) / 0.080, 0, 1) : 0.5;
    const regPart = oppRegFlag != null ? clamp((oppRegFlag + 0.020) / 0.040, 0, 1) : 0.5;
    hitScore = xbaPart * 0.75 + regPart * 0.25;
  }

  const kScore = oppK != null ? clamp(1 - (oppK - 0.15) / 0.17, 0, 1) : 0.5;

  const score = (evScore * 0.32 + marketEvScore * 0.15 + formScore * 0.15
    + hitScore * 0.15 + kScore * 0.23) * 100;

  if (score >= 88) return "A+";
  if (score >= 80) return "A";
  if (score >= 72) return "B+";
  if (score >= 64) return "B";
  if (score >= 55) return "C+";
  if (score >= 45) return "C";
  if (score >= 35) return "D";
  return "F";
}

export interface ParlayRow {
  batterName: string;
  apiName: string;
  team: string;
  oppTeam: string;
  game: string;
  gameDate: string;
  oppPitcher: string | null;
  oppPitcherHand: "L" | "R" | null;
  lineupSlot: number | null;
  usedLineup: boolean;
  platoonUsed: boolean;
  projected: number;       // projected hits (mean)
  hitProb: number;         // model P(1+ hit)
  bookLine: number;        // original book hits line (0.5 / 1.5)
  oddsSource: "main" | "alt" | null;
  overOdds: number | null; // american odds for 1+ hit — consensus (avg) across US books when available
  primaryOverOdds: number | null; // the primary book's raw price (for reference)
  impliedProb: number | null; // devigged implied prob of 1+ hit (consensus when available)
  marketConsensusProb: number | null; // de-vigged consensus fair prob across US books
  bestOverOdds: number | null; // best (most favorable) over price across books
  bestOverBook: string | null; // book key offering the best over price
  bookCount: number;           // # qualifying two-sided books in consensus
  avgOverOdds: number | null;  // consensus (average) over price across US books
  bookOdds: { book: string; odds: number }[]; // per-book over prices for the 1+ hit line (best → worst)
  marketEv: number | null;     // EV of best price vs consensus fair (line-shopping)
  ev: number | null;       // EV %
  edgePct: number | null;  // model prob - implied prob (pct points)
  l10: number;             // games with 1+ hit in last 10
  l5: number;              // games with 1+ hit in last 5
  oppXBA: number | null;   // opposing pitcher expected batting avg against (xBA)
  oppK: number | null;     // opposing pitcher K% (decimal, 0.18 = 18%)
  oppRegFlag: number | null; // xwoba - woba (positive = unlucky pitcher, due for damage)
  propGrade: string;       // overall 0-100 derived letter grade
}

export interface ParlayRowsState {
  rows: ParlayRow[];
  isLoading: boolean;
  error: unknown;
  oddsUpdatedAt: string | null;
}

export function useMLBParlayRows(enabled: boolean = true): ParlayRowsState {
  const { data: pitcherData, isLoading: pdLoading } = useMLBPitcherData();
  const { data: teamBatting } = useMLBTeamBatting();
  const { data: gameLogs, isLoading: glLoading } = useMLBGameLogs();
  const { data: propsData, isLoading: propsLoading, error: propsError } = useMLBDailyProps();
  const { data: lineupData, isLoading: lineupLoading } = useMLBLineupData();
  const { data: batterData, isLoading: bdLoading } = useMLBBatterData();
  const { data: altOdds, isLoading: altLoading } = useMLBAltHitOdds();
  const { data: batterGameLogs, isLoading: bglLoading } = useMLBBatterGameLogs();
  const { data: pitcherStatcast } = useQuery({
    queryKey: ["mlb-pitcher-statcast"],
    queryFn: async (): Promise<Record<string, any> | null> => {
      const { data, error } = await (supabase as any)
        .from("mlb_pitcher_statcast")
        .select("data")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error || !data?.length) return null;
      return (data[0].data as Record<string, any>) || null;
    },
    staleTime: 10 * 60 * 1000,
    retry: false,
    enabled,
  });

  const rows = useMemo<ParlayRow[]>(() => {
    if (!enabled) return [];
    if (!batterData || !propsData?.batterProps?.length) return [];

    // Build a map of batterName -> sorted recent game logs (most recent first)
    const logsByBatter = new Map<string, typeof batterGameLogs>();
    if (batterGameLogs?.length) {
      for (const log of batterGameLogs) {
        const key = log.name.toLowerCase();
        if (!logsByBatter.has(key)) logsByBatter.set(key, []);
        logsByBatter.get(key)!.push(log);
      }
      for (const [key, logs] of logsByBatter) {
        logs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        logsByBatter.set(key, logs);
      }
    }

    const results: ParlayRow[] = [];
    const batterNames = Object.keys(batterData);
    const seen = new Set<string>();

    for (const prop of propsData.batterProps) {
      if (!prop.pitcher_name || prop.stat_type !== "batter_hits" || prop.line == null) continue;

      const matchedName = findBestBatterMatch(prop.pitcher_name, batterNames, batterData, prop.home_team, prop.away_team);
      if (!matchedName) continue;
      const batter = batterData[matchedName];
      if (!batter) continue;

      const dedupeKey = matchedName.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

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
        oppPitcherRate = getPitcherSplitRateForBatterProp("batter_hits", oppPitcherSplits, batter.batSide, oppPitcherHand);
      }
      if (oppPitcherRate == null && oppPitcherName && pitcherData) {
        const pitcherNames = Object.keys(pitcherData);
        const matchedPitcher = findBestPitcherMatch(oppPitcherName, pitcherNames, pitcherData, prop.home_team, prop.away_team);
        if (matchedPitcher) oppPitcherRate = getPitcherRateForBatterProp("batter_hits", pitcherData, matchedPitcher, gameLogs);
      }

      const parkFactor = DEFAULT_HIT_PARK_FACTORS[homeAbbr] || 100;

      try {
        // Always simulate the 1+ hit line (over 0.5) regardless of the posted book line.
        const sim = simulateBatterProp({
          batter, stat: "batter_hits", line: 0.5, lineupSlot,
          oppPitcherHand, oppPitcherRateAllowed: oppPitcherRate, parkFactor,
        });

        const hitProb = sim.overProb;       // P(1+ hit)
        const projected = sim.projected;    // mean hits

        // ── Resolve 1+ hit odds + devigged implied probability ──
        const bookLine = prop.line;
        let overOdds: number | null = null;
        let impliedProb: number | null = null;
        let oddsSource: "main" | "alt" | null = null;

        // Market consensus fields (top-down, from the props row)
        const marketConsensusProb = prop.market_consensus_prob ?? null;
        const bestOverOdds = prop.best_over_odds ?? null;
        const bestOverBook = prop.best_over_book ?? null;
        const bookCount = prop.book_count ?? 0;
        const avgOverOdds = prop.avg_over_odds ?? null;
        const bookOdds = prop.book_odds ?? [];

        if (Math.abs(bookLine - 0.5) < 0.01) {
          // Main market already priced at 0.5
          overOdds = prop.over_odds;
          oddsSource = "main";
          if (marketConsensusProb != null && bookCount >= 2) {
            // Prefer multi-book consensus fair probability
            impliedProb = marketConsensusProb;
          } else if (prop.over_odds != null && prop.under_odds != null && prop.over_odds !== 0 && prop.under_odds !== 0) {
            impliedProb = devigTwoSided(prop.over_odds, prop.under_odds);
          } else if (prop.over_odds != null && prop.over_odds !== 0) {
            impliedProb = americanToImpliedProb(prop.over_odds);
          }
        } else {
          // Book line is 1.5+ → use the alternate 1+ hit odds we fetched
          const game = `${prop.away_team} @ ${prop.home_team}`;
          const nameKey = (prop.pitcher_name || "").toLowerCase();
          const alt = altOdds?.byKey[`${nameKey}|${game}`] || altOdds?.byName[nameKey] || null;
          if (alt?.over_odds != null && alt.over_odds !== 0) {
            overOdds = alt.over_odds;
            oddsSource = "alt";
            if (marketConsensusProb != null && bookCount >= 2) {
              impliedProb = marketConsensusProb;
            } else {
              const rawImplied = americanToImpliedProb(alt.over_odds);
              // Strip vig using the overround estimated from the two-sided main (1.5) market
              let overround = 1.05;
              if (prop.over_odds != null && prop.under_odds != null && prop.over_odds !== 0 && prop.under_odds !== 0) {
                overround = americanToImpliedProb(prop.over_odds) + americanToImpliedProb(prop.under_odds);
              }
              impliedProb = overround > 0 ? rawImplied / overround : rawImplied;
            }
          }
        }

        // Keep the raw primary-book price for reference, then prefer the multi-book
        // consensus (average) price as the displayed/effective Odds when available.
        const primaryOverOdds = overOdds;
        if (avgOverOdds != null && avgOverOdds !== 0 && bookCount >= 2) {
          overOdds = avgOverOdds;
        }



        let ev: number | null = null;
        let edgePct: number | null = null;
        if (impliedProb != null && impliedProb > 0) {
          edgePct = (hitProb - impliedProb) * 100;
        }
        if (overOdds != null && overOdds !== 0) {
          const dec = overOdds < 0 ? 1 + 100 / Math.abs(overOdds) : 1 + overOdds / 100;
          ev = (hitProb * dec - 1) * 100;
        }

        // Market EV (top-down): best available price vs consensus fair, model-independent
        let marketEv: number | null = null;
        if (marketConsensusProb != null && marketConsensusProb > 0 && bestOverOdds != null && bestOverOdds !== 0) {
          const dec = bestOverOdds < 0 ? 1 + 100 / Math.abs(bestOverOdds) : 1 + bestOverOdds / 100;
          marketEv = (marketConsensusProb * dec - 1) * 100;
        }

        // Recent form: games with 1+ hit in last 10 / last 5
        const playerLogs = logsByBatter.get(matchedName.toLowerCase()) || [];
        const last10 = playerLogs.slice(0, 10);
        const last5 = playerLogs.slice(0, 5);
        const l10 = last10.filter(g => g.hits >= 1).length;
        const l5 = last5.filter(g => g.hits >= 1).length;

        // Opposing-pitcher Statcast (xBA, K%, regression flag)
        let oppXBA: number | null = null;
        let oppK: number | null = null;
        let oppRegFlag: number | null = null;
        if (oppPitcherName && pitcherStatcast) {
          const scKeys = Object.keys(pitcherStatcast);
          let bestKey: string | null = null;
          let bestScore = 0;
          for (const key of scKeys) {
            const score = jaroWinkler(oppPitcherName, key);
            if (score >= 0.85 && score > bestScore) { bestScore = score; bestKey = key; }
          }
          if (bestKey) {
            const extracted = extractOppStatcast(pitcherStatcast[bestKey]);
            oppXBA = extracted.oppXBA;
            oppK = extracted.oppK;
            oppRegFlag = extracted.oppRegFlag;
          }
        }

        const propGrade = computePropGrade({ ev, marketEv, l10, l5, oppXBA, oppK, oppRegFlag });

        results.push({
          batterName: matchedName,
          apiName: prop.pitcher_name,
          team: batterTeam,
          oppTeam,
          game: `${prop.away_team} @ ${prop.home_team}`,
          gameDate: formatGameDate(prop.commence_time),
          oppPitcher: oppPitcherName,
          oppPitcherHand,
          lineupSlot,
          usedLineup,
          platoonUsed: sim.platoonAdjusted,
          projected,
          hitProb,
          bookLine,
          oddsSource,
          overOdds,
          primaryOverOdds,
          impliedProb,
          marketConsensusProb,
          bestOverOdds,
          bestOverBook,
          bookCount,
          avgOverOdds,
          bookOdds,
          marketEv,
          ev,
          edgePct,
          l10,
          l5,
          oppXBA,
          oppK,
          oppRegFlag,
          propGrade,
        });
      } catch { /* skip */ }
    }

    // Default ranking: raw hit projection descending
    results.sort((a, b) => b.projected - a.projected);
    return results;
  }, [enabled, pitcherData, teamBatting, gameLogs, propsData, lineupData, batterData, altOdds, batterGameLogs, pitcherStatcast]);

  return {
    rows,
    isLoading: enabled && (pdLoading || glLoading || propsLoading || lineupLoading || bdLoading || altLoading || bglLoading),
    error: propsError,
    oddsUpdatedAt: altOdds?.lastUpdated ?? null,
  };
}
