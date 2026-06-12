// ── HR Probability Simulation Engine ──
// Implements the research framework: Beta-Binomial MC, 170 PA Bayesian regression,
// Log5 matchup, log-odds space adjustments, pitcher FB% proxy, optional Statcast barrel rate.

import type { BatterProfile, BatterSeasonStats, BatterPlatoonSplits } from "./batterTypes";
import type { GameLog } from "./types";

// ── Constants ──

const LEAGUE_AVG_HR_PER_PA = 0.030; // ~3.0% league average HR/PA
const LEAGUE_AVG_HR_PER_FB = 0.12;  // ~12% league avg HR/FB rate
const LEAGUE_AVG_BARREL_RATE = 0.075; // ~7.5% league avg barrel rate
const HR_STABILIZATION_PA = 170;     // From research: HR/PA stabilizes at 170 PA
const BETA_BINOMIAL_CONCENTRATION = 40; // Lower = more variance (rare event needs wider dist)

// PA distributions by lineup slot (empirical)
const PA_DISTRIBUTIONS: Record<number, { pa: number; weight: number }[]> = {
  1: [{ pa: 3, weight: 0.03 }, { pa: 4, weight: 0.35 }, { pa: 5, weight: 0.47 }, { pa: 6, weight: 0.15 }],
  2: [{ pa: 3, weight: 0.04 }, { pa: 4, weight: 0.40 }, { pa: 5, weight: 0.44 }, { pa: 6, weight: 0.12 }],
  3: [{ pa: 3, weight: 0.05 }, { pa: 4, weight: 0.42 }, { pa: 5, weight: 0.42 }, { pa: 6, weight: 0.11 }],
  4: [{ pa: 3, weight: 0.06 }, { pa: 4, weight: 0.44 }, { pa: 5, weight: 0.40 }, { pa: 6, weight: 0.10 }],
  5: [{ pa: 3, weight: 0.08 }, { pa: 4, weight: 0.47 }, { pa: 5, weight: 0.37 }, { pa: 6, weight: 0.08 }],
  6: [{ pa: 3, weight: 0.10 }, { pa: 4, weight: 0.50 }, { pa: 5, weight: 0.34 }, { pa: 6, weight: 0.06 }],
  7: [{ pa: 3, weight: 0.13 }, { pa: 4, weight: 0.52 }, { pa: 5, weight: 0.30 }, { pa: 6, weight: 0.05 }],
  8: [{ pa: 3, weight: 0.16 }, { pa: 4, weight: 0.53 }, { pa: 5, weight: 0.27 }, { pa: 6, weight: 0.04 }],
  9: [{ pa: 3, weight: 0.18 }, { pa: 4, weight: 0.52 }, { pa: 5, weight: 0.26 }, { pa: 6, weight: 0.04 }],
};

const DEFAULT_PA_DIST = PA_DISTRIBUTIONS[5]; // fallback if no lineup slot

// HR-specific park factors (scale: 100 = neutral)
// These differ significantly from general run park factors
export const HR_PARK_FACTORS: Record<string, number> = {
  ARI: 108, ATL: 100, BAL: 107, BOS: 101, CHC: 102,
  CHW: 103, CIN: 112, CLE: 97,  COL: 118, DET: 97,
  HOU: 104, KCR: 88,  LAA: 99,  LAD: 93,  MIA: 91,
  MIL: 104, MIN: 103, NYM: 95,  NYY: 114, OAK: 92,
  PHI: 110, PIT: 92,  SDP: 94,  SFG: 86,  SEA: 96,
  STL: 97,  TBR: 93,  TEX: 105, TOR: 105, WSN: 99,
};

// ── Statcast Data Types ──

export interface StatcastBatterData {
  playerName: string;
  barrelRate: number;      // barrel_batted_rate (0-1 scale, e.g. 0.12 = 12%)
  exitVeloAvg: number;     // exit_velocity_avg (mph)
  sweetSpotPct: number;    // sweet_spot_percent (0-1 scale)
  hardHitPct: number;      // hard_hit_percent (0-1 scale)
  xwOBA: number;           // xwoba
  pa: number;              // plate appearances for context
}

