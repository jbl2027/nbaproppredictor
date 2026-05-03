// 2025 MLB league averages (per PA / per BF)
export const LEAGUE_AVG_K_RATE = 0.224;   // K / PA
export const LEAGUE_AVG_H_RATE = 0.220;   // H / PA
export const LEAGUE_AVG_STRIKE_PCT = 0.643;
export const K_REGRESSION_BF = 150;
export const H_REGRESSION_BF = 350;
export const PARK_FACTOR_NEUTRAL = 100;
export const RECENT_FORM_WEIGHT = 0.20;

export const SEASON_WEIGHTS = {
  early: { current: 0.20, last: 0.50, two_ago: 0.30 },
  mid:   { current: 0.50, last: 0.30, two_ago: 0.20 },
  late:  { current: 0.65, last: 0.25, two_ago: 0.10 },
} as const;

export const DEFAULT_PARK_FACTORS: Record<string, number> = {
  ARI:103,ATL:99,BAL:102,BOS:99,CHC:98,CHW:101,CIN:100,CLE:100,
  COL:106,DET:100,HOU:101,KCR:98,LAA:100,LAD:97,MIA:102,MIL:100,
  MIN:101,NYM:100,NYY:102,OAK:98,PHI:100,PIT:98,SDP:102,SFG:99,
  SEA:102,STL:99,TBR:100,TEX:100,TOR:101,WSN:100,
};

export const DEFAULT_HIT_PARK_FACTORS: Record<string, number> = {
  ARI:103,ATL:100,BAL:102,BOS:105,CHC:102,CHW:99,CIN:104,CLE:99,
  COL:112,DET:99,HOU:100,KCR:101,LAA:100,LAD:96,MIA:97,MIL:101,
  MIN:100,NYM:98,NYY:104,OAK:96,PHI:101,PIT:97,SDP:97,SFG:95,
  SEA:97,STL:100,TBR:99,TEX:102,TOR:101,WSN:100,
};

// K park factors are essentially neutral across MLB.
// Sourced from FanGraphs multi-year K park factors (all within ±2 of 100).
export const DEFAULT_K_PARK_FACTORS: Record<string, number> = {
  ARI:100,ATL:100,BAL:100,BOS:99, CHC:100,CHW:100,CIN:100,CLE:100,
  COL:99, DET:100,HOU:100,KCR:100,LAA:100,LAD:101,MIA:101,MIL:100,
  MIN:100,NYM:100,NYY:99, OAK:101,PHI:100,PIT:101,SDP:101,SFG:101,
  SEA:101,STL:100,TBR:100,TEX:99, TOR:100,WSN:100,
};

export const TEAM_NAMES: Record<string, string> = {
  ARI:"D-backs",ATL:"Braves",BAL:"Orioles",BOS:"Red Sox",CHC:"Cubs",
  CHW:"White Sox",CIN:"Reds",CLE:"Guardians",COL:"Rockies",DET:"Tigers",
  HOU:"Astros",KCR:"Royals",LAA:"Angels",LAD:"Dodgers",MIA:"Marlins",
  MIL:"Brewers",MIN:"Twins",NYM:"Mets",NYY:"Yankees",OAK:"Athletics",
  PHI:"Phillies",PIT:"Pirates",SDP:"Padres",SFG:"Giants",SEA:"Mariners",
  STL:"Cardinals",TBR:"Rays",TEX:"Rangers",TOR:"Blue Jays",WSN:"Nationals",
};

export const TEAMS = Object.keys(TEAM_NAMES).sort();

export const TEAM_ALIASES: Record<string, string> = {
  "Arizona Diamondbacks":"ARI","Atlanta Braves":"ATL","Baltimore Orioles":"BAL",
  "Boston Red Sox":"BOS","Chicago Cubs":"CHC","Chicago White Sox":"CHW",
  "Cincinnati Reds":"CIN","Cleveland Guardians":"CLE","Colorado Rockies":"COL",
  "Detroit Tigers":"DET","Houston Astros":"HOU","Kansas City Royals":"KCR",
  "Los Angeles Angels":"LAA","Los Angeles Dodgers":"LAD","Miami Marlins":"MIA",
  "Milwaukee Brewers":"MIL","Minnesota Twins":"MIN","New York Mets":"NYM",
  "New York Yankees":"NYY","Oakland Athletics":"OAK","Philadelphia Phillies":"PHI",
  "Pittsburgh Pirates":"PIT","San Diego Padres":"SDP","San Francisco Giants":"SFG",
  "Seattle Mariners":"SEA","St. Louis Cardinals":"STL","Tampa Bay Rays":"TBR",
  "Texas Rangers":"TEX","Toronto Blue Jays":"TOR","Washington Nationals":"WSN",
};

export function normalizeTeam(t: string): string {
  if (!t) return "";
  const upper = t.toUpperCase().trim();
  if (TEAM_NAMES[upper]) return upper;
  if (TEAM_ALIASES[t]) return TEAM_ALIASES[t];
  for (const [full, abbr] of Object.entries(TEAM_ALIASES)) {
    if (t.toLowerCase().includes(abbr.toLowerCase()) || full.toLowerCase().includes(t.toLowerCase())) return abbr;
  }
  return t;
}
