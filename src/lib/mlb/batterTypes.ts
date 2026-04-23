export interface BatterSeasonStats {
  season: number;
  team: string;
  pa: number;
  ab: number;
  hits: number;
  doubles: number;
  triples: number;
  homeRuns: number;
  strikeOuts: number;
  walks: number;
  hbp: number;
  // Per-PA rates
  hPerPA: number;
  kPerPA: number;
  singlePerPA: number;
  doublePerPA: number;
  triplePerPA: number;
  hrPerPA: number;
  tbPerPA: number;
}

export interface BatterPlatoonSplit {
  pa: number;
  hPerPA: number;
  kPerPA: number;
  singlePerPA: number;
  doublePerPA: number;
  triplePerPA: number;
  hrPerPA: number;
  tbPerPA: number;
}

export interface BatterPlatoonSplits {
  vsLeft: BatterPlatoonSplit | null;
  vsRight: BatterPlatoonSplit | null;
}

export interface BatterProfile {
  name: string;
  team: string;
  batSide: "L" | "R" | "S";
  seasons: BatterSeasonStats[]; // most recent first
  platoonSplits: BatterPlatoonSplits | null;
}

export type MLBBatterData = Record<string, BatterProfile>;

export type BatterStatType = "batter_hits" | "batter_total_bases" | "batter_strikeouts";

export const BATTER_STAT_LABELS: Record<BatterStatType, string> = {
  batter_hits: "Hits",
  batter_total_bases: "Total Bases",
  batter_strikeouts: "Strikeouts",
};

export interface BatterSimulationResult {
  batterName: string;
  batterTeam: string;
  oppPitcher: string | null;
  oppTeam: string;
  stat: BatterStatType;

  // Core projection
  projected: number;
  median: number;
  line: number;
  edge: number;
  overProb: number;
  underProb: number;
  confidence: "high" | "medium" | "low";
  direction: "OVER" | "UNDER";

  // Distribution histogram
  distribution: { value: number; count: number; isOver: boolean }[];

  // Breakdown info
  estPA: number;
  lineupSlot: number | null;
  batterRate: number;
  pitcherRateAllowed: number | null;
  matchupRate: number;
  parkFactor: number;
  platoonAdjusted: boolean;
  platoonRate: number | null;

  // Bayesian info
  currentSeasonPA: number;
  regressedFrom: number;
  regressedTo: number;
  regressionConstant: number;
  priorYearRate: number | null;
  blendWeight: number;

  // Opposing pitcher context
  oppPitcherHand: "L" | "R" | null;
  oppPitcherRate: number | null;
}