export type StatcastLookup = Record<string, StatcastBatterData>;

// ── Pitcher Statcast (admin-uploaded CSV with real FB%, HR, BF) ──
export interface PitcherStatcastData {
  pitcherName: string;
  fbPct: number;     // fly-ball %, 0-1 scale
  hr: number;        // home runs allowed
  bf: number;        // batters faced
  hrPerBF: number;   // = hr / bf
  xba?: number | null;   // expected batting average against (0-1 scale)
  woba?: number | null;  // actual wOBA against (0-1 scale)
  xwoba?: number | null; // expected wOBA against (0-1 scale)
  kPct?: number | null;  // strikeout rate (0-1 scale)
}
export type PitcherStatcastLookup = Record<string, PitcherStatcastData>;

// ── HR Simulation Result ──

export interface HRSimulationResult {
  batterName: string;
  batterTeam: string;
  oppPitcher: string | null;
  oppTeam: string;
  game: string;

  // Core output
  hrProbability: number;        // P(≥1 HR) — the 0.5+ prop probability
  perPARate: number;            // final adjusted per-PA HR rate
  expectedHR: number;           // expected HR count for the game

  // Breakdown
  rawHRRate: number;            // observed season HR/PA
  regressedHRRate: number;      // after Bayesian regression
  matchupRate: number;          // after Log5 vs pitcher
  parkFactor: number;           // HR-specific park factor used
  platoonAdjusted: boolean;
  platoonRate: number | null;

  // Pitcher context
  oppPitcherHand: "L" | "R" | null;
  pitcherHRPerBF: number | null;
  pitcherEstFBPct: number | null;

  // Statcast (if available)
  barrelRate: number | null;
  exitVeloAvg: number | null;
  sweetSpotPct: number | null;
  hardHitPct: number | null;
  xwOBA: number | null;
  seasonHR: number;
  statcastModifier: number | null; // multiplier applied from barrel + hard-hit rate

  // Weather
  tempF: number | null;
  humidity: number | null;
  isDome: boolean;
  weatherModifier: number | null;

  // Context
  estPA: number;
  lineupSlot: number | null;
  currentSeasonPA: number;
  priorYearRate: number | null;

  // Confidence
  confidence: "high" | "medium" | "low";
  confidenceNote: string;
}

// ── Math Helpers ──

