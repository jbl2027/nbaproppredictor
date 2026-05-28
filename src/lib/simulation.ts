import { differenceInDays, parseISO, isValid } from "date-fns";
import type { NBAData, StatType, SimulationResult, GameLog, InjuryReport, PlayerData } from "./types";

const NBA_SIMULATION_WINDOW_DAYS = 28;

// Helper to get stat value from a game log, computing composites if missing
function getStatValue(g: GameLog, stat: StatType): number {
  if (stat === "pra") return (g.pra ?? (g.pts + g.reb + g.ast));
  if (stat === "pa") return (g.pa ?? (g.pts + g.ast));
  if (stat === "pr") return (g.pr ?? (g.pts + g.reb));
  if (stat === "ra") return (g.ra ?? (g.reb + g.ast));
  return g[stat] ?? 0;
}

// Helper to get stat from avg/league objects, computing composites if missing
function getAvgStat(obj: Record<string, number>, stat: StatType): number {
  if (obj[stat] != null) return obj[stat];
  if (stat === "pra") return (obj.pts ?? 0) + (obj.reb ?? 0) + (obj.ast ?? 0);
  if (stat === "pa") return (obj.pts ?? 0) + (obj.ast ?? 0);
  if (stat === "pr") return (obj.pts ?? 0) + (obj.reb ?? 0);
  if (stat === "ra") return (obj.reb ?? 0) + (obj.ast ?? 0);
  return 0;
}

function randNormal(mean: number, std: number): number {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return mean + std * Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function classifyRotationTier(baseMins: number, recentMins: number): "core" | "strong" | "bench" {
  if (baseMins >= 30 && recentMins >= 28) return "core";
  if (baseMins >= 26 || recentMins >= 26) return "strong";
  return "bench";
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function parseGameDate(d: string): Date | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [year, month, day] = d.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day));
  }
  const date = parseISO(d);
  if (isValid(date)) return date;
  const fallback = new Date(d);
  return isValid(fallback) && !isNaN(fallback.getTime()) ? fallback : null;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function getRecentWindowGames(recent: GameLog[], referenceDate?: string): GameLog[] {
  const datedGames = recent.filter(g => parseGameDate(g.d));
  if (datedGames.length === 0) return recent;

  const reference = referenceDate ? parseGameDate(referenceDate) : null;
  const newestTime = reference?.getTime() ?? Math.max(...datedGames.map(g => parseGameDate(g.d)!.getTime()));
  const cutoff = new Date(newestTime);
  cutoff.setUTCDate(cutoff.getUTCDate() - (NBA_SIMULATION_WINDOW_DAYS - 1));

  return datedGames.filter(g => parseGameDate(g.d)!.getTime() >= cutoff.getTime());
}

function summarizePlayerWindow(recent: GameLog[], stat: StatType, referenceDate?: string) {
  const played = getRecentWindowGames(recent, referenceDate).filter(g => g.min > 0);
  const n = played.length;
  const avg: Record<string, number> = { n, pts: 0, reb: 0, ast: 0, "3pm": 0, pra: 0, pa: 0, pr: 0, ra: 0, min: 0 };
  const variance: Record<string, number> = { pts: 0, reb: 0, ast: 0, "3pm": 0, pra: 0, pa: 0, pr: 0, ra: 0 };

  if (n === 0) return { played, avg, variance };

  for (const field of ["pts", "reb", "ast", "3pm", "pra", "pa", "pr", "ra", "min"] as const) {
    avg[field] = played.reduce((sum, game) => sum + (game[field] || 0), 0) / n;
  }

  for (const field of ["pts", "reb", "ast", "3pm", "pra", "pa", "pr", "ra"] as const) {
    const fieldAvg = getAvgStat(avg, field as StatType);
    variance[field] = played.reduce((sum, game) => sum + Math.pow(getStatValue(game, field as StatType) - fieldAvg, 2), 0) / n;
  }

  return { played, avg, variance };
}

