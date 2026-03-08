import type { TeamData, TeamMetrics, SingleGameResult, SimulationResult } from "./types";

function extractMetrics(d: TeamData): TeamMetrics {
  return {
    adjOE: d.teamResults?.adjoe ?? d.fourFactors?.["Adj OE"] ?? 110,
    adjDE: d.teamResults?.adjde ?? d.fourFactors?.["Adj DE"] ?? 100,
    adjT: d.teamResults?.adjt ?? d.fourFactors?.["Adj. T"] ?? 68,
    eFG: d.fourFactors?.eFG ?? 50,
    eFGD: d.fourFactors?.["eFG D."] ?? 50,
    tov: d.fourFactors?.["TOV%"] ?? 18,
    tovD: d.fourFactors?.["TOV% D"] ?? 18,
    oreb: d.fourFactors?.["O Reb%"] ?? 30,
    orebD: d.fourFactors?.["Op OReb%"] ?? 30,
    ftr: d.fourFactors?.["FT Rate"] ?? 35,
    ftrD: d.fourFactors?.["FT Rate D"] ?? 35,
    height: d.fourFactors?.["Avg Hgt."] ?? 78,
    exp: d.fourFactors?.["Exp."] ?? d.fourFactors?.Exp ?? 1.5,
    barthag: d.teamResults?.barthag ?? d.fourFactors?.Barthag ?? 0.5,
  };
}

function extractFullMetrics(d: TeamData): TeamMetrics {
  return {
    ...extractMetrics(d),
    qualBarthag: d.teamResults?.["Qual Barthag"] ?? 0.5,
    wab: d.teamResults?.WAB ?? 0,
    sos: d.teamResults?.sos ?? 0.5,
    talent: d.fourFactors?.Talent ?? 50,
    threePct: d.fourFactors?.["3P %"] ?? 34,
    threePctD: d.fourFactors?.["3P % D."] ?? 34,
    twoPct: d.fourFactors?.["2P %"] ?? 50,
    twoPctD: d.fourFactors?.["2P % D."] ?? 50,
  };
}

function calcVar(games: Record<string, any>[] | undefined, field: string): number {
  if (!games || games.length < 3) return 8;
  const v = games.map(g => parseFloat(g[field])).filter(x => !isNaN(x));
  if (v.length < 3) return 8;
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / v.length);
}

function calcTrend(games: Record<string, any>[] | undefined, field: string): number {
  if (!games || games.length < 5) return 0;
  const v = games.map(g => parseFloat(g[field])).filter(x => !isNaN(x));
  if (v.length < 5) return 0;
  const r = v.slice(-10), e = v.slice(0, -10);
  if (!e.length) return 0;
  return (r.reduce((a, b) => a + b, 0) / r.length - e.reduce((a, b) => a + b, 0) / e.length) * 0.3;
}

function matchOE(o: TeamMetrics, d: TeamMetrics): number {
  let oe = o.adjOE + d.adjDE - 109.3;
  oe += (o.eFG - d.eFGD) * 0.15 + (d.tovD - o.tov) * 0.12;
  oe += (o.oreb - d.orebD) * 0.1 + (o.ftr - d.ftrD) * 0.05;
  oe += (o.height - d.height) * 0.3 + (o.exp - 1.5) * 1.5;
  return oe;
}

