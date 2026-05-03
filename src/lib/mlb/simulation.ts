import {
  LEAGUE_AVG_K_RATE, LEAGUE_AVG_H_RATE, LEAGUE_AVG_STRIKE_PCT,
  K_REGRESSION_BF, H_REGRESSION_BF, PARK_FACTOR_NEUTRAL, RECENT_FORM_WEIGHT,
  SEASON_WEIGHTS, DEFAULT_PARK_FACTORS, DEFAULT_HIT_PARK_FACTORS, DEFAULT_K_PARK_FACTORS,
  normalizeTeam,
} from "./constants";
import type {
  PitcherSeason, GameLog, RecentFormRates, MatchupHistory,
  BlendedKResult, KPredictionResult, HPredictionResult, MLBPrediction,
} from "./types";
import type { PitcherSplits } from "@/hooks/useMLBLineupData";

// ── Math helpers ──

// Overdispersion parameters — calibrated to account for BF uncertainty and game-state variance
export const K_OVERDISPERSION = 8.0;  // Lower = more spread. 8 gives ~20% more variance than Poisson for typical K counts
export const H_OVERDISPERSION = 6.0;  // Hits are noisier, so slightly more overdispersion

function poissonPMF(k: number, lambda: number): number {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  let logP = -lambda + k * Math.log(lambda);
  for (let i = 2; i <= k; i++) logP -= Math.log(i);
  return Math.exp(logP);
}

function poissonCDF(k: number, lambda: number): number {
  let sum = 0;
  for (let i = 0; i <= k; i++) sum += poissonPMF(i, lambda);
  return sum;
}

