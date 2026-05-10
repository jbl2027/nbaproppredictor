import type {
  BatterProfile,
  BatterPlatoonSplits,
  BatterSeasonStats,
  BatterStatType,
  BatterSimulationResult,
} from "./batterTypes";

// ── Constants ──

// League average rates (2025 MLB) — must align with src/lib/mlb/constants.ts
export const LEAGUE_AVG = {
  hPerPA: 0.220,
  kPerPA: 0.224,
  singlePerPA: 0.146,
  doublePerPA: 0.043,
  triplePerPA: 0.004,
  hrPerPA: 0.027,
  tbPerPA: 0.352, // = 0.146 + 2*0.043 + 3*0.004 + 4*0.027
};

// PA needed for ~50% signal (FanGraphs research)
export const STABILIZATION: Record<string, number> = {
  kPerPA: 60,
  hPerPA: 910,
  tbPerPA: 320,
  singlePerPA: 910,
  doublePerPA: 320,
  triplePerPA: 320,
  hrPerPA: 160,
};

// PA expected by lineup slot
export const PA_BY_LINEUP_SLOT: Record<number, number> = {
  1: 4.65, 2: 4.55, 3: 4.43, 4: 4.33, 5: 4.24,
  6: 4.13, 7: 4.01, 8: 3.90, 9: 3.77,
};

export const DEFAULT_PA = 4.22;
export const NUM_SIMS = 10000;

// ── RNG helpers ──

