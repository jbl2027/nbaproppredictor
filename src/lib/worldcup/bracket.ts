// ============================================================
// World Cup 2026 — 32-team knockout bracket simulator.
// 48 teams play 12 groups of 4. The top 2 from each group (24)
// plus the 8 best third-place finishers advance, giving 32 teams
// in the knockout bracket. Rounds: Round of 32 -> Round of 16 ->
// Quarterfinals -> Semifinals -> Final. Uses the same Dixon-Coles
// team ratings loaded on the World Cup page. Knockout matches have
// no draws: level scores are broken by a coin-flip (extra-time /
// penalties).
// ============================================================

import { predict } from "./engine";
import type { TeamRating, ModelConstants } from "./types";

// The 32 Round-of-32 slots, in bracket order. Top half = slots 0-15,
// bottom half = slots 16-31. Matchups pair adjacent entries.
// 24 slots are group winners / runners-up; 8 are best third-place
// finishers (TBD until the group stage concludes — FIFA has 495
// preset scenarios, so the user fills these manually).
export const R32_SLOT_LABELS = [
  // ---- Top half (feeds the left side of the bracket) ----
  "Group A Winner", "3rd Place (TBD)",        // M1
  "Group C Winner", "Group D Runner-up",      // M2
  "Group E Winner", "3rd Place (TBD)",        // M3
  "Group G Winner", "Group H Runner-up",      // M4
  "Group I Winner", "3rd Place (TBD)",        // M5
  "Group K Winner", "Group L Runner-up",      // M6
  "Group A Runner-up", "Group C Runner-up",   // M7
  "Group I Runner-up", "Group K Runner-up",   // M8
  // ---- Bottom half (feeds the right side of the bracket) ----
  "Group B Winner", "3rd Place (TBD)",        // M9
  "Group D Winner", "Group E Runner-up",      // M10
  "Group F Winner", "3rd Place (TBD)",        // M11
  "Group H Winner", "Group J Runner-up",      // M12
  "Group J Winner", "3rd Place (TBD)",        // M13
  "Group L Winner", "Group B Runner-up",      // M14
  "Group F Runner-up", "3rd Place (TBD)",     // M15
  "Group G Runner-up", "3rd Place (TBD)",     // M16
] as const;

// Default seeding: the Round-of-32 matchups, in bracket order.
// Top half = slots 0-15 (left side), bottom half = slots 16-31 (right side).
export const DEFAULT_BRACKET_TEAMS: string[] = [
  // ---- Top half (left side of the bracket) ----
  "Germany", "Paraguay",                 // M1
  "France", "Sweden",                    // M2
  "South Africa", "Canada",              // M3
  "Netherlands", "Morocco",              // M4
  "Portugal", "Croatia",                 // M5
  "Spain", "Austria",                    // M6
  "United States", "Bosnia and Herzegovina", // M7
  "Belgium", "Senegal",                  // M8
  // ---- Bottom half (right side of the bracket) ----
  "Brazil", "Japan",                     // M9
  "Ivory Coast", "Norway",               // M10
  "Mexico", "Ecuador",                   // M11
  "England", "DR Congo",                 // M12
  "Argentina", "Cape Verde",             // M13
  "Australia", "Egypt",                  // M14
  "Switzerland", "Algeria",              // M15
  "Colombia", "Ghana",                   // M16
];

export interface BracketProbabilities {
  r16Pct: number;
  qfPct: number;
  sfPct: number;
  finalPct: number;
  champPct: number;
}

export interface BracketMatchup {
  t1: string;
  t2: string;
  winner: string;
  pct: number; // winner's win probability for this match
}

export interface OptimalBracket {
  champion: string;
  finalTwo: [string, string];
  semifinalists: string[];
  r32: BracketMatchup[]; // 16
  r16: BracketMatchup[]; // 8
  qf: BracketMatchup[];  // 4
  sf: BracketMatchup[];  // 2
  final: BracketMatchup; // 1
}

// Sample a Poisson(lambda) draw via Knuth's algorithm.
function samplePoisson(lambda: number): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.random();
  } while (p > L);
  return k - 1;
}

// Expected goals for a knockout match (neutral site — no host advantage).
function expectedGoals(a: TeamRating, b: TeamRating): [number, number] {
  const la = Math.exp(a.attack - b.defense);
  const lb = Math.exp(b.attack - a.defense);
  return [la, lb];
}

