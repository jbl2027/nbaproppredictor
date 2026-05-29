// World Cup 2026 shared types.

export interface WorldCupFixture {
  date: string;          // "yyyy-MM-dd"
  home: string;
  away: string;
  venue_country: string;
  host_team: string;     // "" when no host advantage applies
}

export interface TeamRating {
  attack: number;
  defense: number;
}

// Model constants resolved from the uploaded ratings table.
export interface ModelConstants {
  homeAdv: number;       // _HOME_ADVANTAGE_ attack value
  rho: number;           // _DRAW_CORRECTION_ attack value
}

// Output of the Dixon-Coles predict() for one match.
export interface MatchPrediction {
  homeWin: number;
  draw: number;
  awayWin: number;
  over: number;
  under: number;
  bttsY: number;
  bttsN: number;
  xgH: number;
  xgA: number;
  grid: number[][];
  goalDist: number[];
}

export interface MatchAnalysis {
  fixture: WorldCupFixture;
  r: MatchPrediction;
  o1x2: { k: string; label: string; p: number };
  ou: { label: string; p: number };
  btts: { label: string; p: number };
  best: { name: string; p: number; e: number };
  ratingsAvailable: boolean;
}