// Log-gamma function (Lanczos approximation)
function logGamma(z: number): number {
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  z -= 1;
  const g = 7;
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

// Negative binomial PMF: P(X = k) given mean mu and dispersion r
// Uses the (r, p) parameterization where p = r/(r+mu)
function negBinomPMF(k: number, mu: number, r: number): number {
  if (mu <= 0) return k === 0 ? 1 : 0;
  if (r <= 0) return poissonPMF(k, mu);
  const p = r / (r + mu);
  const logP = logGamma(k + r) - logGamma(k + 1) - logGamma(r)
    + r * Math.log(p) + k * Math.log(1 - p);
  return Math.exp(logP);
}

function negBinomCDF(k: number, mu: number, r: number): number {
  let sum = 0;
  for (let i = 0; i <= k; i++) sum += negBinomPMF(i, mu, r);
  return Math.min(sum, 1.0);
}

function log5(pRate: number, tRate: number, lRate: number): number {
  const num = (pRate * tRate) / lRate;
  const den = num + ((1 - pRate) * (1 - tRate)) / (1 - lRate);
  return den === 0 ? lRate : num / den;
}

function strikeRateAdjustment(strikePct: number | null): number {
  if (!strikePct || strikePct <= 0) return 1.0;
  return 1.0 + (strikePct - LEAGUE_AVG_STRIKE_PCT) * 0.8;
}

// ── Data extraction ──

function getRecentStarts(gameLogs: GameLog[], pitcherName: string, n = 5): GameLog[] {
  return gameLogs
    .filter(g => g.name === pitcherName && g.isStart && g.bf > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, n);
}

export function getRecentFormRates(gameLogs: GameLog[], pitcherName: string): RecentFormRates | null {
  const recent = getRecentStarts(gameLogs, pitcherName, 5);
  if (recent.length < 3) return null;
  const totalBF = recent.reduce((a, g) => a + g.bf, 0);
  const totalK = recent.reduce((a, g) => a + g.so, 0);
  const totalH = recent.reduce((a, g) => a + g.hits, 0);
  return {
    kPerBF: totalBF > 0 ? totalK / totalBF : null,
    hPerBF: totalBF > 0 ? totalH / totalBF : null,
    avgK: totalK / recent.length,
    avgH: totalH / recent.length,
    games: recent.length,
  };
}

function getPitcherStrikePct(gameLogs: GameLog[], pitcherName: string): number | null {
  const starts = gameLogs.filter(g =>
    g.name === pitcherName && g.isStart && g.pitches > 0 && g.strikes > 0
  ).slice(-10);
  if (starts.length < 3) return null;
  const ts = starts.reduce((a, g) => a + g.strikes, 0);
  const tp = starts.reduce((a, g) => a + g.pitches, 0);
  return tp > 0 ? ts / tp : null;
}

function getMatchupHistory(gameLogs: GameLog[], pitcherName: string, oppTeam: string): MatchupHistory | null {
  const matchups = gameLogs.filter(g =>
    g.name === pitcherName && g.isStart && normalizeTeam(g.opponent) === oppTeam && g.bf > 0
  );
  if (matchups.length < 2) return null;
  return {
    games: matchups.length,
    totalK: matchups.reduce((a, g) => a + g.so, 0),
    totalH: matchups.reduce((a, g) => a + g.hits, 0),
    totalBF: matchups.reduce((a, g) => a + g.bf, 0),
    avgK: matchups.reduce((a, g) => a + g.so, 0) / matchups.length,
    avgH: matchups.reduce((a, g) => a + g.hits, 0) / matchups.length,
  };
}

function getPitcherHitsRate(gameLogs: GameLog[], pitcherName: string): number | null {
  const starts = getRecentStarts(gameLogs, pitcherName, 15);
  if (starts.length < 3) return null;
  const totalH = starts.reduce((a, g) => a + g.hits, 0);
  const totalBF = starts.reduce((a, g) => a + g.bf, 0);
  return totalBF > 0 ? totalH / totalBF : null;
}

function estimateBF(seasons: PitcherSeason[], gameLogs: GameLog[] | null, pitcherName: string): number {
  if (gameLogs && gameLogs.length) {
    const starts = getRecentStarts(gameLogs, pitcherName, 7);
    if (starts.length >= 2) {
      const withPitches = starts.filter(g => g.pitches > 0);
      if (withPitches.length >= 2) {
        const avgPitches = Math.min(withPitches.reduce((a, g) => a + g.pitches, 0) / withPitches.length, 100);
        const avgPPBF = withPitches.reduce((a, g) => a + g.pitches / g.bf, 0) / withPitches.length;
        return Math.min(Math.max(avgPitches / avgPPBF, 15), 32);
      }
      const avg = starts.reduce((a, g) => a + g.bf, 0) / starts.length;
      return Math.min(Math.max(avg, 15), 32);
    }
  }
  const latest = [...seasons].sort((a, b) => b.season - a.season)[0];
  if (latest.gs > 0 && latest.tbf > 0) return Math.min(Math.max(latest.tbf / latest.gs, 15), 32);
  if (latest.ip > 0) return Math.min(Math.max(latest.ip * 4.3, 15), 32);
  return 25;
}

function computeBlendedKRate(pitcherSeasons: PitcherSeason[]): BlendedKResult | null {
  if (!pitcherSeasons.length) return null;
  const sorted = [...pitcherSeasons].sort((a, b) => b.season - a.season);
  const currentGS = sorted[0]?.gs || 0;
  const profile = currentGS < 8 ? "early" : currentGS < 20 ? "mid" : "late";
  const weights = SEASON_WEIGHTS[profile];
  const keys = ["current", "last", "two_ago"] as const;
  let wSum = 0, wTotal = 0;
  sorted.slice(0, 3).forEach((s, i) => {
    const w = weights[keys[i]] * Math.min(s.tbf / 400, 1);
    wSum += s.kPerBF * w;
    wTotal += w;
  });
  const rawK = wTotal === 0 ? LEAGUE_AVG_K_RATE : wSum / wTotal;
  const totalBF = pitcherSeasons.reduce((a, s) => a + s.tbf, 0);
  const regressed = (rawK * totalBF + LEAGUE_AVG_K_RATE * K_REGRESSION_BF) / (totalBF + K_REGRESSION_BF);
  return { blendedK: regressed, rawK, totalBF, currentGS };
}

// ── Prediction engines ──

function generateDistribution(expectedVal: number, maxVal = 18, overdispersion?: number): { k: number; prob: number }[] {
  const dist = [];
  const r = overdispersion ?? K_OVERDISPERSION;
  for (let k = 0; k <= maxVal; k++) dist.push({ k, prob: negBinomPMF(k, expectedVal, r) });
  return dist;
}

function generateOverProbs(expectedVal: number, lines: number[], overdispersion?: number): Record<number, number> {
  const overProbs: Record<number, number> = {};
  const r = overdispersion ?? K_OVERDISPERSION;
  for (const line of lines) {
    overProbs[line] = 1 - negBinomCDF(Math.floor(line), expectedVal, r);
  }
  return overProbs;
}

function runKPrediction(params: {
  pitcherKRate: number; teamKRate: number; parkFactor: number; estBF: number;
  strikePct: number | null; recentForm: RecentFormRates | null; matchupHistory: MatchupHistory | null;
}): KPredictionResult {
  let adjustedK = log5(params.pitcherKRate, params.teamKRate, LEAGUE_AVG_K_RATE) * (params.parkFactor / PARK_FACTOR_NEUTRAL);
  const strikeAdj = strikeRateAdjustment(params.strikePct);
  adjustedK *= strikeAdj;
  const baselineExpectedK = adjustedK * params.estBF;

  let recentExpectedK: number | null = null;
  let recentFormInfo: KPredictionResult["recentFormInfo"] = null;
  if (params.recentForm && params.recentForm.kPerBF != null) {
    recentExpectedK = params.recentForm.kPerBF * params.estBF;
    recentFormInfo = { recentExpectedK, recentKPerBF: params.recentForm.kPerBF, games: params.recentForm.games };
  }

  let histK: number | null = null;
  let matchupBlend: KPredictionResult["matchupBlend"] = null;
  let rawHistWeight = 0;
  if (params.matchupHistory && params.matchupHistory.games >= 2) {
    histK = params.matchupHistory.avgK;
    rawHistWeight = Math.min(params.matchupHistory.games * 0.05, 0.20);
  }

  // Cap combined alt-signal weight at 0.25 to limit small-sample noise
  const rawRecentWeight = recentExpectedK != null ? RECENT_FORM_WEIGHT : 0;
  const totalAltWeight = rawRecentWeight + rawHistWeight;
  const scale = totalAltWeight > 0.25 ? 0.25 / totalAltWeight : 1;
  const recentWeight = rawRecentWeight * scale;
  const histWeight = rawHistWeight * scale;
  const baseWeight = 1 - recentWeight - histWeight;

  let expectedK = baselineExpectedK * baseWeight;
  if (recentExpectedK != null) expectedK += recentExpectedK * recentWeight;
  if (histK != null) {
    expectedK += histK * histWeight;
    matchupBlend = { historyK: histK, weight: histWeight, games: params.matchupHistory!.games, beforeBlend: baselineExpectedK };
  }

  // Confidence thresholds calibrated for pitcher prop scale (K's: 0–10, hits: 0–9).
  // Edge thresholds are absolute, not normalized — adjust if changing prop types.
  return {
    adjustedK, expectedK, strikeAdj, recentFormInfo, matchupBlend,
    dist: generateDistribution(expectedK, 18, K_OVERDISPERSION),
    overProbs: generateOverProbs(expectedK, [2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5, 9.5, 10.5], K_OVERDISPERSION),
  };
}

function runHitsPrediction(params: {
  pitcherHRate: number; teamHRate: number; parkFactor: number; estBF: number;
  recentForm: RecentFormRates | null; matchupHistory: MatchupHistory | null;
}): HPredictionResult {
  const adjustedH = log5(params.pitcherHRate, params.teamHRate, LEAGUE_AVG_H_RATE) * (params.parkFactor / PARK_FACTOR_NEUTRAL);
  const baselineExpectedH = adjustedH * params.estBF;

  let recentExpectedH: number | null = null;
  let recentFormInfo: HPredictionResult["recentFormInfo"] = null;
  if (params.recentForm && params.recentForm.hPerBF != null) {
    recentExpectedH = params.recentForm.hPerBF * params.estBF;
    recentFormInfo = { recentExpectedH, recentHPerBF: params.recentForm.hPerBF, games: params.recentForm.games };
  }

  let histH: number | null = null;
  let matchupBlend: HPredictionResult["matchupBlend"] = null;
  let rawHistWeight = 0;
  if (params.matchupHistory && params.matchupHistory.games >= 2) {
    histH = params.matchupHistory.avgH;
    rawHistWeight = Math.min(params.matchupHistory.games * 0.05, 0.20);
  }

  const rawRecentWeight = recentExpectedH != null ? RECENT_FORM_WEIGHT : 0;
  const totalAltWeight = rawRecentWeight + rawHistWeight;
  const scale = totalAltWeight > 0.25 ? 0.25 / totalAltWeight : 1;
  const recentWeight = rawRecentWeight * scale;
  const histWeight = rawHistWeight * scale;
  const baseWeight = 1 - recentWeight - histWeight;

  let expectedH = baselineExpectedH * baseWeight;
  if (recentExpectedH != null) expectedH += recentExpectedH * recentWeight;
  if (histH != null) {
    expectedH += histH * histWeight;
    matchupBlend = { historyH: histH, weight: histWeight, games: params.matchupHistory!.games };
  }

  return {
    adjustedH, expectedH, recentFormInfo, matchupBlend,
    dist: generateDistribution(expectedH, 15, H_OVERDISPERSION),
    overProbs: generateOverProbs(expectedH, [1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5, 9.5], H_OVERDISPERSION),
  };
}

// ── Build full prediction ──

export function buildPrediction(
  pitcher: string,
  pitcherTeam: string,
  oppTeam: string,
  venue: string,
  pitcherData: Record<string, PitcherSeason[]>,
  teamKRates: Record<string, number> | null,
  teamHRates: Record<string, number> | null,
  gameLogs: GameLog[] | null,
  lineupData?: {
    lineupKRate: number | null;
    pitcherSplits: PitcherSplits | null;
    leftyCount: number;
    rightyCount: number;
  } | null,
): MLBPrediction | null {
  const seasons = pitcherData[pitcher];
  if (!seasons) return null;
  const blend = computeBlendedKRate(seasons);
  if (!blend) return null;

  // Fallback chain: lineup K rate → team season K rate → league average
  let teamK: number;
  let teamKSource: "lineup" | "team" | "league";
  if (lineupData?.lineupKRate != null) {
    teamK = lineupData.lineupKRate;
    teamKSource = "lineup";
  } else if (teamKRates?.[oppTeam] != null) {
    teamK = teamKRates[oppTeam];
    teamKSource = "team";
  } else {
    teamK = LEAGUE_AVG_K_RATE;
    teamKSource = "league";
  }

  // K park factors are essentially neutral; use dedicated table instead of run-scoring factors
  const parkFK = DEFAULT_K_PARK_FACTORS[pitcherTeam] || 100;
  const parkFH = DEFAULT_HIT_PARK_FACTORS[pitcherTeam] || 100;
  const estBF = estimateBF(seasons, gameLogs, pitcher);
  const strikePct = gameLogs ? getPitcherStrikePct(gameLogs, pitcher) : null;
  const recentForm = gameLogs ? getRecentFormRates(gameLogs, pitcher) : null;
  const matchupHistory = gameLogs ? getMatchupHistory(gameLogs, pitcher, oppTeam) : null;
  const pitcherHRateRaw = gameLogs ? (getPitcherHitsRate(gameLogs, pitcher) || LEAGUE_AVG_H_RATE) : LEAGUE_AVG_H_RATE;

  // Apply Bayesian regression to hit rate (was previously unregressed)
  const hitsStarts = gameLogs ? gameLogs.filter(g => g.name === pitcher && g.isStart && g.bf > 0) : [];
  const hitsBF = hitsStarts.reduce((a, g) => a + g.bf, 0);
  const pitcherHRate = hitsBF > 0
    ? (pitcherHRateRaw * hitsBF + LEAGUE_AVG_H_RATE * H_REGRESSION_BF) / (hitsBF + H_REGRESSION_BF)
    : LEAGUE_AVG_H_RATE;

  // Prefer measured team H/PA when available; fall back to inferring from K rate
  const teamHRate = teamHRates?.[oppTeam] != null
    ? teamHRates[oppTeam]
    : LEAGUE_AVG_H_RATE + (LEAGUE_AVG_K_RATE - teamK) * 0.4;

  // Platoon-adjusted pitcher K rate
  let pitcherKForMatchup = blend.blendedK;
  if (lineupData?.pitcherSplits && lineupData.leftyCount + lineupData.rightyCount > 0) {
    const total = lineupData.leftyCount + lineupData.rightyCount;
    const vsL = lineupData.pitcherSplits.vsLeft;
    const vsR = lineupData.pitcherSplits.vsRight;
    if (vsL.bf >= 50 && vsR.bf >= 50) {
      const platoon = (lineupData.leftyCount / total) * vsL.kPerBF + (lineupData.rightyCount / total) * vsR.kPerBF;
      pitcherKForMatchup = platoon * 0.70 + blend.blendedK * 0.30;
    } else if (vsL.bf >= 30 || vsR.bf >= 30) {
      const platoon = (lineupData.leftyCount / total) * vsL.kPerBF + (lineupData.rightyCount / total) * vsR.kPerBF;
      pitcherKForMatchup = platoon * 0.50 + blend.blendedK * 0.50;
    }
  }

  // Platoon-adjusted pitcher hit rate
  let pitcherHForMatchup = pitcherHRate;
  if (lineupData?.pitcherSplits && lineupData.leftyCount + lineupData.rightyCount > 0) {
    const total = lineupData.leftyCount + lineupData.rightyCount;
    const vsL = lineupData.pitcherSplits.vsLeft;
    const vsR = lineupData.pitcherSplits.vsRight;
    if (vsL.bf >= 50 && vsR.bf >= 50) {
      const platoon = (lineupData.leftyCount / total) * vsL.hPerBF + (lineupData.rightyCount / total) * vsR.hPerBF;
      pitcherHForMatchup = platoon * 0.70 + pitcherHRate * 0.30;
    } else if (vsL.bf >= 30 || vsR.bf >= 30) {
      const platoon = (lineupData.leftyCount / total) * vsL.hPerBF + (lineupData.rightyCount / total) * vsR.hPerBF;
      pitcherHForMatchup = platoon * 0.50 + pitcherHRate * 0.50;
    }
  }

  const kResult = runKPrediction({
    pitcherKRate: pitcherKForMatchup, teamKRate: teamK, parkFactor: parkFK,
    estBF, strikePct, recentForm, matchupHistory,
  });

  const hResult = runHitsPrediction({
    pitcherHRate: pitcherHForMatchup, teamHRate, parkFactor: parkFH,
    estBF, recentForm, matchupHistory,
  });

  const platoonUsed = pitcherKForMatchup !== blend.blendedK || pitcherHForMatchup !== pitcherHRate;

  return {
    pitcher, pitcherTeam, oppTeam, venue, estBF, strikePct,
    pitcherK: blend.blendedK, teamK, adjustedK: kResult.adjustedK,
    expectedK: kResult.expectedK, kDist: kResult.dist, kOverProbs: kResult.overProbs,
    strikeAdj: kResult.strikeAdj, kRecentForm: kResult.recentFormInfo, kMatchupBlend: kResult.matchupBlend,
    pitcherH: pitcherHRate, teamH: teamHRate, adjustedH: hResult.adjustedH,
    expectedH: hResult.expectedH, hDist: hResult.dist, hOverProbs: hResult.overProbs,
    hRecentForm: hResult.recentFormInfo, hMatchupBlend: hResult.matchupBlend,
    teamKSource, platoonUsed,
    vsLeftK: lineupData?.pitcherSplits?.vsLeft.kPerBF ?? null,
    vsRightK: lineupData?.pitcherSplits?.vsRight.kPerBF ?? null,
    vsLeftH: lineupData?.pitcherSplits?.vsLeft.hPerBF ?? null,
    vsRightH: lineupData?.pitcherSplits?.vsRight.hPerBF ?? null,
    leftyCount: lineupData?.leftyCount ?? 0,
    rightyCount: lineupData?.rightyCount ?? 0,
  };
}

// ── Probability to American odds ──
export function probToAmericanOdds(p: number): string {
  if (p <= 0 || p >= 1) return "N/A";
  return p >= 0.5 ? Math.round(-100 * p / (1 - p)).toString() : "+" + Math.round(100 * (1 - p) / p);
}
