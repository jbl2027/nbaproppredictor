export interface PitcherSeason {
  season: number;
  kPerBF: number;
  tbf: number;
  gs: number;
  ip: number;
  team: string;
}

export interface GameLog {
  name: string;
  date: string;
  opponent: string;
  team: string;
  ip: number;
  ipDisplay: string;
  so: number;
  hits: number;
  bb: number;
  er: number;
  hr: number;
  pitches: number;
  strikes: number;
  bf: number;
  isStart: boolean;
  season: number;
}

export interface RecentFormRates {
  kPerBF: number | null;
  hPerBF: number | null;
  avgK: number;
  avgH: number;
  games: number;
}

export interface MatchupHistory {
  games: number;
  totalK: number;
  totalH: number;
  totalBF: number;
  avgK: number;
  avgH: number;
}

export interface BlendedKResult {
  blendedK: number;
  rawK: number;
  totalBF: number;
  currentGS: number;
}

export interface KPredictionResult {
  adjustedK: number;
  expectedK: number;
  strikeAdj: number;
  recentFormInfo: { recentExpectedK: number; recentKPerBF: number; games: number } | null;
  matchupBlend: { historyK: number; weight: number; games: number; beforeBlend: number } | null;
  dist: { k: number; prob: number }[];
  overProbs: Record<number, number>;
}

export interface HPredictionResult {
  adjustedH: number;
  expectedH: number;
  recentFormInfo: { recentExpectedH: number; recentHPerBF: number; games: number } | null;
  matchupBlend: { historyH: number; weight: number; games: number } | null;
  dist: { k: number; prob: number }[];
  overProbs: Record<number, number>;
}

export interface MLBPrediction {
  pitcher: string;
  pitcherTeam: string;
  oppTeam: string;
  venue: string;
  estBF: number;
  strikePct: number | null;
  pitcherK: number;
  teamK: number;
  adjustedK: number;
  expectedK: number;
  kDist: { k: number; prob: number }[];
  kOverProbs: Record<number, number>;
  strikeAdj: number;
  kRecentForm: KPredictionResult["recentFormInfo"];
  kMatchupBlend: KPredictionResult["matchupBlend"];
  pitcherH: number;
  teamH: number;
  adjustedH: number;
  expectedH: number;
  hDist: { k: number; prob: number }[];
  hOverProbs: Record<number, number>;
  hRecentForm: HPredictionResult["recentFormInfo"];
  hMatchupBlend: HPredictionResult["matchupBlend"];
  teamKSource: "lineup" | "team" | "league";
  platoonUsed: boolean;
  vsLeftK?: number | null;
  vsRightK?: number | null;
  vsLeftH?: number | null;
  vsRightH?: number | null;
  leftyCount?: number;
  rightyCount?: number;
}

export type MLBStatType = "strikeouts" | "hits_allowed" | "batter_hits" | "batter_total_bases" | "batter_strikeouts";

export const MLB_STAT_LABELS: Record<MLBStatType, string> = {
  strikeouts: "Pitcher K's",
  hits_allowed: "Hits Allowed",
  batter_hits: "Hits",
  batter_total_bases: "Total Bases",
  batter_strikeouts: "Batter K's",
};

export interface MLBPitcherData {
  [pitcherName: string]: PitcherSeason[];
}

export interface MLBTeamKRates {
  [team: string]: number;
}

export interface MLBDailyProp {
  id: string;
  event_id: string;
  home_team: string;
  away_team: string;
  commence_time: string;
  pitcher_name: string | null;
  stat_type: string | null;
  line: number | null;
  over_odds: number | null;
  under_odds: number | null;
  bookmaker: string | null;
  prop_type: string;
  market_consensus_prob: number | null;
  best_over_odds: number | null;
  best_over_book: string | null;
  book_count: number;
  avg_over_odds: number | null;
  book_odds: { book: string; odds: number }[] | null;
  fetched_at: string;
}