function detectReturnRisk(recent: GameLog[]): { returnRisk: boolean; daysSinceLastGame: number; hasReturnGame: boolean } {
  if (recent.length < 1) return { returnRisk: false, daysSinceLastGame: 0, hasReturnGame: false };

  const lastGameDate = parseGameDate(recent[0].d);
  if (!lastGameDate) return { returnRisk: false, daysSinceLastGame: 0, hasReturnGame: false };

  // Case A: pre-game — compare last played game to today
  const today = new Date();
  const daysSinceToday = differenceInDays(today, lastGameDate);
  if (daysSinceToday >= 10) {
    return { returnRisk: true, daysSinceLastGame: daysSinceToday, hasReturnGame: false };
  }

  // Case B: post-game — scan for a 10+ day gap between consecutive played games
  for (let i = 0; i < recent.length - 1; i++) {
    const currDate = parseGameDate(recent[i].d);
    const prevDate = parseGameDate(recent[i + 1].d);
    if (!currDate || !prevDate) continue;

    const gapDays = differenceInDays(currDate, prevDate);
    if (gapDays >= 10) {
      // i = number of games played since the gap
      // If player has played 2+ games since the gap, risk is cleared
      if (i >= 2) break;
      return { returnRisk: true, daysSinceLastGame: gapDays, hasReturnGame: true };
    }
  }

  return { returnRisk: false, daysSinceLastGame: 0, hasReturnGame: false };
}

function computeReturnBaseline(recent: GameLog[], hasReturnGame: boolean): number {
  if (hasReturnGame) {
    // Case B: return game exists at recent[0]
    const returnGameMins = recent[0].min;
    const preAbsenceGames = recent.slice(1, 6);
    const preAbsenceMins = preAbsenceGames.length > 0 ? median(preAbsenceGames.map(g => g.min)) : returnGameMins;
    return 0.60 * returnGameMins + 0.40 * preAbsenceMins;
  } else {
    // Case A: no return game yet — all recent games are pre-absence
    const preAbsenceGames = recent.slice(0, 5);
    const preAbsenceMins = preAbsenceGames.length > 0 ? median(preAbsenceGames.map(g => g.min)) : 0;
    return preAbsenceMins * 0.80;
  }
}

function getBlowoutMinuteMultiplier(tier: "core" | "strong" | "bench", spread: number): number {
  const absSpread = Math.abs(spread);
  const isFavorite = spread < 0;
  const isUnderdog = spread > 0;

  if (isFavorite) {
    const ramp = clamp((absSpread - 7) / 13, 0, 1); // 0 at |spread|=7, 1 at |spread|=20
    if (tier === "core")   return clamp(1 - ramp * 0.12, 0.85, 1);
    if (tier === "strong") return clamp(1 - ramp * 0.06, 0.90, 1);
    if (tier === "bench")  return clamp(1 + ramp * 0.10, 1, 1.15);
  }

  if (isUnderdog) {
    const ramp = clamp((absSpread - 10) / 10, 0, 1); // 0 at spread=10, 1 at spread=20
    if (tier === "core")   return clamp(1 - ramp * 0.06, 0.94, 1);
    if (tier === "strong") return clamp(1 - ramp * 0.03, 0.97, 1);
    // bench: no change for underdogs
  }

  return 1;
}


function getAbsorptionRate(avgMin: number): number {
  if (avgMin >= 30) return 0.50;  // starter
  if (avgMin >= 24) return 0.35;  // rotation
  if (avgMin >= 18) return 0.18;  // role player
  return 0;                        // deep bench, ignored
}

function teamsMatch(injuryTeam: string, dataTeam: string): boolean {
  const a = injuryTeam.toLowerCase();
  const b = dataTeam.toLowerCase();
  return a === b || a.includes(b) || b.includes(a);
}

