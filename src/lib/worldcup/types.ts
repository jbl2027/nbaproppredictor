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

// Decimal odds for one match (any field may be null if not offered).
export interface MatchOdds {
  bookmaker: string | null;
  home: number | null;
  draw: number | null;
  away: number | null;
  over: number | null;
  under: number | null;
  totalPoint: number | null;
  bttsYes: number | null;
  bttsNo: number | null;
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

// A single market outcome surfaced in a row.
export interface MarketCell {
  label: string;
  p: number;             // model probability
  odds: number | null;   // decimal market odds for this outcome
  implied: number | null;// market implied probability (1/odds)
  edge: number | null;   // model% - implied% (percentage points)
}

export interface MatchAnalysis {
  fixture: WorldCupFixture;
  eventId: string | null;
  host: boolean;
  r: MatchPrediction;
  o1x2: MarketCell[]; // [home, draw, away]
  ou: MarketCell[];   // [over, under]
  btts: MarketCell[]; // [yes, no]
  best: { name: string; p: number; edge: number } | null; // null => no qualifying edge
}
