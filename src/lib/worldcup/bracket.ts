// ============================================================
// World Cup 2026 — 32-team knockout bracket simulator.
// 32 teams enter the Round of 16. Uses the same Dixon-Coles
// team ratings loaded on the World Cup page. Knockout matches
// have no draws: level scores are broken by a coin-flip
// (extra-time / penalties).
// ============================================================

import { predict } from "./engine";
import type { TeamRating, ModelConstants } from "./types";

// The 16 Round-of-16 slots, in bracket order. Top half = slots 0-7,
// bottom half = slots 8-15. Matchups pair adjacent entries.
export const R16_SLOT_LABELS = [
  "A1", "B2", "C1", "D2", "E1", "F2", "G1", "H2", // top half
  "B1", "A2", "D1", "C2", "F1", "E2", "H1", "G2", // bottom half
] as const;

// Default seeding using inferred World Cup 2026 group standings.
export const DEFAULT_BRACKET_TEAMS: string[] = [
  "Mexico",                  // A1
  "Bosnia and Herzegovina",  // B2
  "United States",           // C1
  "Morocco",                 // D2
  "Netherlands",             // E1
  "Ivory Coast",             // F2
  "Belgium",                 // G1
  "Uruguay",                 // H2
  "Switzerland",             // B1
  "South Korea",             // A2
  "Brazil",                  // D1
  "Paraguay",                // C2
  "Germany",                 // F1
  "Sweden",                  // E2
  "Spain",                   // H1
  "Iran",                    // G2
];

export interface BracketProbabilities {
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
  qf: number;
  sf: number;
  final: number;
  champ: number;
}

// Run a chunk of Monte-Carlo simulations, mutating `counts` in place.
// `teams` is the 16-entry Round-of-16 slot order.
export function runBracketSimChunk(
  teams: string[],
  ratings: Record<string, TeamRating>,
  counts: Record<string, SimCounts>,
  start: number,
  end: number,
): void {
  for (let s = start; s < end; s++) {
    // Round of 16 -> 8 QF teams
    const qf: string[] = [];
    for (let i = 0; i < 16; i += 2) {
      const w = simMatch(teams[i], teams[i + 1], ratings);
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

  const r16: BracketMatchup[] = [];
  for (let i = 0; i < 16; i += 2) r16.push(decide(teams[i], teams[i + 1]));

  const qf: BracketMatchup[] = [];
  for (let i = 0; i < 8; i += 2) qf.push(decide(r16[i].winner, r16[i + 1].winner));

  const sf: BracketMatchup[] = [];
  for (let i = 0; i < 4; i += 2) sf.push(decide(qf[i].winner, qf[i + 1].winner));

  const final = decide(sf[0].winner, sf[1].winner);

  return {
    champion: final.winner,
    finalTwo: [sf[0].winner, sf[1].winner],
    semifinalists: qf.map((m) => m.winner),
    r16,
    qf,
    sf,
    final,
  };
}