function getInjuryMinuteBoost(
  data: NBAData,
  playerName: string,
  injuries: InjuryReport[],
  seasonExclusions?: { player_name: string }[]
): { boost: number; note: string } {
  if (!injuries || injuries.length === 0) return { boost: 0, note: "" };

  const currentPlayer = data.players[playerName];
  if (!currentPlayer) return { boost: 0, note: "" };

  const playerTeam = data.player_teams?.[playerName] ?? null;
  if (!playerTeam) return { boost: 0, note: "" };

  // Build set of season-excluded player names (case-insensitive)
  const seasonExcludedNames = new Set(
    (seasonExclusions || []).map(e => e.player_name.toLowerCase())
  );

  // Find OUT players on the same team who average 18+ min, excluding season-outs
  const teamOutPlayers = injuries.filter(inj => {
    if (inj.status !== "OUT" && inj.status !== "DOUBTFUL") return false;
    if (!teamsMatch(inj.team, playerTeam)) return false;
    if (inj.player_name === playerName) return false;
    if (seasonExcludedNames.has(inj.player_name.toLowerCase())) return false;
    const p = data.players[inj.player_name];
    if (!p || p.avg.min < 18) return false;

    // Only boost if teammate has missed 2 or fewer consecutive games
    // (~5 days). If absent longer, recent averages already reflect it.
    const playedGames = (p.recent || []).filter(g => g.min > 0);
    if (playedGames.length > 0) {
      const lastPlayedDate = parseGameDate(playedGames[0].d);
      if (lastPlayedDate) {
        const daysSincePlayed = differenceInDays(new Date(), lastPlayedDate);
        if (daysSincePlayed > 5) return false;
      }
    }

    return true;
  });

  if (teamOutPlayers.length === 0) return { boost: 0, note: "" };

  const freedMinutes = teamOutPlayers.reduce((sum, inj) => {
    const p = data.players[inj.player_name];
    if (!p) return sum;
    return sum + p.avg.min * getAbsorptionRate(p.avg.min);
  }, 0);

  // Get eligible teammates from rosters
  const outNames = new Set(injuries.filter(i => (i.status === "OUT" || i.status === "DOUBTFUL") && teamsMatch(i.team, playerTeam)).map(i => i.player_name));
  const teammates = (data.rosters?.[playerTeam] || []).filter(n => !outNames.has(n) && data.players[n]);

  const totalEligibleMins = teammates.reduce((sum, n) => sum + data.players[n].avg.min, 0);
  if (totalEligibleMins === 0) return { boost: 0, note: "" };

  const playerShare = Math.min(
    (currentPlayer.avg.min / totalEligibleMins) * freedMinutes,
    4
  );
  const note = teamOutPlayers.map(i => i.player_name).join(", ") + " (OUT)";
  return { boost: playerShare, note };
}