function logit(p: number): number {
  p = Math.max(p, 0.0001);
  p = Math.min(p, 0.9999);
  return Math.log(p / (1 - p));
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function log5(pBat: number, pPit: number, pLg: number): number {
  const num = (pBat * pPit) / pLg;
  const den = num + ((1 - pBat) * (1 - pPit)) / (1 - pLg);
  return den === 0 ? pLg : num / den;
}


// ── Bayesian Regression (K = 170 PA) ──

function regressHRRate(observedRate: number, observedPA: number, priorRate: number): number {
  return (observedRate * observedPA + priorRate * HR_STABILIZATION_PA) / (observedPA + HR_STABILIZATION_PA);
}

// ── Pitcher HR/BF Rate from Game Logs ──

function getPitcherHRRate(
  gameLogs: GameLog[] | null,
  pitcherName: string,
  pitcherStatcast: PitcherStatcastLookup | null = null,
): {
  hrPerBF: number | null;
  estFBPct: number | null;
  totalBF: number;
  source: "statcast" | "gamelogs" | "none";
} {
  // Prefer admin-uploaded pitcher Statcast CSV when available (real FB%, HR, BF)
  if (pitcherStatcast && pitcherName) {
    const targetLower = pitcherName.toLowerCase();
    const lastName = pitcherName.split(" ").pop()?.toLowerCase() || "";
    const keys = Object.keys(pitcherStatcast);
    let match = keys.find(k => k.toLowerCase() === targetLower);
    if (!match && lastName.length > 2) {
      const candidates = keys.filter(k => k.split(" ").pop()?.toLowerCase() === lastName);
      if (candidates.length === 1) match = candidates[0];
    }
    if (match) {
      const p = pitcherStatcast[match];
      return { hrPerBF: p.hrPerBF, estFBPct: p.fbPct, totalBF: p.bf, source: "statcast" };
    }
  }

  if (!gameLogs) return { hrPerBF: null, estFBPct: null, totalBF: 0, source: "none" };

  const targetLower = pitcherName.toLowerCase();
  const lastName = pitcherName.split(" ").pop()?.toLowerCase() || "";

  const starts = gameLogs
    .filter(g => {
      if (!g.isStart || !g.bf || g.bf <= 0) return false;
      const logName = (g.name || "").toLowerCase();
      return logName === targetLower ||
        (lastName.length > 2 && logName.split(" ").pop() === lastName);
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 15);

  if (starts.length < 3) return { hrPerBF: null, estFBPct: null, totalBF: 0, source: "none" };

  const totalBF = starts.reduce((a, g) => a + g.bf, 0);
  const totalHR = starts.reduce((a, g) => a + g.hr, 0);
  const totalK = starts.reduce((a, g) => a + g.so, 0);
  const totalBB = starts.reduce((a, g) => a + g.bb, 0);

  const hrPerBF = totalBF > 0 ? totalHR / totalBF : null;

  // Estimate FB% from game logs (proxy) when no real Statcast value uploaded
  let estFBPct: number | null = null;
  const bip = totalBF - totalK - totalBB;
  if (bip > 0 && totalHR > 0) {
    const estFB = totalHR / LEAGUE_AVG_HR_PER_FB;
    estFBPct = Math.min(estFB / bip, 0.65);
  }

  return { hrPerBF, estFBPct, totalBF, source: "gamelogs" };
}

// ── Statcast Barrel Rate Modifier ──
// Barrel rate is the strongest predictor. When available, use it to adjust the baseline.
// A batter with 15% barrel rate vs league avg 7.5% should get a ~1.25x boost.
// We apply this in log-odds space to prevent overshooting.

function computeStatcastModifier(barrelRate: number | null, hardHitPct: number | null = null): number | null {
  if (barrelRate == null || barrelRate <= 0) return null;
  let ratio = barrelRate / LEAGUE_AVG_BARREL_RATE;
  if (hardHitPct != null && hardHitPct > 0) {
    const hhRatio = hardHitPct / 0.395;
    ratio = ratio * 0.85 + (ratio * hhRatio * 0.15);
  }
  // Compress: only apply 10% of the excess signal since barrel rate is already reflected in HR/PA
  const modifier = 1 + 0.10 * (ratio - 1);
  return Math.max(0.90, Math.min(modifier, 1.12));
}

// ── Weather Modifier (temp + humidity, no wind) ──
export function computeWeatherModifier(
  temp: number | null,
  humidity: number | null,
  isDome: boolean,
): number {
  if (isDome || temp == null) return 1.0;
  let modifier = 1.0;
  // ~+0.1% ball carry per °F above 72°F baseline
  modifier *= 1 + (temp - 72) * 0.001;
  // Humidity: slight positive effect (water vapor lighter than N2/O2)
  if (humidity != null) {
    modifier *= 1 + (humidity - 50) * 0.0003;
  }
  return Math.max(0.90, Math.min(modifier, 1.15));
}

// ── Main HR Simulation ──

export function simulateHRProbability(params: {
  batter: BatterProfile;
  lineupSlot: number | null;
  oppPitcherHand: "L" | "R" | null;
  oppPitcherName: string | null;
  oppTeam: string;
  game: string;
  parkTeam: string; // home team abbr (game venue)
  gameLogs: GameLog[] | null;
  statcastData: StatcastLookup | null;
  pitcherStatcast?: PitcherStatcastLookup | null;
  weather?: { temp_f: number | null; humidity: number | null; is_dome: boolean } | null;
}): HRSimulationResult {
  const { batter, lineupSlot, oppPitcherHand, oppPitcherName, oppTeam, game, parkTeam, gameLogs, statcastData, pitcherStatcast, weather } = params;

  // 1. Get batter's raw HR/PA rate
  const current = batter.seasons[0] || null;
  const prior = batter.seasons[1] || null;

  const rawHRRate = current?.hrPerPA || LEAGUE_AVG_HR_PER_PA;
  const currentPA = current?.pa || 0;

  // 2. Determine prior rate (last season or league avg)
  let priorRate: number | null = null;
  if (prior && prior.pa >= 50) {
    priorRate = prior.hrPerPA;
  }
  const priorForRegression = priorRate ?? LEAGUE_AVG_HR_PER_PA;

  // 3. Bayesian regression with K=170
  let regressedRate: number;
  if (currentPA > 0) {
    regressedRate = regressHRRate(rawHRRate, currentPA, priorForRegression);
  } else if (prior && prior.pa >= 50) {
    regressedRate = regressHRRate(prior.hrPerPA, prior.pa, LEAGUE_AVG_HR_PER_PA);
  } else {
    regressedRate = LEAGUE_AVG_HR_PER_PA;
  }

  // 4. Platoon adjustment
  let platoonRate: number | null = null;
  let platoonUsed = false;
  let adjustedRate = regressedRate;

  if (oppPitcherHand && batter.platoonSplits) {
    const splitKey = oppPitcherHand === "L" ? "vsLeft" : "vsRight";
    const split = batter.platoonSplits[splitKey];
    if (split && split.pa >= 30 && split.hrPerPA > 0) {
      const platoonWeight = split.pa >= 100 ? 0.55 : split.pa >= 50 ? 0.40 : 0.25;
      platoonRate = platoonWeight * split.hrPerPA + (1 - platoonWeight) * regressedRate;
      adjustedRate = platoonRate;
      platoonUsed = true;
    }
  }

  // 5. Pitcher matchup via Log5
  const pitcherInfo = getPitcherHRRate(gameLogs, oppPitcherName || "", pitcherStatcast || null);
  let matchupRate = adjustedRate;
  if (pitcherInfo.hrPerBF != null && pitcherInfo.hrPerBF > 0) {
    // Regress pitcher HR rate too (small samples are noisy per research Tier 7)
    const regressedPitcherRate = pitcherInfo.totalBF > 0
      ? (pitcherInfo.hrPerBF * pitcherInfo.totalBF + LEAGUE_AVG_HR_PER_PA * 200) / (pitcherInfo.totalBF + 200)
      : LEAGUE_AVG_HR_PER_PA;
    matchupRate = log5(adjustedRate, regressedPitcherRate, LEAGUE_AVG_HR_PER_PA);
  }

  // 6. Apply park factor + pitcher FB% + Statcast in log-odds space (per research Section 5)
  const parkFactor = HR_PARK_FACTORS[parkTeam] || 100;
  const parkMultiplier = parkFactor / 100;

  // Pitcher FB% modifier: high FB% pitcher = more HR opportunity
  let fbModifier = 1.0;
  if (pitcherInfo.estFBPct != null) {
    const leagueAvgFBPct = 0.35;
    const rawFbRatio = pitcherInfo.estFBPct / leagueAvgFBPct;
    fbModifier = 1 + 0.10 * (rawFbRatio - 1);
    fbModifier = Math.max(0.92, Math.min(fbModifier, 1.08));
  }

  // Statcast barrel rate modifier
  const statcast = statcastData?.[batter.name] || null;
  const statcastMod = computeStatcastModifier(statcast?.barrelRate ?? null, statcast?.hardHitPct ?? null);

  // Weather modifier
  const weatherMod = weather
    ? computeWeatherModifier(weather.temp_f, weather.humidity, weather.is_dome)
    : 1.0;

  // Combine modifiers in log-odds space
  let logitP = logit(matchupRate);
  logitP += Math.log(parkMultiplier);
  logitP += Math.log(fbModifier);
  if (statcastMod != null) {
    logitP += Math.log(statcastMod);
  }
  if (weatherMod !== 1.0) {
    logitP += Math.log(weatherMod);
  }
  const finalPerPARate = sigmoid(logitP);

  // 7. Closed-form Beta-Binomial P(≥1 HR)
  // Exact analytical solution — replaces 50K MC sims with identical math, zero sampling noise.
  const paDist = lineupSlot ? (PA_DISTRIBUTIONS[lineupSlot] || DEFAULT_PA_DIST) : DEFAULT_PA_DIST;

  const alpha = finalPerPARate * BETA_BINOMIAL_CONCENTRATION;
  const betaParam = (1 - finalPerPARate) * BETA_BINOMIAL_CONCENTRATION;

  let totalProbZero = 0;
  let totalExpectedHR = 0;

  for (const { pa: n, weight } of paDist) {
    // P(0 HR in n PA) = product of (betaParam + j) / (alpha + betaParam + j) for j = 0..n-1
    let probZeroGivenN = 1;
    for (let j = 0; j < n; j++) {
      probZeroGivenN *= (betaParam + j) / (alpha + betaParam + j);
    }
    totalProbZero += weight * probZeroGivenN;
    // E[HR | n PA] = n * alpha / (alpha + betaParam)
    totalExpectedHR += weight * n * (alpha / (alpha + betaParam));
  }

  const hrProbability = 1 - totalProbZero;
  const expectedHR = totalExpectedHR;
  const estPA = paDist.reduce((acc, d) => acc + d.pa * d.weight, 0);

  // 8. Confidence assessment
  let confidence: "high" | "medium" | "low" = "low";
  let confidenceNote = "";

  if (currentPA >= 170 && pitcherInfo.hrPerBF != null && pitcherInfo.totalBF >= 100) {
    confidence = "high";
    confidenceNote = "Strong sample sizes for both batter and pitcher";
  } else if (currentPA >= 100 || (prior && prior.pa >= 200)) {
    confidence = "medium";
    confidenceNote = currentPA < 170
      ? `Batter at ${currentPA} PA (stabilizes at 170)`
      : "Limited pitcher data";
  } else {
    confidence = "low";
    confidenceNote = `Small sample: ${currentPA} PA this season`;
  }

  if (statcast) {
    if (confidence === "low") confidence = "medium";
    confidenceNote += " · Statcast data active";
  }

  return {
    batterName: batter.name,
    batterTeam: batter.team,
    oppPitcher: oppPitcherName,
    oppTeam,
    game,
    hrProbability,
    perPARate: finalPerPARate,
    expectedHR,
    rawHRRate,
    regressedHRRate: regressedRate,
    matchupRate,
    parkFactor,
    platoonAdjusted: platoonUsed,
    platoonRate,
    oppPitcherHand,
    pitcherHRPerBF: pitcherInfo.hrPerBF,
    pitcherEstFBPct: pitcherInfo.estFBPct,
    barrelRate: statcast?.barrelRate ?? null,
    exitVeloAvg: statcast?.exitVeloAvg ?? null,
    sweetSpotPct: statcast?.sweetSpotPct ?? null,
    hardHitPct: statcast?.hardHitPct ?? null,
    xwOBA: statcast?.xwOBA ?? null,
    seasonHR: current?.homeRuns ?? 0,
    statcastModifier: statcastMod,
    tempF: weather?.temp_f ?? null,
    humidity: weather?.humidity ?? null,
    isDome: weather?.is_dome ?? false,
    weatherModifier: weather ? weatherMod : null,
    estPA,
    lineupSlot,
    currentSeasonPA: currentPA,
    priorYearRate: priorRate,
    confidence,
    confidenceNote,
  };
}

// ── Statcast CSV Parser ──
// Parses the Baseball Savant "Expected Stats" or "Statcast Leaderboard" CSV

export function parseStatcastCSV(csvText: string): StatcastLookup {
  const lines = csvText.trim().split("\n");
  if (lines.length < 2) return {};

  const header = parseCSVLine(lines[0]).map(h => h.trim().toLowerCase().replace(/"/g, ""));

  // Find column indices — support multiple header name variants
  const findCol = (...names: string[]): number => {
    for (const name of names) {
      const idx = header.indexOf(name);
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const nameCol = findCol("last_name, first_name", "player_name", "name", "player", "last_name");
  const firstNameCol = findCol("first_name");
  const barrelCol = findCol("barrel_batted_rate", "brls/pa%", "brl/pa%", "barrel_rate", "brl_percent");
  const evCol = findCol("exit_velocity_avg", "avg_exit_velocity", "exit_velo", "ev");
  const sweetCol = findCol("sweet_spot_percent", "sweet_spot_pct", "sweetspot");
  const hardHitCol = findCol("hard_hit_percent", "hard_hit_pct", "hardhit");
  const xwobaCol = findCol("xwoba", "xwoba_percent", "expected_woba");
  const paCol = findCol("pa", "plate_appearances");

  if (nameCol < 0 && firstNameCol < 0) {
    console.warn("Statcast CSV: could not find player name column");
    return {};
  }

  const lookup: StatcastLookup = {};

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i]);
    if (cols.length < 3) continue;

    // Build player name
    let playerName = "";
    if (nameCol >= 0) {
      const raw = cols[nameCol]?.trim().replace(/"/g, "") || "";
      // Handle "Last, First" format
      if (raw.includes(",")) {
        const parts = raw.split(",").map(s => s.trim());
        playerName = `${parts[1]} ${parts[0]}`;
      } else {
        playerName = raw;
      }
    }
    if (firstNameCol >= 0 && nameCol >= 0 && !playerName.includes(" ")) {
      const first = cols[firstNameCol]?.trim().replace(/"/g, "") || "";
      playerName = `${first} ${playerName}`;
    }

    if (!playerName) continue;

    const parseNum = (idx: number): number | null => {
      if (idx < 0 || idx >= cols.length) return null;
      const v = parseFloat(cols[idx]?.replace(/"/g, "").trim());
      return isNaN(v) ? null : v;
    };

    let barrelRate = parseNum(barrelCol);
    if (barrelRate != null && barrelRate > 1) barrelRate = barrelRate / 100;
    let sweetSpotPct = parseNum(sweetCol);
    if (sweetSpotPct != null && sweetSpotPct > 1) sweetSpotPct = sweetSpotPct / 100;
    let hardHitPct = parseNum(hardHitCol);
    if (hardHitPct != null && hardHitPct > 1) hardHitPct = hardHitPct / 100;

    const exitVeloAvg = parseNum(evCol) ?? 0;
    const xwOBA = parseNum(xwobaCol) ?? 0;
    const pa = parseNum(paCol) ?? 0;

    if (barrelRate == null && exitVeloAvg === 0) continue; // no useful data

    lookup[playerName] = {
      playerName,
      barrelRate: barrelRate ?? 0,
      exitVeloAvg,
      sweetSpotPct: sweetSpotPct ?? 0,
      hardHitPct: hardHitPct ?? 0,
      xwOBA,
      pa,
    };
  }

  const rows = Object.values(lookup);
  const validRows = rows.filter(row =>
    row.exitVeloAvg >= 80 && row.exitVeloAvg <= 110 &&
    row.barrelRate >= 0 && row.barrelRate <= 0.35 &&
    row.sweetSpotPct > 0 && row.sweetSpotPct <= 1 &&
    row.hardHitPct > 0 && row.hardHitPct <= 1
  );
  if (rows.length > 0 && validRows.length < Math.max(5, rows.length * 0.25)) {
    throw new Error("Statcast CSV columns parsed incorrectly. Use the Baseball Savant CSV with exit_velocity_avg, sweet_spot_percent, barrel_batted_rate, and hard_hit_percent columns.");
  }

  return lookup;
}

// Handle CSV lines with quoted fields containing commas
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

// ── Pitcher Statcast CSV Parser ──
// Expects columns: name (or player_name / last_name, first_name), fb_pct (or fb%, fly_ball_pct),
// hr (or home_runs), bf (or batters_faced / tbf). HR/BF is computed from hr / bf.
export function parsePitcherStatcastCSV(csvText: string): PitcherStatcastLookup {
  const lines = csvText.trim().split("\n");
  if (lines.length < 2) return {};

  // Strip BOM + quotes + % from header cells, normalize whitespace
  const header = parseCSVLine(lines[0]).map(h =>
    h.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/["%]/g, "")
  );
  const findCol = (...names: string[]): number => {
    for (const n of names) {
      const idx = header.indexOf(n);
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const nameCol = findCol("last_name, first_name", "player_name", "name", "player", "pitcher");
  const firstNameCol = findCol("first_name");
  const lastNameOnlyCol = nameCol < 0 ? findCol("last_name") : -1;
  const fbCol = findCol("flyballs_percent", "fly_ball_pct", "flyball_pct", "fb_pct", "fbpct", "fb_percent", "fb");
  const hrCol = findCol("home_run", "hr", "home_runs", "homeruns");
  // Baseball Savant pitcher CSVs use "pa" (= batters faced for pitchers); accept bf/tbf too
  const bfCol = findCol("bf", "tbf", "batters_faced", "pa", "plate_appearances");
  // Optional columns used for the Parlay Builder Opp xBA / K% / regression grade
  const xbaCol = findCol("xba", "est_ba", "estimated_ba", "expected_ba");
  const wobaCol = findCol("woba", "wobacon");
  const xwobaCol2 = findCol("xwoba", "est_woba", "estimated_woba", "expected_woba", "xwoba_percent");
  const kCol = findCol("k_percent", "k_pct", "kpct", "strikeout_percent", "so_percent", "k_rate");

  if ((nameCol < 0 && lastNameOnlyCol < 0) || hrCol < 0 || bfCol < 0 || fbCol < 0) {
    const missing: string[] = [];
    if (nameCol < 0 && lastNameOnlyCol < 0) missing.push("name (last_name, first_name)");
    if (hrCol < 0) missing.push("home_run / hr");
    if (fbCol < 0) missing.push("flyballs_percent / fb_pct");
    if (bfCol < 0) missing.push("bf / tbf / pa");
    throw new Error(
      `Pitcher Statcast CSV missing required column(s): ${missing.join(", ")}. This looks like the wrong Savant export — use the Statcast Pitching leaderboard that includes HR and fly-ball %. Found headers: ${header.join(", ")}`
    );
  }

  const lookup: PitcherStatcastLookup = {};
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i]);
    if (cols.length < 3) continue;

    let pitcherName = "";
    if (nameCol >= 0) {
      const raw = cols[nameCol]?.trim().replace(/"/g, "") || "";
      if (raw.includes(",")) {
        const [last, first] = raw.split(",").map(s => s.trim());
        pitcherName = `${first} ${last}`;
      } else {
        pitcherName = raw;
      }
    } else if (lastNameOnlyCol >= 0) {
      const last = cols[lastNameOnlyCol]?.trim().replace(/"/g, "") || "";
      const first = firstNameCol >= 0 ? (cols[firstNameCol]?.trim().replace(/"/g, "") || "") : "";
      pitcherName = `${first} ${last}`.trim();
    }
    if (!pitcherName) continue;

    const num = (idx: number): number => {
      const v = parseFloat(cols[idx]?.replace(/[%"]/g, "").trim() || "");
      return isNaN(v) ? 0 : v;
    };

    let fbPct = num(fbCol);
    if (fbPct > 1) fbPct = fbPct / 100; // handle 0-100 format
    const hr = num(hrCol);
    const bf = num(bfCol);
    if (bf <= 0) continue;

    // Optional rate stats (only stored if the column exists)
    const optNum = (idx: number): number | null => {
      if (idx < 0) return null;
      const v = parseFloat(cols[idx]?.replace(/[%"]/g, "").trim() || "");
      return isNaN(v) ? null : v;
    };
    let xba = optNum(xbaCol);
    if (xba != null && xba > 1) xba = xba / 100; // handle .250 vs 25.0 formats
    let woba = optNum(wobaCol);
    if (woba != null && woba > 1) woba = woba / 100;
    let xwoba = optNum(xwobaCol2);
    if (xwoba != null && xwoba > 1) xwoba = xwoba / 100;
    let kPct = optNum(kCol);
    if (kPct != null && kPct > 1) kPct = kPct / 100; // K% stored as whole number → decimal

    lookup[pitcherName] = {
      pitcherName,
      fbPct,
      hr,
      bf,
      hrPerBF: hr / bf,
      xba,
      woba,
      xwoba,
      kPct,
    };
  }
  return lookup;
}
