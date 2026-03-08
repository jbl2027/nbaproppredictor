export interface TeamMetrics {
  adjOE: number;
  adjDE: number;
  adjT: number;
  eFG: number;
  eFGD: number;
  tov: number;
  tovD: number;
  oreb: number;
  orebD: number;
  ftr: number;
  ftrD: number;
  height: number;
  exp: number;
  barthag: number;
  qualBarthag?: number;
  wab?: number;
  sos?: number;
  talent?: number;
  threePct?: number;
  threePctD?: number;
  twoPct?: number;
  twoPctD?: number;
}

export interface TeamData {
  name: string;
  teamResults: Record<string, any> | null;
  fourFactors: Record<string, any> | null;
  games: Record<string, any>[];
}

export interface SingleGameResult {
  winner: string;
  s1: number;
  s2: number;
  t1Name: string;
  t2Name: string;
}

export interface SimulationResult {
  team1WinPct: number;
  team2WinPct: number;
  predictedSpread: number;
  predictedTotal: number;
  avgT1Score: number;
  avgT2Score: number;
  team1ML: number;
  team2ML: number;
  marginRange: { low: number; high: number };
  totalRange: { low: number; high: number };
  marginBuckets: Record<number, number>;
  t1ExpOE: number;
  t2ExpOE: number;
  expTempo: number;
  t1OEVar: number;
  t2OEVar: number;
  t1OETrend: number;
  t2OETrend: number;
  numSims: number;
  t1Metrics: TeamMetrics;
  t2Metrics: TeamMetrics;
  team1Name?: string;
  team2Name?: string;
}

export interface TourneyBracket {
  regions: Record<string, string[]>;
}

export interface TourneyProbabilities {
  r32Pct: number;
  s16Pct: number;
  e8Pct: number;
  f4Pct: number;
  titlePct: number;
  champPct: number;
}

export interface ConferenceProbabilities {
  r2Pct: number;
  r3Pct?: number;
  qfPct: number;
  sfPct: number;
  finalPct: number;
  champPct: number;
}

export interface OptimalBracketResult {
  regions: Record<string, {
    r64: { t1: string; t2: string; winner: string; pct?: number }[];
    r32: { t1: string; t2: string; winner: string; pct?: number }[];
    s16: { t1: string; t2: string; winner: string; pct?: number }[];
    e8: string;
  }>;
  finalFour: string[];
  championship: string[];
  champion: string;
}

export interface OptimalMatchup {
  winner: string;
  pct: number;
}

export interface ConferenceOptimalResult {
  champion: string;
  [key: string]: any;
}