export function runSimulation(
  data: NBAData,
  playerName: string,
  opponent: string,
  stat: StatType,
  line: number,
  spread?: number,
  total?: number,
  injuries?: InjuryReport[],
  seasonExclusions?: { player_name: string }[],
  iterations: number = 10000
): SimulationResult {
  const player = data.players[playerName];
  if (!player) throw new Error(`Player "${playerName}" not found`);

  const { recent, vs_opp } = player;
  const recentWindow = getRecentWindowGames(recent, data.data_end_date);
  const windowSummary = summarizePlayerWindow(recent, stat, data.data_end_date);
  const avg = windowSummary.avg as any;
  const variance = windowSummary.variance as any;
  const leagueAvg = data.league_avg;
  const leagueOpp = data.opp_defense[opponent];
  const oppData = vs_opp[opponent];

  if (avg.n === 0) throw new Error(`No recent game data available for ${playerName}`);

  // Filter out 0-minute DNP games for all calculations
  const recentPlayed = windowSummary.played;

  // Minutes estimation
  const baseMins = avg.min;
  const recentGames = recentPlayed.slice(0, 5);
  const RECENCY_WEIGHTS = [0.33, 0.27, 0.20, 0.13, 0.07];
  const recentMins = recentGames.length > 0
    ? (() => {
        const weights = RECENCY_WEIGHTS.slice(0, recentGames.length);
        const totalWeight = weights.reduce((a, b) => a + b, 0);
        return recentGames.reduce((s, g, i) => s + g.min * (weights[i] / totalWeight), 0);
      })()
    : baseMins;

  // Return risk detection (use played games so DNPs don't reset absence counter)
  const { returnRisk, daysSinceLastGame, hasReturnGame } = detectReturnRisk(recentPlayed);
  let returnMinsMult = 1;
  let estMins: number;

  if (returnRisk) {
    const returnBaseline = computeReturnBaseline(recentPlayed, hasReturnGame);
    const absenceWeeks = daysSinceLastGame / 7;
    const absenceHaircut = clamp(1 - (absenceWeeks - 1) * 0.025, 0.88, 1.0);
    estMins = returnBaseline * absenceHaircut;
    returnMinsMult = absenceHaircut;
  } else {
    estMins = 0.3 * baseMins + 0.7 * recentMins;
  }

  // Rotation tier & blowout adjustment (replaces spread component of paceMultiplier)
  const tier = classifyRotationTier(baseMins, recentMins);
  const blowoutMultiplier = spread !== undefined ? getBlowoutMinuteMultiplier(tier, spread) : 1;
  estMins *= blowoutMultiplier;

  // Injury minute boost
  const { boost: injuryBoostMins, note: injuryNote } = getInjuryMinuteBoost(data, playerName, injuries || [], seasonExclusions);
  estMins = Math.min(estMins + injuryBoostMins * 0.75, 38);
  const injuryBoost = injuryBoostMins;

  // Game total pace adjustment only (spread component removed)
  let paceMultiplier = 1;
  if (total) {
    const avgTotal = 224;
    paceMultiplier = 0.7 + 0.3 * (total / avgTotal);
  }

  // Season rate
  const seasonRate = getAvgStat(avg as any, stat) / Math.max(avg.min, 1);
  const recentStat = recentGames.length > 0
    ? recentGames.reduce((s, g) => s + getStatValue(g, stat), 0) / recentGames.length
    : getAvgStat(avg as any, stat);
  const recentRate = recentGames.length > 0
    ? recentStat / Math.max(recentMins, 1)
    : seasonRate;

  // Bayesian blended rate
  const seasonWeight = Math.max(avg.n, 5) / (Math.max(avg.n, 5) + 20);
  const blendedRate = seasonWeight * seasonRate + (1 - seasonWeight) * recentRate;

  let projectedStat = blendedRate * estMins * paceMultiplier;

  // Opponent modifier
  let oppModifier = 1;
  let oppNote = "";

  if (oppData && oppData.n >= 3) {
    const playerVsOppRate = getAvgStat(oppData as any, stat) / Math.max(oppData.min, 1);
    const oppHistoryRatio = playerVsOppRate / Math.max(seasonRate, 0.01);
    const oppWeight = Math.min((oppData.n - 2) / 10, 0.30);
    oppModifier *= (1 - oppWeight) + oppWeight * oppHistoryRatio;
    oppNote = `${oppData.n} games vs ${opponent} (avg ${getAvgStat(oppData as any, stat).toFixed(1)})`;
  }

  if (leagueOpp && leagueAvg) {
    const defRatio = getAvgStat(leagueOpp as any, stat) / Math.max(getAvgStat(leagueAvg as any, stat), 0.01);
    oppModifier *= (0.7 + 0.3 * defRatio);
  }

  oppModifier = clamp(oppModifier, 0.78, 1.18);

  projectedStat *= oppModifier;
  projectedStat = Math.max(projectedStat, 0);

  // Shrink projection toward the betting line
  if (line != null) {
    const rawEdge = Math.abs(projectedStat - line);
    const shrinkFactor = 0.12 + 0.08 * clamp(rawEdge / line, 0, 0.3);
    projectedStat = projectedStat * (1 - shrinkFactor) + line * shrinkFactor;
  }

  // Variance estimation
  const seasonVar = getAvgStat(variance as any, stat);
  const recentVar = recentGames.reduce((s, g) => s + Math.pow(getStatValue(g, stat) - recentStat, 2), 0) / Math.max(recentGames.length, 1);
  const formDivergence = Math.abs(recentStat - getAvgStat(avg as any, stat));
  const divergenceBoost = 1 + (formDivergence / Math.max(getAvgStat(avg as any, stat), 1)) * 0.3;
  const blendedVar = (0.4 * seasonVar + 0.6 * recentVar) * divergenceBoost;
  const statMagnitude = Math.max(projectedStat, 1);
  const varianceFloor = Math.max(0.5, statMagnitude * 0.04);
  let std = Math.sqrt(Math.max(blendedVar, varianceFloor * varianceFloor));

  // Inflate variance for return risk games
  if (returnRisk) std *= 1.2;

  // Inflate uncertainty when model disagrees with line
  if (line != null) {
    const edgeRatio = Math.abs(projectedStat - line) / Math.max(line, 1);
    if (edgeRatio > 0.06) {
      const inflationFactor = 1 + clamp((edgeRatio - 0.06) / 0.20, 0, 0.35);
      std *= inflationFactor;
    }
  }

  // Monte Carlo
  const NUM_SIMS = iterations;
  const results = new Float32Array(NUM_SIMS);
  let overCount = 0;

  for (let i = 0; i < NUM_SIMS; i++) {
    let val = randNormal(projectedStat, std);
    val = Math.max(val, 0);
    val = Math.round(val);
    results[i] = val;
    if (val > line) overCount++;
  }

  const overProb = overCount / NUM_SIMS;
  const underProb = 1 - overProb;

  const sorted = Array.from(results).sort((a, b) => a - b);
  const p10 = sorted[Math.floor(NUM_SIMS * 0.1)];
  const p90 = sorted[Math.floor(NUM_SIMS * 0.9)];
  const median = sorted[Math.floor(NUM_SIMS * 0.5)];

  // Histogram
  const minVal = sorted[0];
  const maxVal = sorted[sorted.length - 1];
  const bucketCount = Math.min(Math.max(maxVal - minVal + 1, 8), 30);
  const bucketSize = Math.max(Math.ceil((maxVal - minVal + 1) / bucketCount), 1);
  const histogram = [];
  for (let b = 0; b < bucketCount; b++) {
    const lo = minVal + b * bucketSize;
    const hi = lo + bucketSize;
    const count = sorted.filter(v => v >= lo && v < hi).length;
    histogram.push({ lo, hi, count, isOver: lo > line });
  }

  // Confidence
  const cv = std / Math.max(projectedStat, 1);
  const maxProb = Math.max(overProb, underProb);
  const seasonRecentAgreement = 1 - Math.abs(seasonRate - recentRate) / Math.max(seasonRate, 0.01);
  const signalStrength = seasonRecentAgreement * 0.5 + (1 - cv) * 0.5;

  let confidence: "high" | "medium" | "low";
  if (maxProb >= 0.60 && signalStrength >= 0.70 && cv < 0.50) {
    confidence = "high";
  } else if (maxProb >= 0.55 && signalStrength >= 0.50) {
    confidence = "medium";
  } else {
    confidence = "low";
  }

  const direction = projectedStat > line ? "OVER" : "UNDER";

  return {
    projected: projectedStat,
    median,
    std,
    p10, p90,
    overProb, underProb,
    confidence, direction,
    edge: projectedStat - line,
    histogram,
    estMins: Math.round(estMins * 10) / 10,
    baseMins: Math.round(baseMins * 10) / 10,
    recentMins: Math.round(recentMins * 10) / 10,
    seasonAvg: getAvgStat(avg as any, stat),
    recentAvg: recentStat,
    oppModifier: Math.round(oppModifier * 1000) / 1000,
    oppNote,
    paceMultiplier: Math.round(paceMultiplier * 1000) / 1000,
    recentGames: recentWindow.slice(0, 10),
    gameCount: avg.n,
    rotationTier: tier,
    blowoutMultiplier: Math.round(blowoutMultiplier * 1000) / 1000,
    returnRisk,
    daysSinceLastGame,
    returnMinsMult: Math.round(returnMinsMult * 1000) / 1000,
    injuryBoost: Math.round(injuryBoost * 10) / 10,
    injuryNote,
  };
}
