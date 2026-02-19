import { differenceInDays, parseISO, isValid } from "date-fns";
import type { NBAData, StatType, SimulationResult, GameLog, InjuryReport, PlayerData } from "./types";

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

function detectReturnRisk(recent: GameLog[]): { returnRisk: boolean; daysSinceLastGame: number; hasReturnGame: boolean } {
  if (recent.length < 1) return { returnRisk: false, daysSinceLastGame: 0, hasReturnGame: false };

  const lastGameDate = parseGameDate(recent[0].d);
  if (!lastGameDate) return { returnRisk: false, daysSinceLastGame: 0, hasReturnGame: false };

  // Case A: pre-game — compare last game to today
  const today = new Date();
  const daysSinceToday = differenceInDays(today, lastGameDate);
  if (daysSinceToday >= 10) {
    return { returnRisk: true, daysSinceLastGame: daysSinceToday, hasReturnGame: false };
  }

  // Case B: post-game — compare recent[0] to recent[1]
  if (recent.length >= 2) {
    const prevGameDate = parseGameDate(recent[1].d);
    if (prevGameDate) {
      const gapDays = differenceInDays(lastGameDate, prevGameDate);
      if (gapDays >= 10) {
        return { returnRisk: true, daysSinceLastGame: gapDays, hasReturnGame: true };
      }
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

function derivePlayerTeam(player: PlayerData, allTeams: string[], relevantTeams?: Set<string>, opponent?: string): string | null {
  // Use vs_opp keys (full season) + recent opponents for broadest coverage
  const opponents = new Set([
    ...Object.keys(player.vs_opp || {}),
    ...player.recent.map(g => g.opp),
  ]);
  const candidates = allTeams.filter(t => !opponents.has(t));

  // If we have relevant teams from injury report, narrow candidates to those
  if (relevantTeams && relevantTeams.size > 0) {
    let narrowed = candidates.filter(t => relevantTeams.has(t));
    // Exclude the opponent — the player can't be on the team they're playing against
    if (opponent) {
      narrowed = narrowed.filter(t => t !== opponent);
    }
    if (narrowed.length === 1) return narrowed[0];
  }

  return candidates.length === 1 ? candidates[0] : null;
}

function getInjuryMinuteBoost(
  data: NBAData,
  playerName: string,
  injuries: InjuryReport[],
  opponent?: string
): { boost: number; note: string } {
  if (!injuries || injuries.length === 0) return { boost: 0, note: "" };

  const currentPlayer = data.players[playerName];
  if (!currentPlayer) return { boost: 0, note: "" };

  // Collect relevant teams from injury report for targeted derivation
  const injuryTeams = new Set(injuries.map(i => i.team));

  // Resolve player's team: use stored data or derive from game logs
  let playerTeam = data.player_teams?.[playerName] ?? null;
  if (!playerTeam) {
    playerTeam = derivePlayerTeam(currentPlayer, data.teams, injuryTeams, opponent);
  }
  if (!playerTeam) return { boost: 0, note: "" };

  // Find OUT players on the same team who average 25+ min
  const teamOutPlayers = injuries.filter(inj => {
    if (inj.status !== "OUT") return false;
    if (inj.team !== playerTeam) return false;
    if (inj.player_name === playerName) return false;
    const p = data.players[inj.player_name];
    return p && p.avg.min >= 25;
  });

  if (teamOutPlayers.length === 0) return { boost: 0, note: "" };

  const freedMinutes = teamOutPlayers.reduce((sum, inj) => {
    const p = data.players[inj.player_name];
    return sum + (p ? p.avg.min : 0);
  }, 0);

  // Get eligible teammates: use stored rosters or derive by scanning all players
  const outNames = new Set(injuries.filter(i => i.status === "OUT" && i.team === playerTeam).map(i => i.player_name));
  let teammates: string[];
  if (data.rosters?.[playerTeam]) {
    teammates = data.rosters[playerTeam].filter(n => !outNames.has(n) && data.players[n]);
  } else {
    // Derive teammates: players whose derived team matches
    teammates = Object.keys(data.players).filter(n => {
      if (outNames.has(n)) return false;
      const t = data.player_teams?.[n] ?? derivePlayerTeam(data.players[n], data.teams, injuryTeams);
      return t === playerTeam;
    });
  }

  const totalEligibleMins = teammates.reduce((sum, n) => sum + data.players[n].avg.min, 0);
  if (totalEligibleMins === 0) return { boost: 0, note: "" };

  const playerShare = (currentPlayer.avg.min / totalEligibleMins) * freedMinutes;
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
  injuries?: InjuryReport[]
): SimulationResult {
  const player = data.players[playerName];
  if (!player) throw new Error(`Player "${playerName}" not found`);

  const { avg, variance, recent, vs_opp } = player;
  const leagueAvg = data.league_avg;
  const leagueOpp = data.opp_defense[opponent];
  const oppData = vs_opp[opponent];

  // Filter out 0-minute DNP games for all calculations
  const recentPlayed = recent.filter(g => g.min > 0);

  // Minutes estimation
  const baseMins = avg.min;
  const recentGames = recentPlayed.slice(0, 5);
  const recentMins = recentGames.length > 0
    ? recentGames.reduce((s, g) => s + g.min, 0) / recentGames.length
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
    estMins = 0.5 * baseMins + 0.5 * recentMins;
  }

  // Rotation tier & blowout adjustment (replaces spread component of paceMultiplier)
  const tier = classifyRotationTier(baseMins, recentMins);
  const blowoutMultiplier = spread !== undefined ? getBlowoutMinuteMultiplier(tier, spread) : 1;
  estMins *= blowoutMultiplier;

  // Injury minute boost
  const { boost: injuryBoostMins, note: injuryNote } = getInjuryMinuteBoost(data, playerName, injuries || [], opponent);
  estMins = Math.min(estMins + injuryBoostMins, 42);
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
  const seasonWeight = Math.max(avg.n, 5) / (Math.max(avg.n, 5) + 10);
  const blendedRate = seasonWeight * seasonRate + (1 - seasonWeight) * recentRate;

  let projectedStat = blendedRate * estMins * paceMultiplier;

  // Opponent modifier
  let oppModifier = 1;
  let oppNote = "";

  if (oppData && oppData.n >= 2) {
    const playerVsOppRate = getAvgStat(oppData as any, stat) / Math.max(oppData.min, 1);
    const oppHistoryRatio = playerVsOppRate / Math.max(seasonRate, 0.01);
    const oppWeight = Math.min(oppData.n / 8, 0.4);
    oppModifier *= (1 - oppWeight) + oppWeight * oppHistoryRatio;
    oppNote = `${oppData.n} games vs ${opponent} (avg ${getAvgStat(oppData as any, stat).toFixed(1)})`;
  }

  if (leagueOpp && leagueAvg) {
    const defRatio = getAvgStat(leagueOpp as any, stat) / Math.max(getAvgStat(leagueAvg as any, stat), 0.01);
    oppModifier *= (0.7 + 0.3 * defRatio);
  }

  projectedStat *= oppModifier;
  projectedStat = Math.max(projectedStat, 0);

  // Variance estimation
  const seasonVar = getAvgStat(variance as any, stat);
  const recentVar = recentGames.reduce((s, g) => s + Math.pow(getStatValue(g, stat) - recentStat, 2), 0) / Math.max(recentGames.length, 1);
  const formDivergence = Math.abs(recentStat - getAvgStat(avg as any, stat));
  const divergenceBoost = 1 + (formDivergence / Math.max(getAvgStat(avg as any, stat), 1)) * 0.3;
  const blendedVar = (0.4 * seasonVar + 0.6 * recentVar) * divergenceBoost;
  let std = Math.sqrt(Math.max(blendedVar, 0.5));

  // Inflate variance for return risk games
  if (returnRisk) std *= 1.2;

  // Monte Carlo
  const NUM_SIMS = 10000;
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
  const edge = Math.abs(projectedStat - line);
  const edgePct = edge / Math.max(line, 1);
  const cv = std / Math.max(projectedStat, 1);

  let confidence: "high" | "medium" | "low";
  const maxProb = Math.max(overProb, underProb);
  if (maxProb >= 0.65 && edgePct >= 0.08 && cv < 0.6) {
    confidence = "high";
  } else if (maxProb >= 0.55 && edgePct >= 0.04) {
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
    recentGames: recent.slice(0, 10),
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
