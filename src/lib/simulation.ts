import type { NBAData, StatType, SimulationResult } from "./types";

function randNormal(mean: number, std: number): number {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return mean + std * Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

export function runSimulation(
  data: NBAData,
  playerName: string,
  opponent: string,
  stat: StatType,
  line: number,
  spread?: number,
  total?: number
): SimulationResult {
  const player = data.players[playerName];
  if (!player) throw new Error(`Player "${playerName}" not found`);

  const { avg, variance, recent, vs_opp } = player;
  const leagueAvg = data.league_avg;
  const leagueOpp = data.opp_defense[opponent];
  const oppData = vs_opp[opponent];

  // Minutes estimation
  const baseMins = avg.min;
  const recentGames = recent.slice(0, 5);
  const recentMins = recentGames.length > 0
    ? recentGames.reduce((s, g) => s + g.min, 0) / recentGames.length
    : baseMins;

  let estMins = 0.5 * baseMins + 0.5 * recentMins;

  // Spread/total adjustments
  let paceMultiplier = 1;
  if (total) {
    const avgTotal = 224;
    paceMultiplier = 0.7 + 0.3 * (total / avgTotal);
  }
  if (spread !== undefined) {
    const spreadAdj = spread < 0 ? 1 + Math.abs(spread) * 0.003 : 1 - spread * 0.003;
    paceMultiplier *= Math.max(0.9, Math.min(1.1, spreadAdj));
  }

  // Season rate
  const seasonRate = avg[stat] / Math.max(avg.min, 1);
  const recentStat = recentGames.length > 0
    ? recentGames.reduce((s, g) => s + g[stat], 0) / recentGames.length
    : avg[stat];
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
    const playerVsOppRate = oppData[stat] / Math.max(oppData.min, 1);
    const oppHistoryRatio = playerVsOppRate / Math.max(seasonRate, 0.01);
    const oppWeight = Math.min(oppData.n / 8, 0.4);
    oppModifier *= (1 - oppWeight) + oppWeight * oppHistoryRatio;
    oppNote = `${oppData.n} games vs ${opponent} (avg ${oppData[stat].toFixed(1)})`;
  }

  if (leagueOpp && leagueAvg) {
    const defRatio = leagueOpp[stat] / Math.max(leagueAvg[stat], 0.01);
    oppModifier *= (0.7 + 0.3 * defRatio);
  }

  projectedStat *= oppModifier;
  projectedStat = Math.max(projectedStat, 0);

  // Variance estimation
  const seasonVar = variance[stat];
  const recentVar = recentGames.reduce((s, g) => s + Math.pow(g[stat] - recentStat, 2), 0) / Math.max(recentGames.length, 1);
  const formDivergence = Math.abs(recentStat - avg[stat]);
  const divergenceBoost = 1 + (formDivergence / Math.max(avg[stat], 1)) * 0.3;
  const blendedVar = (0.4 * seasonVar + 0.6 * recentVar) * divergenceBoost;
  const std = Math.sqrt(Math.max(blendedVar, 0.5));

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
    seasonAvg: avg[stat],
    recentAvg: recentStat,
    oppModifier: Math.round(oppModifier * 1000) / 1000,
    oppNote,
    paceMultiplier: Math.round(paceMultiplier * 1000) / 1000,
    recentGames: recent.slice(0, 10),
    gameCount: avg.n,
  };
}