// Simulate one knockout match, returning the winner's name.
function simMatch(
  t1: string,
  t2: string,
  ratings: Record<string, TeamRating>,
): string {
  const r1 = ratings[t1];
  const r2 = ratings[t2];
  if (!r1) return t2;
  if (!r2) return t1;
  const [l1, l2] = expectedGoals(r1, r2);
  const g1 = samplePoisson(l1);
  const g2 = samplePoisson(l2);
  if (g1 > g2) return t1;
  if (g2 > g1) return t2;
  return Math.random() < 0.5 ? t1 : t2; // ET / penalties coin-flip
}

// Analytic probability that t1 beats t2 in a knockout match.
function winProb(
  t1: string,
  t2: string,
  ratings: Record<string, TeamRating>,
  consts: ModelConstants,
): number {
  const r1 = ratings[t1];
  const r2 = ratings[t2];
  if (!r1) return 0;
  if (!r2) return 1;
  const r = predict(r1, r2, false, consts.homeAdv, consts.rho);
  // Knockout: draws resolve 50/50.
  return r.homeWin + r.draw / 2;
}

export interface SimCounts {
  r16: number;
  qf: number;
  sf: number;
  final: number;
  champ: number;
}

// Run a chunk of Monte-Carlo simulations, mutating `counts` in place.
// `teams` is the 32-entry Round-of-32 slot order.
export function runBracketSimChunk(
  teams: string[],
  ratings: Record<string, TeamRating>,
  counts: Record<string, SimCounts>,
  start: number,
  end: number,
): void {
  for (let s = start; s < end; s++) {
    // Round of 32 -> 16 R16 teams
    const r16: string[] = [];
    for (let i = 0; i < 32; i += 2) {
      const w = simMatch(teams[i], teams[i + 1], ratings);
      r16.push(w);
      if (counts[w]) counts[w].r16++;
    }
    // Round of 16 -> 8 QF teams
    const qf: string[] = [];
    for (let i = 0; i < 16; i += 2) {
      const w = simMatch(r16[i], r16[i + 1], ratings);
      qf.push(w);
      if (counts[w]) counts[w].qf++;
    }
    // Quarterfinals -> 4 SF teams
    const sf: string[] = [];
    for (let i = 0; i < 8; i += 2) {
      const w = simMatch(qf[i], qf[i + 1], ratings);
      sf.push(w);
      if (counts[w]) counts[w].sf++;
    }
    // Semifinals -> 2 finalists
    const fin: string[] = [];
    for (let i = 0; i < 4; i += 2) {
      const w = simMatch(sf[i], sf[i + 1], ratings);
      fin.push(w);
      if (counts[w]) counts[w].final++;
    }
    // Final -> champion
    const champ = simMatch(fin[0], fin[1], ratings);
    if (counts[champ]) counts[champ].champ++;
  }
}

// Deterministic "optimal" bracket: advance the favorite at every match.
export function generateOptimalBracket(
  teams: string[],
  ratings: Record<string, TeamRating>,
  consts: ModelConstants,
): OptimalBracket {
  const decide = (t1: string, t2: string): BracketMatchup => {
    const p = winProb(t1, t2, ratings, consts);
    const winner = p >= 0.5 ? t1 : t2;
    return { t1, t2, winner, pct: p >= 0.5 ? p : 1 - p };
  };

  const r32: BracketMatchup[] = [];
  for (let i = 0; i < 32; i += 2) r32.push(decide(teams[i], teams[i + 1]));

  const r16: BracketMatchup[] = [];
  for (let i = 0; i < 16; i += 2) r16.push(decide(r32[i].winner, r32[i + 1].winner));

  const qf: BracketMatchup[] = [];
  for (let i = 0; i < 8; i += 2) qf.push(decide(r16[i].winner, r16[i + 1].winner));

  const sf: BracketMatchup[] = [];
  for (let i = 0; i < 4; i += 2) sf.push(decide(qf[i].winner, qf[i + 1].winner));

  const final = decide(sf[0].winner, sf[1].winner);

  return {
    champion: final.winner,
    finalTwo: [sf[0].winner, sf[1].winner],
    semifinalists: qf.map((m) => m.winner),
    r32,
    r16,
    qf,
    sf,
    final,
  };
}
