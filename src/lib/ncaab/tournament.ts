import { simulateSingleGame } from "./simulation";
import type { TeamData, TourneyBracket, TourneyProbabilities, OptimalBracketResult } from "./types";

type TeamDataMap = Record<string, TeamData>;

const SEED_MATCHUPS: [number, number][] = [[0,15],[7,8],[4,11],[3,12],[5,10],[2,13],[6,9],[1,14]];

export function runTournamentSimChunk(
  bracket: TourneyBracket,
  teamDataMap: TeamDataMap,
  counts: Record<string, { r32: number; s16: number; e8: number; f4: number; title: number; champ: number }>,
  startSim: number,
  endSim: number
): void {
  const regionNames = Object.keys(bracket.regions);

  for (let sim = startSim; sim < endSim; sim++) {
    const rw: string[] = [];
    for (const region of regionNames) {
      const seeds = bracket.regions[region];
      let round: string[] = [];
      for (const [a, b] of SEED_MATCHUPS) {
        const t1 = seeds[a], t2 = seeds[b];
        if (!t1 || !t2 || !teamDataMap[t1] || !teamDataMap[t2]) { round.push(t1 || t2); continue; }
        round.push(simulateSingleGame(teamDataMap[t1], teamDataMap[t2], teamDataMap[t1].games, teamDataMap[t2].games).winner);
      }
      round.forEach(t => { if (counts[t]) counts[t].r32++; });

      const r32: string[] = [];
      for (let i = 0; i < round.length; i += 2) {
        const t1 = round[i], t2 = round[i + 1];
        if (!t1 || !t2 || !teamDataMap[t1] || !teamDataMap[t2]) { r32.push(t1 || t2); continue; }
        r32.push(simulateSingleGame(teamDataMap[t1], teamDataMap[t2], teamDataMap[t1].games, teamDataMap[t2].games).winner);
      }
      r32.forEach(t => { if (counts[t]) counts[t].s16++; });

      const s16: string[] = [];
      for (let i = 0; i < r32.length; i += 2) {
        const t1 = r32[i], t2 = r32[i + 1];
        if (!t1 || !t2 || !teamDataMap[t1] || !teamDataMap[t2]) { s16.push(t1 || t2); continue; }
        s16.push(simulateSingleGame(teamDataMap[t1], teamDataMap[t2], teamDataMap[t1].games, teamDataMap[t2].games).winner);
      }
      s16.forEach(t => { if (counts[t]) counts[t].e8++; });

      const e1 = s16[0], e2 = s16[1];
      let rc = e1;
      if (e1 && e2 && teamDataMap[e1] && teamDataMap[e2])
        rc = simulateSingleGame(teamDataMap[e1], teamDataMap[e2], teamDataMap[e1].games, teamDataMap[e2].games).winner;
      if (counts[rc]) counts[rc].f4++;
      rw.push(rc);
    }

    const ff: string[] = [];
    for (let i = 0; i < rw.length; i += 2) {
      const t1 = rw[i], t2 = rw[i + 1];
      if (!t1 || !t2 || !teamDataMap[t1] || !teamDataMap[t2]) { ff.push(t1 || t2); continue; }
      ff.push(simulateSingleGame(teamDataMap[t1], teamDataMap[t2], teamDataMap[t1].games, teamDataMap[t2].games).winner);
    }
    ff.forEach(t => { if (counts[t]) counts[t].title++; });

    const f1 = ff[0], f2 = ff[1];
    let ch = f1;
    if (f1 && f2 && teamDataMap[f1] && teamDataMap[f2])
      ch = simulateSingleGame(teamDataMap[f1], teamDataMap[f2], teamDataMap[f1].games, teamDataMap[f2].games).winner;
    if (counts[ch]) counts[ch].champ++;
  }
}

