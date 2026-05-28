export interface GameLog {
  d: string;    // date
  opp: string;  // opponent
  min: number;  // minutes
  pts: number;
  reb: number;
  ast: number;
  "3pm": number;
  pra: number;
  pa: number;
  pr: number;
  ra: number;
}

export interface PlayerAvg {
  pts: number;
  reb: number;
  ast: number;
  "3pm": number;
  pra: number;
  pa: number;
  pr: number;
  ra: number;
  min: number;
  n: number;
}

export interface PlayerVariance {
  pts: number;
  reb: number;
  ast: number;
  "3pm": number;
  pra: number;
  pa: number;
  pr: number;
  ra: number;
}

export interface VsOppData {
  [opponent: string]: PlayerAvg;
}

export interface PlayerData {
  avg: PlayerAvg;
  variance: PlayerVariance;
  recent: GameLog[];
  vs_opp: VsOppData;
}

export interface LeagueAvg {
  pts: number;
  reb: number;
  ast: number;
  "3pm": number;
  pra: number;
  pa: number;
  pr: number;
  ra: number;
}

export interface OppDefense {
  [team: string]: LeagueAvg;
}

export interface NBAData {
  players: { [name: string]: PlayerData };
  teams: string[];
  league_avg: LeagueAvg;
  opp_defense: OppDefense;
  rosters: Record<string, string[]>;
  player_teams: Record<string, string>;
  recent_window_days?: number;
  data_start_date?: string;
  data_end_date?: string;
}

export interface InjuryReport {
  id: string;
  player_name: string;
  team: string;
  status: string;
  game_date: string;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export type StatType = "pts" | "reb" | "ast" | "3pm" | "pra" | "pa" | "pr" | "ra";

export const STAT_LABELS: Record<StatType, string> = {
  pts: "Points",
  reb: "Rebounds",
  ast: "Assists",
  "3pm": "3-Pointers Made",
  pra: "Pts + Reb + Ast",
  pa: "Pts + Ast",
  pr: "Pts + Reb",
  ra: "Reb + Ast",
};

export interface SimulationResult {
  rotationTier: "core" | "strong" | "bench";
  blowoutMultiplier: number;
  projected: number;
  median: number;
  std: number;
  p10: number;
  p90: number;
  overProb: number;
  underProb: number;
  confidence: "high" | "medium" | "low";
  direction: "OVER" | "UNDER";
  edge: number;
  histogram: { lo: number; hi: number; count: number; isOver: boolean }[];
  estMins: number;
  baseMins: number;
  recentMins: number;
  seasonAvg: number;
  recentAvg: number;
  oppModifier: number;
  oppNote: string;
  paceMultiplier: number;
  recentGames: GameLog[];
  gameCount: number;
  returnRisk: boolean;
  daysSinceLastGame: number;
  returnMinsMult: number;
  injuryBoost: number;
  injuryNote: string;
}
