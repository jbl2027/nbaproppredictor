// ============================================================
// World Cup 2026 — Dixon-Coles engine.
// The math (poisson, tau, predict) is ported VERBATIM from the
// approved prototype (worldcup_prototype v3). Do not substitute
// alternative math. HOME_ADV and RHO are supplied at call time
// from the uploaded ratings table (_HOME_ADVANTAGE_ /
// _DRAW_CORRECTION_) instead of being hardcoded.
// ============================================================

import type {
  TeamRating,
  ModelConstants,
  MatchPrediction,
  MatchAnalysis,
  MatchOdds,
  MarketCell,
  WorldCupFixture,
} from "./types";

export function poisson(k: number, l: number): number {
  let p = Math.exp(-l);
  for (let i = 1; i <= k; i++) p *= l / i;
  return p;
}

export function tau(x: number, y: number, lh: number, la: number, r: number): number {
  if (x === 0 && y === 0) return 1 - lh * la * r;
  if (x === 1 && y === 0) return 1 + la * r;
  if (x === 0 && y === 1) return 1 + lh * r;
  if (x === 1 && y === 1) return 1 - r;
  return 1;
}

// returns markets AND the full 11x11 scoreline grid + goal distribution
export function predict(
  home: TeamRating,
  away: TeamRating,
  host: boolean,
  homeAdv: number,
  rho: number,
): MatchPrediction {
  const MAX = 11;
  const lh = Math.exp(home.attack - away.defense + (host ? homeAdv : 0));
  const la = Math.exp(away.attack - home.defense);
  const grid: number[][] = [];
  let p1 = 0, px = 0, p2 = 0, ov = 0, un = 0, by = 0, bn = 0, s = 0;
  const goalDist = Array(MAX * 2 - 1).fill(0);
  for (let x = 0; x < MAX; x++) {
    grid[x] = [];
    for (let y = 0; y < MAX; y++) {
      const p = poisson(x, lh) * poisson(y, la) * tau(x, y, lh, la, rho);
      grid[x][y] = p;
      s += p;
      if (x > y) p1 += p; else if (x === y) px += p; else p2 += p;
      if (x + y >= 3) ov += p; else un += p;
      if (x > 0 && y > 0) by += p; else bn += p;
      goalDist[x + y] += p;
    }
  }
  for (let x = 0; x < MAX; x++) for (let y = 0; y < MAX; y++) grid[x][y] /= s;
  return {
    homeWin: p1 / s, draw: px / s, awayWin: p2 / s,
    over: ov / s, under: un / s, bttsY: by / s, bttsN: bn / s,
    xgH: lh, xgA: la, grid, goalDist: goalDist.map((g) => g / s),
  };
}

// Per-match analysis: most likely outcomes + placeholder market/best bet.
// Market % is a placeholder (model minus a small offset) until the live odds
// API is connected in STEP 3.
export function analyse(
  fx: WorldCupFixture,
  ratings: Record<string, TeamRating>,
  consts: ModelConstants,
): MatchAnalysis | null {
  const home = ratings[fx.home];
  const away = ratings[fx.away];
  if (!home || !away) return null;

  const host = !!(fx.host_team && fx.host_team.trim() !== "");
  const r = predict(home, away, host, consts.homeAdv, consts.rho);

  const o1x2 = [
    { k: "home", label: fx.home, p: r.homeWin },
    { k: "draw", label: "Draw", p: r.draw },
    { k: "away", label: fx.away, p: r.awayWin },
  ].sort((a, b) => b.p - a.p)[0];

  const ou = r.over >= r.under
    ? { label: "Over 2.5", p: r.over } : { label: "Under 2.5", p: r.under };
  const btts = r.bttsY >= r.bttsN
    ? { label: "BTTS Yes", p: r.bttsY } : { label: "BTTS No", p: r.bttsN };

  // PLACEHOLDER market %: model minus a small offset, just so edge has a value
  const mkt = (p: number) => p - 0.03;
  const edge = (p: number) => (p - mkt(p)) * 100;
  const best = [
    { name: o1x2.label + " (1X2)", p: o1x2.p, e: edge(o1x2.p) },
    { name: ou.label, p: ou.p, e: edge(ou.p) },
    { name: btts.label, p: btts.p, e: edge(btts.p) },
  ].sort((a, b) => b.e - a.e)[0];

  return { fixture: fx, r, o1x2, ou, btts, best, ratingsAvailable: true };
}

export function pct(x: number): string {
  return (x * 100).toFixed(0) + "%";
}
