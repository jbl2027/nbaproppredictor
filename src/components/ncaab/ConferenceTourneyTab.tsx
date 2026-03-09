import { useState, useCallback, useEffect } from "react";
import { NCAABCard, BracketSlot, ProbBar, SimCountPicker, ProgressBar } from "./shared";
import { simGame, simBestOf } from "@/lib/ncaab/tournament";
import type { TeamData, ConferenceProbabilities } from "@/lib/ncaab/types";

interface ConferenceConfig {
  name: string;
  teamCount: number;
  colorClass: string;
  accentColor: string;
  byeDescription: string;
  defaultSeeds?: string[];
  simulate: (seeds: string[], teamDataMap: Record<string, TeamData>, onProgress: (p: number) => void, totalSims: number) => Promise<Record<string, ConferenceProbabilities>>;
  generateOptimal: (seeds: string[], teamDataMap: Record<string, TeamData>) => any;
  byeLogic: (seed: number, colIdx: number) => boolean;
  columns: string[];
  dataKeys: string[];
}

interface Props {
  availableTeams: string[];
  teamDataMap: Record<string, TeamData>;
  allDataLoaded: boolean;
  config: ConferenceConfig;
}

export function ConferenceTourneyTab({ availableTeams, teamDataMap, allDataLoaded, config }: Props) {
  const [seeds, setSeeds] = useState<string[]>(config.defaultSeeds ?? Array(config.teamCount).fill(""));
  const [sims, setSims] = useState(5000);
  const [results, setResults] = useState<Record<string, ConferenceProbabilities> | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [optimal, setOptimal] = useState<any>(null);

  useEffect(() => {
    setSeeds(config.defaultSeeds ?? Array(config.teamCount).fill(""));
    setResults(null);
    setOptimal(null);
  }, [config.name]);

  const runSim = useCallback(async () => {
    if (!allDataLoaded || seeds.some(s => !s)) return;
    setRunning(true); setProgress(0); setResults(null); setOptimal(null);
    const res = await config.simulate(seeds, teamDataMap, setProgress, sims);
    setResults(res);
    setRunning(false);
  }, [seeds, sims, allDataLoaded, teamDataMap, config]);

  const runOpt = useCallback(() => {
    if (!allDataLoaded || seeds.some(s => !s)) return;
    const res = config.generateOptimal(seeds, teamDataMap);
    setOptimal(res);
  }, [seeds, allDataLoaded, teamDataMap, config]);

  if (!allDataLoaded) {
    return (
      <div className="text-center py-16 text-muted-foreground">
        <div className="text-4xl mb-4">📁</div>
        <div className="font-mono text-sm">Upload all 3 data files in Admin first</div>
      </div>
    );
  }

  const gridCols = config.teamCount <= 15 ? "grid-cols-3" : "grid-cols-4";

  return (
    <div>
      <div className="mb-5">
        <h2 className="font-mono text-base font-bold">
          <span style={{ color: config.accentColor }}>{config.name}</span> Tournament Simulator
        </h2>
        <p className="text-xs text-muted-foreground mt-1">{config.teamCount} teams • {config.byeDescription}</p>
      </div>

      <NCAABCard className="mb-5 p-4">
        <div className="font-mono text-xs font-bold mb-3 tracking-wide" style={{ color: config.accentColor }}>SET SEEDS</div>
        <div className={`grid ${gridCols} gap-1.5`}>
          {Array.from({ length: config.teamCount }, (_, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className={`font-mono text-[9px] w-4 text-right ${i < 4 ? "font-bold" : i < 8 ? "font-semibold" : ""}`} style={{ color: i < 4 ? config.accentColor : i < 8 ? "hsl(var(--accent))" : undefined }}>
                {i < 4 ? `★${i + 1}` : i < 8 ? `◆${i + 1}` : `${i + 1}`}
              </span>
              <select
                value={seeds[i]}
                onChange={e => {
                  const n = [...seeds]; n[i] = e.target.value; setSeeds(n);
                  setResults(null); setOptimal(null);
                }}
                className="flex-1 bg-card border border-border rounded-lg px-1.5 py-1 font-mono text-[9px] text-foreground outline-none focus:border-primary"
              >
                <option value="">Seed {i + 1}</option>
                {availableTeams.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          ))}
        </div>
      </NCAABCard>

      <SimCountPicker
        value={sims}
        onChange={setSims}
        counts={[1000, 5000, 10000, 25000]}
        colorClass={`border-[${config.accentColor}] bg-[${config.accentColor}]/10 text-[${config.accentColor}]`}
      />

      <div className="flex gap-2.5 justify-center mb-5">
        <button
          onClick={runSim}
          disabled={running || seeds.some(s => !s)}
          className="px-7 py-2.5 rounded-xl font-mono text-xs font-extrabold text-primary-foreground shadow-lg hover:-translate-y-0.5 transition-all disabled:opacity-50"
          style={{ background: `linear-gradient(135deg, ${config.accentColor}, ${config.accentColor}cc)` }}
        >
          {running ? `SIMULATING ${(progress * 100).toFixed(0)}%` : `SIMULATE ${config.name} TOURNEY`}
        </button>
        <button
          onClick={runOpt}
          disabled={running || seeds.some(s => !s)}
          className="px-7 py-2.5 rounded-xl font-mono text-xs font-extrabold border border-yellow-500 bg-yellow-500/10 text-yellow-400 hover:-translate-y-0.5 transition-all disabled:opacity-50"
        >
          🏆 OPTIMAL
        </button>
      </div>

      {running && <ProgressBar progress={progress} colorClass={config.colorClass} />}

      {optimal && (
        <div className="mb-6">
          <div className="text-center mb-4 py-3.5 rounded-xl border" style={{ background: `${config.accentColor}15`, borderColor: `${config.accentColor}33` }}>
            <div className="text-[9px] font-mono tracking-widest mb-1" style={{ color: config.accentColor }}>PREDICTED {config.name} CHAMPION</div>
            <div className="text-2xl font-extrabold font-mono text-foreground">🏆 {optimal.champion}</div>
          </div>

          {optimal.rounds && (
            <NCAABCard className="p-4 overflow-x-auto">
              <div className="font-mono text-[10px] font-bold tracking-widest mb-3" style={{ color: config.accentColor }}>OPTIMAL BRACKET</div>
              <div className="flex gap-1 text-[9px] font-mono min-w-fit">
                {optimal.rounds.map((round: { name: string; matchups: { t1: string; t2: string; winner: string; pct: number }[] }, rIdx: number) => (
                  <div key={rIdx} className="flex flex-col shrink-0" style={{ justifyContent: rIdx === 0 ? "flex-start" : "space-around" }}>
                    <div className="text-[7px] text-muted-foreground text-center mb-1 tracking-wide">{round.name}</div>
                    {round.matchups.map((m: { t1: string; t2: string; winner: string; pct: number }, mIdx: number) => (
                      <div key={mIdx} className="mb-1">
                        <BracketSlot name={m.t1} isWinner={m.winner === m.t1} compact />
                        <BracketSlot name={m.t2} isWinner={m.winner === m.t2} compact />
                        {m.pct > 0 && m.pct < 1 && (
                          <div className="text-[6px] text-muted-foreground text-center">{(m.pct * 100).toFixed(0)}%</div>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </NCAABCard>
          )}
        </div>
      )}

      {/* Probability Table */}
      {results && (
        <NCAABCard className="p-0 overflow-hidden">
          <div className="p-3.5 border-b border-border">
            <div className="font-mono text-xs font-bold tracking-widest" style={{ color: config.accentColor }}>{config.name} TOURNAMENT PROBABILITIES</div>
            <div className="text-[10px] text-muted-foreground mt-0.5">{sims.toLocaleString()} simulations</div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[10px]">
              <thead>
                <tr className="border-b border-border">
                  {["SEED", "TEAM", ...config.columns, "🏆"].map(h => (
                    <th key={h} className={`py-2 px-2.5 text-muted-foreground font-semibold text-[9px] tracking-wide ${h === "TEAM" ? "text-left" : "text-center"}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(results)
                  .sort((a, b) => b[1].champPct - a[1].champPct)
                  .map(([team, data], idx) => {
                    const seed = seeds.indexOf(team) + 1;
                    const allPcts = [...config.dataKeys.map(k => (data as any)[k]), data.champPct];
                    return (
                      <tr key={team} className={`border-b border-border/20 ${idx < 3 ? "bg-accent/5" : idx % 2 === 0 ? "" : "bg-muted/20"}`}>
                        <td className="py-1.5 px-2.5 text-center font-semibold" style={{ color: seed <= 4 ? config.accentColor : seed <= 8 ? "hsl(var(--accent))" : undefined }}>{seed}</td>
                        <td className={`py-1.5 px-2.5 font-bold ${idx === 0 ? "text-yellow-400" : idx < 3 ? "" : "text-foreground"}`} style={{ color: idx > 0 && idx < 3 ? config.accentColor : undefined }}>
                          {idx === 0 ? "🏆 " : ""}{team}
                        </td>
                        {allPcts.map((p, i) => (
                          <td key={i} className="py-1.5 px-2.5 text-center">
                            <div className={p > 0.5 ? "font-bold" : p > 0.2 ? "text-foreground" : "text-muted-foreground"} style={{ color: p > 0.5 ? config.accentColor : undefined }}>
                              {config.byeLogic(seed, i) ? "BYE" : (p * 100).toFixed(1) + "%"}
                            </div>
                            <ProbBar pct={p} color={i === allPcts.length - 1 ? "bg-yellow-400" : i >= allPcts.length - 2 ? config.colorClass : "bg-primary"} />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </NCAABCard>
      )}
    </div>
  );
}

// ================= Conference Configs =================

export function createACCConfig(teamDataMap: Record<string, TeamData>): ConferenceConfig {
  return {
    name: "ACC",
    teamCount: 15,
    colorClass: "bg-blue-400",
    accentColor: "#5ba0f5",
    byeDescription: "Seeds 1-4: two byes • Seeds 5-7: one bye",
    defaultSeeds: [
      "Duke", "Virginia", "Miami FL", "North Carolina", "Clemson",
      "Louisville", "N.C. State", "Florida St.", "California", "Stanford",
      "SMU", "Virginia Tech", "Wake Forest", "Syracuse", "Pittsburgh"
    ],
    columns: ["2ND RD", "QF", "SEMI", "FINAL"],
    dataKeys: ["r2Pct", "qfPct", "sfPct", "finalPct"],
    byeLogic: (seed, colIdx) => (seed <= 4 && colIdx <= 1) || (seed <= 7 && colIdx === 0),
    simulate: async (seeds, tdm, onProgress, totalSims) => {
      const counts: Record<string, any> = {};
      seeds.forEach(t => { counts[t] = { r2: 0, qf: 0, sf: 0, final: 0, champ: 0 }; });
      const chunkSize = 250;
      let done = 0;
      const sg = (a: string, b: string) => simGame(a, b, tdm);

      return new Promise(resolve => {
        const runChunk = () => {
          const end = Math.min(done + chunkSize, totalSims);
          const s = seeds;
          for (let sim = done; sim < end; sim++) {
            const r1_1 = sg(s[9], s[14]), r1_2 = sg(s[10], s[13]), r1_3 = sg(s[7], s[8]), r1_4 = sg(s[11], s[12]);
            const r2_1 = sg(s[6], r1_1), r2_2 = sg(s[5], r1_2), r2_3 = sg(s[4], r1_4);
            [r2_1, r2_2, r1_3, r2_3].forEach(t => { if (counts[t]) counts[t].r2++; });
            const qf1 = sg(s[1], r2_1), qf2 = sg(s[2], r2_2), qf3 = sg(s[0], r1_3), qf4 = sg(s[3], r2_3);
            [qf1, qf2, qf3, qf4].forEach(t => { if (counts[t]) { counts[t].qf++; counts[t].sf++; } });
            const sf1 = sg(qf1, qf2), sf2 = sg(qf3, qf4);
            [sf1, sf2].forEach(t => { if (counts[t]) counts[t].final++; });
            const champ = sg(sf1, sf2);
            if (counts[champ]) counts[champ].champ++;
          }
          done = end;
          onProgress(done / totalSims);
          if (done < totalSims) setTimeout(runChunk, 0);
          else {
            const res: Record<string, ConferenceProbabilities> = {};
            seeds.forEach(t => { const c = counts[t]; res[t] = { r2Pct: c.r2 / totalSims, qfPct: c.qf / totalSims, sfPct: c.sf / totalSims, finalPct: c.final / totalSims, champPct: c.champ / totalSims }; });
            resolve(res);
          }
        };
        setTimeout(runChunk, 50);
      });
    },
    generateOptimal: (seeds, tdm) => {
      const sb = (a: string, b: string) => simBestOf(a, b, tdm);
      const s = seeds;
      const g1 = sb(s[9], s[14]), g2 = sb(s[10], s[13]), g3 = sb(s[7], s[8]), g4 = sb(s[11], s[12]);
      const g5 = sb(s[6], g1.winner), g6 = sb(s[5], g2.winner), g7 = sb(s[4], g4.winner);
      const qf1 = sb(s[1], g5.winner), qf2 = sb(s[2], g6.winner), qf3 = sb(s[0], g3.winner), qf4 = sb(s[3], g7.winner);
      const sf1 = sb(qf1.winner, qf2.winner), sf2 = sb(qf3.winner, qf4.winner);
      const finalG = sb(sf1.winner, sf2.winner);
      return {
        champion: finalG.winner,
        rounds: [
          { name: "R1", matchups: [{ t1: s[9], t2: s[14], winner: g1.winner, pct: g1.pct }, { t1: s[10], t2: s[13], winner: g2.winner, pct: g2.pct }, { t1: s[7], t2: s[8], winner: g3.winner, pct: g3.pct }, { t1: s[11], t2: s[12], winner: g4.winner, pct: g4.pct }] },
          { name: "2ND", matchups: [{ t1: s[6], t2: g1.winner, winner: g5.winner, pct: g5.pct }, { t1: s[5], t2: g2.winner, winner: g6.winner, pct: g6.pct }, { t1: s[4], t2: g4.winner, winner: g7.winner, pct: g7.pct }] },
          { name: "QF", matchups: [{ t1: s[1], t2: g5.winner, winner: qf1.winner, pct: qf1.pct }, { t1: s[2], t2: g6.winner, winner: qf2.winner, pct: qf2.pct }, { t1: s[0], t2: g3.winner, winner: qf3.winner, pct: qf3.pct }, { t1: s[3], t2: g7.winner, winner: qf4.winner, pct: qf4.pct }] },
          { name: "SF", matchups: [{ t1: qf1.winner, t2: qf2.winner, winner: sf1.winner, pct: sf1.pct }, { t1: qf3.winner, t2: qf4.winner, winner: sf2.winner, pct: sf2.pct }] },
          { name: "FINAL", matchups: [{ t1: sf1.winner, t2: sf2.winner, winner: finalG.winner, pct: finalG.pct }] },
        ],
      };
    },
  };
}

export function createSECConfig(teamDataMap: Record<string, TeamData>): ConferenceConfig {
  return {
    name: "SEC",
    teamCount: 16,
    colorClass: "bg-amber-500",
    accentColor: "#f4a020",
    byeDescription: "Seeds 1-4: two byes • Seeds 5-8: one bye",
    defaultSeeds: [
      "Florida", "Alabama", "Arkansas", "Vanderbilt", "Tennessee", "Texas A&M",
      "Georgia", "Missouri", "Kentucky", "Texas", "Oklahoma", "Auburn",
      "Mississippi St.", "South Carolina", "Mississippi", "LSU"
    ],
    columns: ["2ND RD", "QF", "SEMI", "FINAL"],
    dataKeys: ["r2Pct", "qfPct", "sfPct", "finalPct"],
    byeLogic: (seed, colIdx) => (seed <= 4 && colIdx <= 1) || (seed <= 8 && colIdx === 0),
    simulate: async (seeds, tdm, onProgress, totalSims) => {
      const counts: Record<string, any> = {};
      seeds.forEach(t => { counts[t] = { r2: 0, qf: 0, sf: 0, final: 0, champ: 0 }; });
      const chunkSize = 250;
      let done = 0;
      const sg = (a: string, b: string) => simGame(a, b, tdm);

      return new Promise(resolve => {
        const runChunk = () => {
          const end = Math.min(done + chunkSize, totalSims);
          const s = seeds;
          for (let sim = done; sim < end; sim++) {
            const r1_1 = sg(s[15], s[8]), r1_2 = sg(s[12], s[11]), r1_3 = sg(s[14], s[9]), r1_4 = sg(s[13], s[10]);
            const r2_1 = sg(s[7], r1_1), r2_2 = sg(s[4], r1_2), r2_3 = sg(s[6], r1_3), r2_4 = sg(s[5], r1_4);
            [r2_1, r2_2, r2_3, r2_4].forEach(t => { if (counts[t]) counts[t].r2++; });
            const qf1 = sg(s[0], r2_1), qf2 = sg(s[3], r2_2), qf3 = sg(s[1], r2_3), qf4 = sg(s[2], r2_4);
            [qf1, qf2, qf3, qf4].forEach(t => { if (counts[t]) { counts[t].qf++; counts[t].sf++; } });
            const sf1 = sg(qf1, qf2), sf2 = sg(qf3, qf4);
            [sf1, sf2].forEach(t => { if (counts[t]) counts[t].final++; });
            const champ = sg(sf1, sf2);
            if (counts[champ]) counts[champ].champ++;
          }
          done = end; onProgress(done / totalSims);
          if (done < totalSims) setTimeout(runChunk, 0);
          else {
            const res: Record<string, ConferenceProbabilities> = {};
            seeds.forEach(t => { const c = counts[t]; res[t] = { r2Pct: c.r2 / totalSims, qfPct: c.qf / totalSims, sfPct: c.sf / totalSims, finalPct: c.final / totalSims, champPct: c.champ / totalSims }; });
            resolve(res);
          }
        };
        setTimeout(runChunk, 50);
      });
    },
    generateOptimal: (seeds, tdm) => {
      const sb = (a: string, b: string) => simBestOf(a, b, tdm);
      const s = seeds;
      const g1 = sb(s[15], s[8]), g2 = sb(s[12], s[11]), g3 = sb(s[14], s[9]), g4 = sb(s[13], s[10]);
      const g5 = sb(s[7], g1.winner), g6 = sb(s[4], g2.winner), g7 = sb(s[6], g3.winner), g8 = sb(s[5], g4.winner);
      const qf1 = sb(s[0], g5.winner), qf2 = sb(s[3], g6.winner), qf3 = sb(s[1], g7.winner), qf4 = sb(s[2], g8.winner);
      const sf1 = sb(qf1.winner, qf2.winner), sf2 = sb(qf3.winner, qf4.winner);
      const finalG = sb(sf1.winner, sf2.winner);
      return {
        champion: finalG.winner,
        rounds: [
          { name: "R1", matchups: [{ t1: s[15], t2: s[8], winner: g1.winner, pct: g1.pct }, { t1: s[12], t2: s[11], winner: g2.winner, pct: g2.pct }, { t1: s[14], t2: s[9], winner: g3.winner, pct: g3.pct }, { t1: s[13], t2: s[10], winner: g4.winner, pct: g4.pct }] },
          { name: "2ND", matchups: [{ t1: s[7], t2: g1.winner, winner: g5.winner, pct: g5.pct }, { t1: s[4], t2: g2.winner, winner: g6.winner, pct: g6.pct }, { t1: s[6], t2: g3.winner, winner: g7.winner, pct: g7.pct }, { t1: s[5], t2: g4.winner, winner: g8.winner, pct: g8.pct }] },
          { name: "QF", matchups: [{ t1: s[0], t2: g5.winner, winner: qf1.winner, pct: qf1.pct }, { t1: s[3], t2: g6.winner, winner: qf2.winner, pct: qf2.pct }, { t1: s[1], t2: g7.winner, winner: qf3.winner, pct: qf3.pct }, { t1: s[2], t2: g8.winner, winner: qf4.winner, pct: qf4.pct }] },
          { name: "SF", matchups: [{ t1: qf1.winner, t2: qf2.winner, winner: sf1.winner, pct: sf1.pct }, { t1: qf3.winner, t2: qf4.winner, winner: sf2.winner, pct: sf2.pct }] },
          { name: "FINAL", matchups: [{ t1: sf1.winner, t2: sf2.winner, winner: finalG.winner, pct: finalG.pct }] },
        ],
      };
    },
  };
}

export function createBig10Config(teamDataMap: Record<string, TeamData>): ConferenceConfig {
  return {
    name: "BIG TEN",
    teamCount: 18,
    colorClass: "bg-sky-600",
    accentColor: "#0088ce",
    byeDescription: "Seeds 1-4: two byes • Seeds 5-8: one bye • Seeds 9-10: R2 bye",
    defaultSeeds: [
      "Michigan", "Nebraska", "Michigan St.", "Illinois", "Wisconsin", "UCLA",
      "Purdue", "Ohio St.", "Iowa", "Indiana", "Minnesota", "Washington",
      "USC", "Rutgers", "Northwestern", "Oregon", "Maryland", "Penn St."
    ],
    columns: ["R2", "R3", "QF", "SEMI", "FINAL"],
    dataKeys: ["r2Pct", "r3Pct", "qfPct", "sfPct", "finalPct"],
    byeLogic: (seed, colIdx) => (seed <= 4 && colIdx <= 2) || (seed <= 8 && colIdx <= 1) || (seed <= 10 && colIdx === 0),
    simulate: async (seeds, tdm, onProgress, totalSims) => {
      const counts: Record<string, any> = {};
      seeds.forEach(t => { counts[t] = { r2: 0, r3: 0, qf: 0, sf: 0, final: 0, champ: 0 }; });
      const chunkSize = 250;
      let done = 0;
      const sg = (a: string, b: string) => simGame(a, b, tdm);

      return new Promise(resolve => {
        const runChunk = () => {
          const end = Math.min(done + chunkSize, totalSims);
          const s = seeds;
          for (let i = done; i < end; i++) {
            const r1_1 = sg(s[15], s[16]), r1_2 = sg(s[14], s[17]);
            const r2_1 = sg(r1_1, s[8]), r2_2 = sg(s[12], s[11]), r2_3 = sg(r1_2, s[9]), r2_4 = sg(s[13], s[10]);
            [r2_1, r2_2, r2_3, r2_4].forEach(t => { if (counts[t]) counts[t].r2++; });
            const r3_1 = sg(r2_1, s[7]), r3_2 = sg(r2_2, s[4]), r3_3 = sg(r2_3, s[6]), r3_4 = sg(r2_4, s[5]);
            [r3_1, r3_2, r3_3, r3_4].forEach(t => { if (counts[t]) counts[t].r3++; });
            const qf1 = sg(r3_1, s[0]), qf2 = sg(r3_2, s[3]), qf3 = sg(r3_3, s[1]), qf4 = sg(r3_4, s[2]);
            [qf1, qf2, qf3, qf4].forEach(t => { if (counts[t]) { counts[t].qf++; counts[t].sf++; } });
            const sf1 = sg(qf1, qf2), sf2 = sg(qf3, qf4);
            [sf1, sf2].forEach(t => { if (counts[t]) counts[t].final++; });
            const ch = sg(sf1, sf2);
            if (counts[ch]) counts[ch].champ++;
          }
          done = end; onProgress(done / totalSims);
          if (done < totalSims) setTimeout(runChunk, 0);
          else {
            const res: Record<string, ConferenceProbabilities> = {};
            seeds.forEach(t => { const c = counts[t]; res[t] = { r2Pct: c.r2 / totalSims, r3Pct: c.r3 / totalSims, qfPct: c.qf / totalSims, sfPct: c.sf / totalSims, finalPct: c.final / totalSims, champPct: c.champ / totalSims }; });
            resolve(res);
          }
        };
        setTimeout(runChunk, 50);
      });
    },
    generateOptimal: (seeds, tdm) => {
      const sb = (a: string, b: string) => simBestOf(a, b, tdm);
      const s = seeds;
      const g1 = sb(s[15], s[16]), g2 = sb(s[14], s[17]);
      const g3 = sb(g1.winner, s[8]), g4 = sb(s[12], s[11]), g5 = sb(g2.winner, s[9]), g6 = sb(s[13], s[10]);
      const g7 = sb(g3.winner, s[7]), g8 = sb(g4.winner, s[4]), g9 = sb(g5.winner, s[6]), g10 = sb(g6.winner, s[5]);
      const qf1 = sb(g7.winner, s[0]), qf2 = sb(g8.winner, s[3]), qf3 = sb(g9.winner, s[1]), qf4 = sb(g10.winner, s[2]);
      const sf1 = sb(qf1.winner, qf2.winner), sf2 = sb(qf3.winner, qf4.winner);
      const f = sb(sf1.winner, sf2.winner);
      return {
        champion: f.winner,
        rounds: [
          { name: "R1", matchups: [{ t1: s[15], t2: s[16], winner: g1.winner, pct: g1.pct }, { t1: s[14], t2: s[17], winner: g2.winner, pct: g2.pct }] },
          { name: "R2", matchups: [{ t1: g1.winner, t2: s[8], winner: g3.winner, pct: g3.pct }, { t1: s[12], t2: s[11], winner: g4.winner, pct: g4.pct }, { t1: g2.winner, t2: s[9], winner: g5.winner, pct: g5.pct }, { t1: s[13], t2: s[10], winner: g6.winner, pct: g6.pct }] },
          { name: "R3", matchups: [{ t1: g3.winner, t2: s[7], winner: g7.winner, pct: g7.pct }, { t1: g4.winner, t2: s[4], winner: g8.winner, pct: g8.pct }, { t1: g5.winner, t2: s[6], winner: g9.winner, pct: g9.pct }, { t1: g6.winner, t2: s[5], winner: g10.winner, pct: g10.pct }] },
          { name: "QF", matchups: [{ t1: g7.winner, t2: s[0], winner: qf1.winner, pct: qf1.pct }, { t1: g8.winner, t2: s[3], winner: qf2.winner, pct: qf2.pct }, { t1: g9.winner, t2: s[1], winner: qf3.winner, pct: qf3.pct }, { t1: g10.winner, t2: s[2], winner: qf4.winner, pct: qf4.pct }] },
          { name: "SF", matchups: [{ t1: qf1.winner, t2: qf2.winner, winner: sf1.winner, pct: sf1.pct }, { t1: qf3.winner, t2: qf4.winner, winner: sf2.winner, pct: sf2.pct }] },
          { name: "FINAL", matchups: [{ t1: sf1.winner, t2: sf2.winner, winner: f.winner, pct: f.pct }] },
        ],
      };
    },
  };
}

export function createBig12Config(teamDataMap: Record<string, TeamData>): ConferenceConfig {
  return {
    name: "BIG 12",
    teamCount: 16,
    colorClass: "bg-red-600",
    accentColor: "#cf2e2e",
    byeDescription: "Seeds 1-4: two byes • Seeds 5-8: one bye",
    defaultSeeds: [
      "Arizona", "Houston", "Kansas", "Texas Tech", "Iowa St.", "TCU",
      "West Virginia", "UCF", "Cincinnati", "BYU", "Colorado", "Arizona St.",
      "Baylor", "Oklahoma St.", "Kansas St.", "Utah"
    ],
    columns: ["2ND RD", "QF", "SEMI", "FINAL"],
    dataKeys: ["r2Pct", "qfPct", "sfPct", "finalPct"],
    byeLogic: (seed, colIdx) => (seed <= 4 && colIdx <= 1) || (seed <= 8 && colIdx === 0),
    simulate: async (seeds, tdm, onProgress, totalSims) => {
      const counts: Record<string, any> = {};
      seeds.forEach(t => { counts[t] = { r2: 0, qf: 0, sf: 0, final: 0, champ: 0 }; });
      const chunkSize = 250;
      let done = 0;
      const sg = (a: string, b: string) => simGame(a, b, tdm);

      return new Promise(resolve => {
        const runChunk = () => {
          const end = Math.min(done + chunkSize, totalSims);
          const s = seeds;
          for (let i = done; i < end; i++) {
            const r1_1 = sg(s[11], s[12]), r1_2 = sg(s[8], s[15]), r1_3 = sg(s[9], s[14]), r1_4 = sg(s[10], s[13]);
            const r2_1 = sg(s[4], r1_1), r2_2 = sg(s[7], r1_2), r2_3 = sg(s[6], r1_3), r2_4 = sg(s[5], r1_4);
            [r2_1, r2_2, r2_3, r2_4].forEach(t => { if (counts[t]) counts[t].r2++; });
            const qf1 = sg(s[3], r2_1), qf2 = sg(s[0], r2_2), qf3 = sg(s[1], r2_3), qf4 = sg(s[2], r2_4);
            [qf1, qf2, qf3, qf4].forEach(t => { if (counts[t]) { counts[t].qf++; counts[t].sf++; } });
            const sf1 = sg(qf1, qf2), sf2 = sg(qf3, qf4);
            [sf1, sf2].forEach(t => { if (counts[t]) counts[t].final++; });
            const ch = sg(sf1, sf2);
            if (counts[ch]) counts[ch].champ++;
          }
          done = end; onProgress(done / totalSims);
          if (done < totalSims) setTimeout(runChunk, 0);
          else {
            const res: Record<string, ConferenceProbabilities> = {};
            seeds.forEach(t => { const c = counts[t]; res[t] = { r2Pct: c.r2 / totalSims, qfPct: c.qf / totalSims, sfPct: c.sf / totalSims, finalPct: c.final / totalSims, champPct: c.champ / totalSims }; });
            resolve(res);
          }
        };
        setTimeout(runChunk, 50);
      });
    },
    generateOptimal: (seeds, tdm) => {
      const sb = (a: string, b: string) => simBestOf(a, b, tdm);
      const s = seeds;
      const g1 = sb(s[11], s[12]), g2 = sb(s[8], s[15]), g3 = sb(s[9], s[14]), g4 = sb(s[10], s[13]);
      const g5 = sb(s[4], g1.winner), g6 = sb(s[7], g2.winner), g7 = sb(s[6], g3.winner), g8 = sb(s[5], g4.winner);
      const qf1 = sb(s[3], g5.winner), qf2 = sb(s[0], g6.winner), qf3 = sb(s[1], g7.winner), qf4 = sb(s[2], g8.winner);
      const sf1 = sb(qf1.winner, qf2.winner), sf2 = sb(qf3.winner, qf4.winner);
      const f = sb(sf1.winner, sf2.winner);
      return {
        champion: f.winner,
        rounds: [
          { name: "R1", matchups: [{ t1: s[11], t2: s[12], winner: g1.winner, pct: g1.pct }, { t1: s[8], t2: s[15], winner: g2.winner, pct: g2.pct }, { t1: s[9], t2: s[14], winner: g3.winner, pct: g3.pct }, { t1: s[10], t2: s[13], winner: g4.winner, pct: g4.pct }] },
          { name: "2ND", matchups: [{ t1: s[4], t2: g1.winner, winner: g5.winner, pct: g5.pct }, { t1: s[7], t2: g2.winner, winner: g6.winner, pct: g6.pct }, { t1: s[6], t2: g3.winner, winner: g7.winner, pct: g7.pct }, { t1: s[5], t2: g4.winner, winner: g8.winner, pct: g8.pct }] },
          { name: "QF", matchups: [{ t1: s[3], t2: g5.winner, winner: qf1.winner, pct: qf1.pct }, { t1: s[0], t2: g6.winner, winner: qf2.winner, pct: qf2.pct }, { t1: s[1], t2: g7.winner, winner: qf3.winner, pct: qf3.pct }, { t1: s[2], t2: g8.winner, winner: qf4.winner, pct: qf4.pct }] },
          { name: "SF", matchups: [{ t1: qf1.winner, t2: qf2.winner, winner: sf1.winner, pct: sf1.pct }, { t1: qf3.winner, t2: qf4.winner, winner: sf2.winner, pct: sf2.pct }] },
          { name: "FINAL", matchups: [{ t1: sf1.winner, t2: sf2.winner, winner: f.winner, pct: f.pct }] },
        ],
      };
    },
  };
}