function randn(): number {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function sampleGamma(shape: number): number {
  if (shape < 1) {
    return sampleGamma(shape + 1) * Math.pow(Math.random(), 1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  while (true) {
    let x: number, v: number;
    do {
      x = randn();
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = Math.random();
    if (u < 1 - 0.0331 * (x * x) * (x * x)) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

function sampleBeta(alpha: number, beta: number): number {
  if (alpha <= 0 || beta <= 0) return 0.5;
  const x = sampleGamma(alpha);
  const y = sampleGamma(beta);
  const result = x / (x + y);
  return Math.max(0.001, Math.min(0.999, result));
}

// ── Core math ──

function regressRate(
  observedRate: number,
  observedPA: number,
  leagueAvg: number,
  stabilizationPA: number,
): number {
  return (observedRate * observedPA + leagueAvg * stabilizationPA) / (observedPA + stabilizationPA);
}

function blendSeasons(
  current: BatterSeasonStats | null,
  prior: BatterSeasonStats | null,
  rateName: keyof typeof LEAGUE_AVG,
): { blendedRate: number; currentWeight: number; priorRate: number | null } {
  const stabilization = STABILIZATION[rateName] || 300;
  const leagueAvg = LEAGUE_AVG[rateName];

  if (!current || current.pa < 10) {
    if (prior && prior.pa >= 50) {
      const regressed = regressRate(prior[rateName], prior.pa, leagueAvg, stabilization);
      return { blendedRate: regressed, currentWeight: 0, priorRate: prior[rateName] };
    }
    return { blendedRate: leagueAvg, currentWeight: 0, priorRate: null };
  }

  const currentRegressed = regressRate(current[rateName], current.pa, leagueAvg, stabilization);

  if (!prior || prior.pa < 50) {
    return { blendedRate: currentRegressed, currentWeight: 1, priorRate: null };
  }

  const priorRegressed = regressRate(prior[rateName], prior.pa, leagueAvg, stabilization);
  const currentWeight = current.pa / (current.pa + stabilization);
  const blendedRate = currentWeight * currentRegressed + (1 - currentWeight) * priorRegressed;

  return { blendedRate, currentWeight, priorRate: prior[rateName] };
}

function applyPlatoon(
  baseRate: number,
  batterSplits: BatterPlatoonSplits | null,
  pitcherHand: "L" | "R" | null,
  _batterHand: "L" | "R" | "S",
  rateName: string,
): { adjustedRate: number; platoonUsed: boolean } {
  if (!pitcherHand || !batterSplits) return { adjustedRate: baseRate, platoonUsed: false };

  // Splits are stored from the BATTER's perspective: vsLeft = vs LHP, vsRight = vs RHP
  const splitKey = pitcherHand === "L" ? "vsLeft" : "vsRight";
  const split = batterSplits[splitKey];
  if (!split || split.pa < 30) return { adjustedRate: baseRate, platoonUsed: false };

  const splitRate = (split as any)[rateName] as number;
  if (splitRate == null || splitRate === 0) return { adjustedRate: baseRate, platoonUsed: false };

  const platoonWeight = split.pa >= 100 ? 0.60 : split.pa >= 50 ? 0.45 : 0.30;
  const adjusted = platoonWeight * splitRate + (1 - platoonWeight) * baseRate;

  return { adjustedRate: adjusted, platoonUsed: true };
}

function log5(batterRate: number, pitcherRate: number, leagueRate: number): number {
  const num = (batterRate * pitcherRate) / leagueRate;
  const den = num + ((1 - batterRate) * (1 - pitcherRate)) / (1 - leagueRate);
  return den === 0 ? leagueRate : num / den;
}

// ── Main simulation ──

export function simulateBatterProp(params: {
  batter: BatterProfile;
  stat: BatterStatType;
  line: number;
  lineupSlot: number | null;
  oppPitcherHand: "L" | "R" | null;
  oppPitcherRateAllowed: number | null;
  parkFactor: number;
}): BatterSimulationResult {
  const { batter, stat, line, lineupSlot, oppPitcherHand, oppPitcherRateAllowed, parkFactor } = params;

  // 1. Estimate PA
  const estPA = lineupSlot ? (PA_BY_LINEUP_SLOT[lineupSlot] || DEFAULT_PA) : DEFAULT_PA;

  // 2. Pick the rate
  const current = batter.seasons[0] || null;
  const prior = batter.seasons[1] || null;

  let rateName: keyof typeof LEAGUE_AVG;
  if (stat === "batter_hits") rateName = "hPerPA";
  else if (stat === "batter_strikeouts") rateName = "kPerPA";
  else rateName = "tbPerPA";

  // 3. Bayesian blend
  const { blendedRate, currentWeight, priorRate } = blendSeasons(current, prior, rateName);

  // 4. Platoon
  const { adjustedRate: platoonRate, platoonUsed } = applyPlatoon(
    blendedRate, batter.platoonSplits, oppPitcherHand, batter.batSide, rateName,
  );

  // 5. Log5 vs pitcher
  const leagueAvg = LEAGUE_AVG[rateName];
  let matchupRate = platoonRate;
  if (oppPitcherRateAllowed != null && oppPitcherRateAllowed > 0) {
    matchupRate = log5(platoonRate, oppPitcherRateAllowed, leagueAvg);
  }

  // 6. Park factor
  matchupRate *= (parkFactor / 100);
  matchupRate = Math.max(matchupRate, 0.001);
  matchupRate = Math.min(matchupRate, 0.95);

  // 7. Monte Carlo
  const results = new Float32Array(NUM_SIMS);
  let overCount = 0;

  // Pre-compute multinomial outcome probabilities for TB
  let p1B = 0, p2B = 0, p3B = 0, pHR = 0;
  if (stat === "batter_total_bases") {
    const cs = current || ({
      singlePerPA: LEAGUE_AVG.singlePerPA,
      doublePerPA: LEAGUE_AVG.doublePerPA,
      triplePerPA: LEAGUE_AVG.triplePerPA,
      hrPerPA: LEAGUE_AVG.hrPerPA,
    } as any);
    const rawTBRate = (cs.singlePerPA || LEAGUE_AVG.singlePerPA) * 1
      + (cs.doublePerPA || LEAGUE_AVG.doublePerPA) * 2
      + (cs.triplePerPA || LEAGUE_AVG.triplePerPA) * 3
      + (cs.hrPerPA || LEAGUE_AVG.hrPerPA) * 4;
    const scale = rawTBRate > 0 ? (matchupRate / rawTBRate) : 1;
    p1B = Math.max((cs.singlePerPA || LEAGUE_AVG.singlePerPA) * scale, 0);
    p2B = Math.max((cs.doublePerPA || LEAGUE_AVG.doublePerPA) * scale, 0);
    p3B = Math.max((cs.triplePerPA || LEAGUE_AVG.triplePerPA) * scale, 0);
    pHR = Math.max((cs.hrPerPA || LEAGUE_AVG.hrPerPA) * scale, 0);

    // Cap total event probability at 0.95 so non-hit outcomes (outs, walks, HBP)
    // remain possible even in extreme matchups (elite slugger vs bad pitcher at Coors).
    const totalEventProb = p1B + p2B + p3B + pHR;
    if (totalEventProb > 0.95) {
      const renorm = 0.95 / totalEventProb;
      p1B *= renorm;
      p2B *= renorm;
      p3B *= renorm;
      pHR *= renorm;
    }
  }

  for (let i = 0; i < NUM_SIMS; i++) {
    let gameTotal = 0;

    // Variable PA
    const paRoll = Math.random();
    let simPA: number;
    if (paRoll < 0.15) simPA = Math.floor(estPA) - 1;
    else if (paRoll < 0.75) simPA = Math.round(estPA);
    else simPA = Math.ceil(estPA) + (Math.random() < 0.3 ? 1 : 0);
    simPA = Math.max(simPA, 1);

    if (stat === "batter_total_bases") {
      for (let pa = 0; pa < simPA; pa++) {
        const r = Math.random();
        if (r < pHR) gameTotal += 4;
        else if (r < pHR + p3B) gameTotal += 3;
        else if (r < pHR + p3B + p2B) gameTotal += 2;
        else if (r < pHR + p3B + p2B + p1B) gameTotal += 1;
      }
    } else {
      // Beta-Binomial
      // Beta-Binomial concentration: higher = tighter distribution, lower = more game-to-game variance.
      // 40 for K's: K rate is a relatively stable trait, less day-to-day noise.
      // 25 for hits: hit rate has more BABIP-driven variance, so wider distribution.
      // Calibrated to roughly match observed empirical std dev of game-level outcomes.
      const concentration = stat === "batter_strikeouts" ? 40 : 25;
      const alpha = matchupRate * concentration;
      const beta = (1 - matchupRate) * concentration;
      const gameRate = sampleBeta(alpha, beta);
      for (let pa = 0; pa < simPA; pa++) {
        if (Math.random() < gameRate) gameTotal += 1;
      }
    }

    results[i] = gameTotal;
    if (gameTotal > line) overCount++;
  }

  // 8. Stats
  const overProb = overCount / NUM_SIMS;
  const underProb = 1 - overProb;
  const arr = Array.from(results);
  const sorted = [...arr].sort((a, b) => a - b);
  const projected = arr.reduce((a, b) => a + b, 0) / NUM_SIMS;
  const median = sorted[Math.floor(NUM_SIMS / 2)];
  const edge = projected - line;

  const direction: "OVER" | "UNDER" = edge >= 0 ? "OVER" : "UNDER";
  const maxProb = Math.max(overProb, underProb);

  // Confidence thresholds calibrated for batter prop scale (hits: 0–3, TB: 0–6, K's: 0–3).
  // Lower edge thresholds than pitcher props because the stat magnitudes are smaller.
  let confidence: "high" | "medium" | "low" = "low";
  if (maxProb >= 0.62 && Math.abs(edge) >= 0.3) confidence = "high";
  else if (maxProb >= 0.55 && Math.abs(edge) >= 0.15) confidence = "medium";

  // 9. Distribution
  const maxVal = Math.max(...arr);
  const distribution: { value: number; count: number; isOver: boolean }[] = [];
  for (let v = 0; v <= maxVal; v++) {
    const count = arr.filter(r => r === v).length;
    distribution.push({ value: v, count, isOver: v > line });
  }

  return {
    batterName: batter.name,
    batterTeam: batter.team,
    oppPitcher: null,
    oppTeam: "",
    stat,
    projected,
    median,
    line,
    edge,
    overProb,
    underProb,
    confidence,
    direction,
    distribution,
    estPA,
    lineupSlot,
    batterRate: blendedRate,
    pitcherRateAllowed: oppPitcherRateAllowed,
    matchupRate,
    parkFactor,
    platoonAdjusted: platoonUsed,
    platoonRate: platoonUsed ? platoonRate : null,
    currentSeasonPA: current?.pa || 0,
    regressedFrom: current?.[rateName] || leagueAvg,
    regressedTo: blendedRate,
    regressionConstant: STABILIZATION[rateName] || 300,
    priorYearRate: priorRate,
    blendWeight: currentWeight,
    oppPitcherHand,
    oppPitcherRate: oppPitcherRateAllowed,
  };
}

// Pitcher rate-allowed helper for batter prop matchups
export function getPitcherRateForBatterProp(
  stat: BatterStatType,
  pitcherData: Record<string, any> | null,
  pitcherName: string | null,
  gameLogs: any[] | null,
): number | null {
  if (!pitcherName || !pitcherData) return null;
  const seasons = pitcherData[pitcherName];
  if (!seasons || !seasons.length) return null;
  const latest = [...seasons].sort((a: any, b: any) => b.season - a.season)[0];

  // Prefer recent-form from game logs (last ~15 starts) when available — use fuzzy name match
  if (gameLogs && (stat === "batter_hits" || stat === "batter_total_bases")) {
    const targetLower = pitcherName.toLowerCase();
    const lastName = pitcherName.split(" ").pop()?.toLowerCase() || "";
    const starts = gameLogs
      .filter((g: any) => {
        if (!g.isStart || !g.bf || g.bf <= 0) return false;
        const logName = (g.name || "").toLowerCase();
        return logName === targetLower ||
          (lastName.length > 2 && logName.split(" ").pop() === lastName);
      })
      .slice(0, 15);
    if (starts.length >= 2) {
      const totalBF = starts.reduce((a: number, g: any) => a + g.bf, 0);
      if (stat === "batter_hits") {
        const totalH = starts.reduce((a: number, g: any) => a + (g.hits || 0), 0);
        if (totalBF > 0) return totalH / totalBF;
      } else {
        const totalTB = starts.reduce(
          (a: number, g: any) => a + (g.tb ?? ((g.hits || 0) + (g.doubles || 0) + 2 * (g.triples || 0) + 3 * (g.homeRuns || 0))),
          0,
        );
        if (totalBF > 0) return totalTB / totalBF;
      }
    }
  }

  // Season fallback
  if (stat === "batter_strikeouts") return latest.kPerBF || null;
  if (stat === "batter_hits") return latest.hPerBF || null;
  if (stat === "batter_total_bases") return latest.tbPerBF || (latest.hPerBF ? latest.hPerBF * (LEAGUE_AVG.tbPerPA / LEAGUE_AVG.hPerPA) : null);
  return null;
}

export function getPitcherSplitRateForBatterProp(
  stat: BatterStatType,
  pitcherSplits: any | null | undefined,
  batterHand: "L" | "R" | "S" | null | undefined,
  pitcherHand: "L" | "R" | null,
): number | null {
  if (!pitcherSplits) return null;
  const effectiveBatterHand = batterHand === "S"
    ? (pitcherHand === "L" ? "R" : "L")
    : (batterHand === "L" ? "L" : "R");
  const split = effectiveBatterHand === "L" ? pitcherSplits.vsLeft : pitcherSplits.vsRight;
  if (!split || split.bf <= 0) return null;

  // Shrink small-sample splits toward league average so a stat like
  // 1-for-30 K's (0.033) doesn't get treated as a true talent rate.
  const bf: number = split.bf || 0;
  const shrink = (rate: number, league: number, stab: number) =>
    (rate * bf + league * stab) / (bf + stab);

  if (stat === "batter_strikeouts") {
    if (!(split.kPerBF >= 0)) return null;
    return shrink(split.kPerBF, LEAGUE_AVG.kPerPA, 80);
  }
  if (stat === "batter_hits") {
    if (!(split.hPerBF >= 0)) return null;
    return shrink(split.hPerBF, LEAGUE_AVG.hPerPA, 200);
  }
  if (stat === "batter_total_bases") {
    const league = LEAGUE_AVG.tbPerPA;
    if (split.tbPerBF > 0) return shrink(split.tbPerBF, league, 200);
    if (split.hPerBF >= 0) {
      const tbProxy = split.hPerBF * (LEAGUE_AVG.tbPerPA / LEAGUE_AVG.hPerPA);
      return shrink(tbProxy, league, 200);
    }
    return null;
  }
  return null;
}

