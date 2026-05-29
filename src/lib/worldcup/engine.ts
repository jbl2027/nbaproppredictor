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
// Per-match analysis: most likely outcome per market, with live odds, edge,
// and the gated Best Pick. Pass odds=null and the market cells fall back to
// model-only (no edge / no best pick).
export function analyse(
  fx: WorldCupFixture,
  ratings: Record<string, TeamRating>,
  consts: ModelConstants,
  odds: MatchOdds | null = null,
  hostOverride?: boolean,
  eventId: string | null = null,
): MatchAnalysis | null {
  const home = ratings[fx.home];
  const away = ratings[fx.away];
  if (!home || !away) return null;

  const host = hostOverride !== undefined
    ? hostOverride
    : !!(fx.host_team && fx.host_team.trim() !== "");
  const r = predict(home, away, host, consts.homeAdv, consts.rho);

  // helper: build a market cell from model prob + (optional) decimal odds
  const cell = (label: string, p: number, dec: number | null): MarketCell => {
    const implied = dec && dec > 0 ? 1 / dec : null;
    const edge = implied != null ? (p - implied) * 100 : null;
    return { label, p, odds: dec ?? null, implied, edge };
  };

  // most likely 1X2 outcome
  const o1x2options = [
    { label: fx.home, p: r.homeWin, dec: odds?.home ?? null },
    { label: "Draw", p: r.draw, dec: odds?.draw ?? null },
    { label: fx.away, p: r.awayWin, dec: odds?.away ?? null },
  ].sort((a, b) => b.p - a.p)[0];
  const o1x2 = cell(o1x2options.label, o1x2options.p, o1x2options.dec);

  const ou = r.over >= r.under
    ? cell("Over 2.5", r.over, odds?.over ?? null)
    : cell("Under 2.5", r.under, odds?.under ?? null);

  const btts = r.bttsY >= r.bttsN
    ? cell("BTTS Yes", r.bttsY, odds?.bttsYes ?? null)
    : cell("BTTS No", r.bttsN, odds?.bttsNo ?? null);

  // Best Pick gate: of the three model-top outcomes, keep those with decimal
  // odds roughly 1.5-3.0, then flag the one where the model most exceeds the
  // market implied probability. If none qualify -> null ("no qualifying edge").
  const candidates = [
    { name: o1x2.label + " (1X2)", cell: o1x2 },
    { name: ou.label, cell: ou },
    { name: btts.label, cell: btts },
  ].filter((c) =>
    c.cell.odds != null && c.cell.odds >= 1.5 && c.cell.odds <= 3.0 &&
    c.cell.edge != null && c.cell.edge > 0,
  );

  let best: MatchAnalysis["best"] = null;
  if (candidates.length > 0) {
    const top = candidates.sort((a, b) => (b.cell.edge! - a.cell.edge!))[0];
    best = { name: top.name, p: top.cell.p, edge: top.cell.edge! };
  }

  return { fixture: fx, eventId, host, r, o1x2, ou, btts, best };
}

export function pct(x: number): string {
  return (x * 100).toFixed(0) + "%";
}