export function generateOptimalBracket(bracket: TourneyBracket, teamDataMap: TeamDataMap, numSims = 2000): OptimalBracketResult {
  const regionNames = Object.keys(bracket.regions);
  const results: OptimalBracketResult = { regions: {}, finalFour: [], championship: [], champion: "" };
  const regionWinners: string[] = [];

  const simBest = (a: string, b: string) => {
    if (!a || !b || !teamDataMap[a] || !teamDataMap[b]) return { winner: a || b, pct: 1 };
    let w = 0;
    for (let i = 0; i < numSims; i++) {
      if (simulateSingleGame(teamDataMap[a], teamDataMap[b], teamDataMap[a].games, teamDataMap[b].games).winner === a) w++;
    }
    return { winner: w > numSims / 2 ? a : b, pct: Math.max(w, numSims - w) / numSims };
  };

  for (const region of regionNames) {
    const seeds = bracket.regions[region];
    results.regions[region] = { r64: [], r32: [], s16: [], e8: "" };

    let round: string[] = [];
    for (const [a, b] of SEED_MATCHUPS) {
      const t1 = seeds[a], t2 = seeds[b];
      if (!t1 || !t2) { round.push(t1 || t2); results.regions[region].r64.push({ t1, t2, winner: t1 || t2 }); continue; }
      const res = simBest(t1, t2);
      round.push(res.winner);
      results.regions[region].r64.push({ t1, t2, winner: res.winner, pct: res.pct });
    }

    const r32: string[] = [];
    for (let i = 0; i < round.length; i += 2) {
      const t1 = round[i], t2 = round[i + 1];
      if (!t1 || !t2) { r32.push(t1 || t2); results.regions[region].r32.push({ t1, t2, winner: t1 || t2 }); continue; }
      const res = simBest(t1, t2);
      r32.push(res.winner);
      results.regions[region].r32.push({ t1, t2, winner: res.winner, pct: res.pct });
    }

    const s16: string[] = [];
    for (let i = 0; i < r32.length; i += 2) {
      const t1 = r32[i], t2 = r32[i + 1];
      if (!t1 || !t2) { s16.push(t1 || t2); results.regions[region].s16.push({ t1, t2, winner: t1 || t2 }); continue; }
      const res = simBest(t1, t2);
      s16.push(res.winner);
      results.regions[region].s16.push({ t1, t2, winner: res.winner, pct: res.pct });
    }

    const e1 = s16[0], e2 = s16[1];
    let regionChamp = e1;
    if (e1 && e2) {
      const res = simBest(e1, e2);
      regionChamp = res.winner;
    }
    results.regions[region].e8 = regionChamp;
    regionWinners.push(regionChamp);
  }

  results.finalFour = [...regionWinners];
  const ff: string[] = [];
  for (let i = 0; i < regionWinners.length; i += 2) {
    const t1 = regionWinners[i], t2 = regionWinners[i + 1];
    if (!t1 || !t2) { ff.push(t1 || t2); continue; }
    ff.push(simBest(t1, t2).winner);
  }
  results.championship = [...ff];

  const c1 = ff[0], c2 = ff[1];
  if (c1 && c2) results.champion = simBest(c1, c2).winner;
  else results.champion = c1;

  return results;
}

// Conference tournament helpers
export function simGame(a: string, b: string, teamDataMap: TeamDataMap): string {
  if (!a || !b || !teamDataMap[a] || !teamDataMap[b]) return a || b;
  return simulateSingleGame(teamDataMap[a], teamDataMap[b], teamDataMap[a].games, teamDataMap[b].games).winner;
}

export function simBestOf(a: string, b: string, teamDataMap: TeamDataMap, n = 1500): { winner: string; pct: number } {
  if (!a || !b || !teamDataMap[a] || !teamDataMap[b]) return { winner: a || b, pct: 1 };
  let w = 0;
  for (let i = 0; i < n; i++) {
    if (simulateSingleGame(teamDataMap[a], teamDataMap[b], teamDataMap[a].games, teamDataMap[b].games).winner === a) w++;
  }
  return { winner: w > n / 2 ? a : b, pct: Math.max(w, n - w) / n };
}
