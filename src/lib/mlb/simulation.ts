import {
  LEAGUE_AVG_K_RATE, LEAGUE_AVG_H_RATE, LEAGUE_AVG_STRIKE_PCT,
  REGRESSION_BF, PARK_FACTOR_NEUTRAL, RECENT_FORM_WEIGHT,
  SEASON_WEIGHTS, DEFAULT_PARK_FACTORS, DEFAULT_HIT_PARK_FACTORS,
  normalizeTeam,
} from "./constants";
import type {
  PitcherSeason, GameLog, RecentFormRates, MatchupHistory,
  BlendedKResult, KPredictionResult, HPredictionResult, MLBPrediction,
} from "./types";

// ── Math helpers ──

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
  const profile = currentGS < 5 ? "early" : currentGS < 15 ? "mid" : "late";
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
  const regressed = (rawK * totalBF + LEAGUE_AVG_K_RATE * REGRESSION_BF) / (totalBF + REGRESSION_BF);
  return { blendedK: regressed, rawK, totalBF, currentGS };
}

// ── Prediction engines ──

function generateDistribution(expectedVal: number, maxVal = 18): { k: number; prob: number }[] {
  const dist = [];
  for (let k = 0; k <= maxVal; k++) dist.push({ k, prob: poissonPMF(k, expectedVal) });
  return dist;
}

function generateOverProbs(expectedVal: number, lines: number[]): Record<number, number> {
  const overProbs: Record<number, number> = {};
  for (const line of lines) {
    overProbs[line] = 1 - poissonCDF(Math.floor(line), expectedVal);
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
  let expectedK = adjustedK * params.estBF;

  let recentFormInfo: KPredictionResult["recentFormInfo"] = null;
  if (params.recentForm && params.recentForm.kPerBF != null) {
    const recentExpectedK = params.recentForm.kPerBF * params.estBF;
    recentFormInfo = { recentExpectedK, recentKPerBF: params.recentForm.kPerBF, games: params.recentForm.games };
    expectedK = expectedK * (1 - RECENT_FORM_WEIGHT) + recentExpectedK * RECENT_FORM_WEIGHT;
  }

  let matchupBlend: KPredictionResult["matchupBlend"] = null;
  if (params.matchupHistory && params.matchupHistory.games >= 2) {
    const histK = params.matchupHistory.avgK;
    const w = Math.min(params.matchupHistory.games * 0.05, 0.20);
    matchupBlend = { historyK: histK, weight: w, games: params.matchupHistory.games, beforeBlend: expectedK };
    expectedK = expectedK * (1 - w) + histK * w;
  }

  return {
    adjustedK, expectedK, strikeAdj, recentFormInfo, matchupBlend,
    dist: generateDistribution(expectedK),
    overProbs: generateOverProbs(expectedK, [2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5, 9.5, 10.5]),
  };
}

function runHitsPrediction(params: {
  pitcherHRate: number; teamHRate: number; parkFactor: number; estBF: number;
  recentForm: RecentFormRates | null; matchupHistory: MatchupHistory | null;
}): HPredictionResult {
  let adjustedH = log5(params.pitcherHRate, params.teamHRate, LEAGUE_AVG_H_RATE) * (params.parkFactor / PARK_FACTOR_NEUTRAL);
  let expectedH = adjustedH * params.estBF;

  let recentFormInfo: HPredictionResult["recentFormInfo"] = null;
  if (params.recentForm && params.recentForm.hPerBF != null) {
    const recentExpectedH = params.recentForm.hPerBF * params.estBF;
    recentFormInfo = { recentExpectedH, recentHPerBF: params.recentForm.hPerBF, games: params.recentForm.games };
    expectedH = expectedH * (1 - RECENT_FORM_WEIGHT) + recentExpectedH * RECENT_FORM_WEIGHT;
  }

  let matchupBlend: HPredictionResult["matchupBlend"] = null;
  if (params.matchupHistory && params.matchupHistory.games >= 2) {
    const histH = params.matchupHistory.avgH;
    const w = Math.min(params.matchupHistory.games * 0.05, 0.20);
    matchupBlend = { historyH: histH, weight: w, games: params.matchupHistory.games };
    expectedH = expectedH * (1 - w) + histH * w;
  }

  return {
    adjustedH, expectedH, recentFormInfo, matchupBlend,
    dist: generateDistribution(expectedH, 15),
    overProbs: generateOverProbs(expectedH, [1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5]),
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
  gameLogs: GameLog[] | null,
): MLBPrediction | null {
  const seasons = pitcherData[pitcher];
  if (!seasons) return null;
  const blend = computeBlendedKRate(seasons);
  if (!blend) return null;

  const teamK = teamKRates?.[oppTeam] || LEAGUE_AVG_K_RATE;
  const parkFK = DEFAULT_PARK_FACTORS[pitcherTeam] || 100;
  const parkFH = DEFAULT_HIT_PARK_FACTORS[pitcherTeam] || 100;
  const estBF = estimateBF(seasons, gameLogs, pitcher);
  const strikePct = gameLogs ? getPitcherStrikePct(gameLogs, pitcher) : null;
  const recentForm = gameLogs ? getRecentFormRates(gameLogs, pitcher) : null;
  const matchupHistory = gameLogs ? getMatchupHistory(gameLogs, pitcher, oppTeam) : null;
  const pitcherHRate = gameLogs ? (getPitcherHitsRate(gameLogs, pitcher) || LEAGUE_AVG_H_RATE) : LEAGUE_AVG_H_RATE;
  const teamHRate = LEAGUE_AVG_H_RATE + (LEAGUE_AVG_K_RATE - teamK) * 0.4;

  const kResult = runKPrediction({
    pitcherKRate: blend.blendedK, teamKRate: teamK, parkFactor: parkFK,
    estBF, strikePct, recentForm, matchupHistory,
  });

  const hResult = runHitsPrediction({
    pitcherHRate, teamHRate, parkFactor: parkFH,
    estBF, recentForm, matchupHistory,
  });

  return {
    pitcher, pitcherTeam, oppTeam, venue, estBF, strikePct,
    pitcherK: blend.blendedK, teamK, adjustedK: kResult.adjustedK,
    expectedK: kResult.expectedK, kDist: kResult.dist, kOverProbs: kResult.overProbs,
    strikeAdj: kResult.strikeAdj, kRecentForm: kResult.recentFormInfo, kMatchupBlend: kResult.matchupBlend,
    pitcherH: pitcherHRate, teamH: teamHRate, adjustedH: hResult.adjustedH,
    expectedH: hResult.expectedH, hDist: hResult.dist, hOverProbs: hResult.overProbs,
    hRecentForm: hResult.recentFormInfo, hMatchupBlend: hResult.matchupBlend,
  };
}

// ── Probability to American odds ──
export function probToAmericanOdds(p: number): string {
  if (p <= 0 || p >= 1) return "N/A";
  return p >= 0.5 ? Math.round(-100 * p / (1 - p)).toString() : "+" + Math.round(100 * (1 - p) / p);
}