function randn(): number {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function simulateSingleGame(t1Data: TeamData, t2Data: TeamData, t1Games?: Record<string, any>[], t2Games?: Record<string, any>[]): SingleGameResult {
  const t1 = extractMetrics(t1Data);
  const t2 = extractMetrics(t2Data);

  const t1OEVar = calcVar(t1Games, "Offense EFF") || calcVar(t1Games, "team_raw_oe") || 8;
  const t2OEVar = calcVar(t2Games, "Offense EFF") || calcVar(t2Games, "team_raw_oe") || 8;
  const t1DEVar = calcVar(t1Games, "Defense EFF") || calcVar(t1Games, "team_raw_de") || 8;
  const t2DEVar = calcVar(t2Games, "Defense EFF") || calcVar(t2Games, "team_raw_de") || 8;
  const t1Trend = calcTrend(t1Games, "Offense EFF") || calcTrend(t1Games, "team_raw_oe") || 0;
  const t2Trend = calcTrend(t2Games, "Offense EFF") || calcTrend(t2Games, "team_raw_oe") || 0;

  const t1ExpOE = matchOE(t1, t2) + t1Trend;
  const t2ExpOE = matchOE(t2, t1) + t2Trend;
  const expTempo = (t1.adjT + t2.adjT) / 2;

  const simPoss = expTempo + randn() * 3;
  const tf = Math.sqrt(simPoss / 68);
  const v1 = (t1OEVar * 0.7 + t2DEVar * 0.3) * tf;
  const v2 = (t2OEVar * 0.7 + t1DEVar * 0.3) * tf;
  const shared = randn() * 2.5;
  const oe1 = t1ExpOE + randn() * v1 + randn() * v1 * 0.15 + shared;
  const oe2 = t2ExpOE + randn() * v2 + randn() * v2 * 0.15 + shared;
  let s1 = Math.max(Math.round((oe1 * simPoss) / 100), 35);
  let s2 = Math.max(Math.round((oe2 * simPoss) / 100), 35);

  if (s1 === s2) {
    if (Math.random() < t1.barthag / (t1.barthag + t2.barthag)) s1++;
    else s2++;
  }

  return { winner: s1 > s2 ? t1Data.name : t2Data.name, s1, s2, t1Name: t1Data.name, t2Name: t2Data.name };
}

export function runSimulation(t1Data: TeamData, t2Data: TeamData, t1Games: Record<string, any>[], t2Games: Record<string, any>[], numSims = 10000): SimulationResult {
  const t1 = extractFullMetrics(t1Data);
  const t2 = extractFullMetrics(t2Data);

  const t1OEVar = calcVar(t1Games, "Offense EFF") || calcVar(t1Games, "team_raw_oe") || 8;
  const t1DEVar = calcVar(t1Games, "Defense EFF") || calcVar(t1Games, "team_raw_de") || 8;
  const t2OEVar = calcVar(t2Games, "Offense EFF") || calcVar(t2Games, "team_raw_oe") || 8;
  const t2DEVar = calcVar(t2Games, "Defense EFF") || calcVar(t2Games, "team_raw_de") || 8;
  const t1OETrend = calcTrend(t1Games, "Offense EFF") || calcTrend(t1Games, "team_raw_oe") || 0;
  const t2OETrend = calcTrend(t2Games, "Offense EFF") || calcTrend(t2Games, "team_raw_oe") || 0;

  const t1E = matchOE(t1, t2) + t1OETrend;
  const t2E = matchOE(t2, t1) + t2OETrend;
  const eT = (t1.adjT + t2.adjT) / 2;

  let w1 = 0, w2 = 0;
  const margins: number[] = [], totals: number[] = [], sc1: number[] = [], sc2: number[] = [];

  for (let i = 0; i < numSims; i++) {
    const p = eT + randn() * 3;
    const tf = Math.sqrt(p / 68);
    const v1 = (t1OEVar * 0.7 + t2DEVar * 0.3) * tf;
    const v2 = (t2OEVar * 0.7 + t1DEVar * 0.3) * tf;
    const sh = randn() * 2.5;
    const o1 = t1E + randn() * v1 + randn() * v1 * 0.15 + sh;
    const o2 = t2E + randn() * v2 + randn() * v2 * 0.15 + sh;
    const s1 = Math.max(Math.round((o1 * p) / 100), 35);
    const s2 = Math.max(Math.round((o2 * p) / 100), 35);
    sc1.push(s1); sc2.push(s2);
    margins.push(s1 - s2); totals.push(s1 + s2);
    if (s1 > s2) w1++;
    else if (s2 > s1) w2++;
    else { Math.random() < t1.barthag / (t1.barthag + t2.barthag) ? w1++ : w2++; }
  }

  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const sM = [...margins].sort((a, b) => a - b);
  const sT = [...totals].sort((a, b) => a - b);
  const mb: Record<number, number> = {};
  margins.forEach(m => { const b = Math.round(m); mb[b] = (mb[b] || 0) + 1; });
  const odds = (p: number) => p >= 0.5 ? Math.round(-100 * p / (1 - p)) : Math.round(100 * (1 - p) / p);

  return {
    team1WinPct: w1 / numSims,
    team2WinPct: w2 / numSims,
    predictedSpread: -avg(margins),
    predictedTotal: avg(totals),
    avgT1Score: avg(sc1),
    avgT2Score: avg(sc2),
    team1ML: odds(w1 / numSims),
    team2ML: odds(w2 / numSims),
    marginRange: { low: sM[Math.floor(numSims * 0.1)], high: sM[Math.floor(numSims * 0.9)] },
    totalRange: { low: sT[Math.floor(numSims * 0.1)], high: sT[Math.floor(numSims * 0.9)] },
    marginBuckets: mb,
    t1ExpOE: t1E,
    t2ExpOE: t2E,
    expTempo: eT,
    t1OEVar, t2OEVar, t1OETrend, t2OETrend,
    numSims,
    t1Metrics: t1,
    t2Metrics: t2,
  };
}

export function getTeamName(r: Record<string, any>): string {
  return r.team || r.Team || r.TEAM || "";
}

export function getTeamData(
  teamName: string,
  teamResults: Record<string, any>[] | null,
  fourFactors: Record<string, any>[] | null,
  gameLogs: Record<string, any>[] | null
): TeamData {
  const tr = teamResults?.find(r => getTeamName(r) === teamName) || null;
  const ff = fourFactors?.find(r => getTeamName(r) === teamName) || null;
  const gs = gameLogs?.filter(g => getTeamName(g) === teamName) || [];
  return { teamResults: tr, fourFactors: ff, games: gs, name: teamName };
}
