import { useState, useCallback, useMemo } from "react";
import { NCAABCard, BracketSlot, ProbBar, SimCountPicker, ProgressBar } from "./shared";
import { runTournamentSimChunk, generateOptimalBracket } from "@/lib/ncaab/tournament";
import { getTeamData } from "@/lib/ncaab/simulation";
import type { TourneyBracket, TourneyProbabilities, OptimalBracketResult, TeamData } from "@/lib/ncaab/types";

interface Props {
  teamResults: Record<string, any>[] | null;
  fourFactors: Record<string, any>[] | null;
  gameLogs: Record<string, any>[] | null;
  availableTeams: string[];
  teamDataMap: Record<string, TeamData>;
}

const SEED_MATCHUPS: [number, number][] = [[0,15],[7,8],[4,11],[3,12],[5,10],[2,13],[6,9],[1,14]];

const DEFAULT_BRACKET: TourneyBracket = {
  regions: {
    East: [
      "Duke", "Connecticut", "Michigan St.", "Kansas", "St. John's", "Louisville",
      "UCLA", "Ohio St.", "TCU", "UCF", "South Florida", "Northern Iowa",
      "Cal Baptist", "North Dakota St.", "Furman", "Siena"
    ],
    South: [
      "Florida", "Houston", "Illinois", "Nebraska", "Vanderbilt", "North Carolina",
      "Saint Mary's", "Clemson", "Iowa", "Texas A&M", "VCU", "McNeese St.",
      "Troy", "Penn", "Idaho", "Lehigh"
    ],
    West: [
      "Arizona", "Purdue", "Gonzaga", "Arkansas", "Wisconsin", "BYU",
      "Miami", "Villanova", "Utah St.", "Missouri", "Texas", "High Point",
      "Hawaii", "Kennesaw St.", "Queens", "LIU"
    ],
    Midwest: [
      "Michigan", "Iowa St.", "Virginia", "Alabama", "Texas Tech", "Tennessee",
      "Kentucky", "Georgia", "Saint Louis", "Santa Clara", "SMU", "Akron",
      "Hofstra", "Wright St.", "Tennessee St.", "UMBC"
    ]
  }
};

export function TournamentTab({ teamResults, fourFactors, gameLogs, availableTeams, teamDataMap }: Props) {
  const [bracket, setBracket] = useState<TourneyBracket>(DEFAULT_BRACKET);
  const [tourneySims, setTourneySims] = useState(5000);
  const [tourneyResults, setTourneyResults] = useState<Record<string, TourneyProbabilities> | null>(null);
  const [tourneyRunning, setTourneyRunning] = useState(false);
  const [tourneyProgress, setTourneyProgress] = useState(0);
  const [optimalBracket, setOptimalBracket] = useState<OptimalBracketResult | null>(null);
  const [optimalRunning, setOptimalRunning] = useState(false);
  const [view, setView] = useState<"setup" | "bracket" | "rankings">("setup");

  const allDataLoaded = teamResults && fourFactors && gameLogs;

  const updateBracketTeam = (region: string, seedIdx: number, team: string) => {
    setBracket(prev => {
      const next = { ...prev, regions: { ...prev.regions } };
      next.regions[region] = [...prev.regions[region]];
      next.regions[region][seedIdx] = team;
      return next;
    });
    setTourneyResults(null);
    setOptimalBracket(null);
  };

  const runTourney = useCallback(() => {
    const allFilled = Object.values(bracket.regions).every(r => r.every(t => t !== ""));
    if (!allFilled || !allDataLoaded) return;
    setTourneyRunning(true); setTourneyProgress(0); setTourneyResults(null);

    const regionNames = Object.keys(bracket.regions);
    const allTeams = regionNames.flatMap(r => bracket.regions[r]);
    const counts: Record<string, { r32: number; s16: number; e8: number; f4: number; title: number; champ: number }> = {};
    allTeams.forEach(t => { counts[t] = { r32: 0, s16: 0, e8: 0, f4: 0, title: 0, champ: 0 }; });

    const chunkSize = 250;
    const totalSims = tourneySims;
    let done = 0;

    const runChunk = () => {
      const end = Math.min(done + chunkSize, totalSims);
      runTournamentSimChunk(bracket, teamDataMap, counts, done, end);
      done = end;
      setTourneyProgress(done / totalSims);

      if (done < totalSims) {
        setTimeout(runChunk, 0);
      } else {
        const res: Record<string, TourneyProbabilities> = {};
        allTeams.forEach(t => {
          const c = counts[t];
          res[t] = { r32Pct: c.r32 / totalSims, s16Pct: c.s16 / totalSims, e8Pct: c.e8 / totalSims, f4Pct: c.f4 / totalSims, titlePct: c.title / totalSims, champPct: c.champ / totalSims };
        });
        setTourneyResults(res);
        setTourneyRunning(false);
      }
    };
    setTimeout(runChunk, 50);
  }, [bracket, tourneySims, allDataLoaded, teamDataMap]);

  const runOptimal = useCallback(() => {
    if (!allDataLoaded) return;
    setOptimalRunning(true);
    setTimeout(() => {
      const res = generateOptimalBracket(bracket, teamDataMap, 1500);
      setOptimalBracket(res);
      setOptimalRunning(false);
    }, 50);
  }, [bracket, teamDataMap, allDataLoaded]);

  if (!allDataLoaded) {
    return (
      <div className="text-center py-16 text-muted-foreground">
        <div className="text-4xl mb-4">📁</div>
        <div className="font-mono text-sm">Upload all 3 data files in Admin first</div>
      </div>
    );
  }

  return (
    <div>
      {/* Sub-nav */}
      <div className="flex gap-1 bg-card border border-border rounded-xl p-1 mb-6 w-fit">
        {(["setup", "bracket", "rankings"] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setView(tab)}
            className={`px-4 py-2 rounded-lg text-xs font-mono font-semibold uppercase tracking-wide transition-all border-none cursor-pointer ${
              view === tab ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground bg-transparent"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Setup View */}
      {view === "setup" && (
        <div>
          <div className="grid grid-cols-2 gap-4 mb-6">
            {Object.keys(bracket.regions).map(region => (
              <NCAABCard key={region} className="p-4">
                <div className="font-mono text-[13px] font-bold text-accent mb-3 tracking-wide">{region.toUpperCase()}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {Array.from({ length: 16 }, (_, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] text-muted-foreground w-4 text-right">{i + 1}</span>
                      <select
                        value={bracket.regions[region][i]}
                        onChange={e => updateBracketTeam(region, i, e.target.value)}
                        className="flex-1 bg-card border border-border rounded-lg px-1.5 py-1 font-mono text-[10px] text-foreground outline-none focus:border-primary"
                      >
                        <option value="">Seed {i + 1}...</option>
                        {availableTeams.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
              </NCAABCard>
            ))}
          </div>

          <SimCountPicker value={tourneySims} onChange={setTourneySims} counts={[1000, 5000, 10000, 25000]} />

          <div className="flex gap-3 justify-center mb-6">
            <button
              onClick={runTourney}
              disabled={tourneyRunning}
              className="px-9 py-3.5 rounded-xl font-mono text-sm font-extrabold bg-gradient-to-br from-accent to-primary text-primary-foreground shadow-lg hover:-translate-y-0.5 transition-all disabled:opacity-50"
            >
              {tourneyRunning ? `SIMULATING... ${(tourneyProgress * 100).toFixed(0)}%` : "SIMULATE TOURNAMENT"}
            </button>
            <button
              onClick={runOptimal}
              disabled={optimalRunning || tourneyRunning}
              className="px-9 py-3.5 rounded-xl font-mono text-sm font-extrabold border border-yellow-500 bg-yellow-500/10 text-yellow-400 hover:-translate-y-0.5 transition-all"
            >
              {optimalRunning ? "GENERATING..." : "🏆 OPTIMAL BRACKET"}
            </button>
          </div>

          {tourneyRunning && <ProgressBar progress={tourneyProgress} />}
        </div>
      )}

      {/* Bracket View */}
      {view === "bracket" && (
        <div>
          {!optimalBracket && !tourneyResults ? (
            <div className="text-center py-10 text-muted-foreground">
              <div className="text-4xl mb-3">🏆</div>
              <div className="font-mono text-[13px]">Run "Simulate Tournament" or "Optimal Bracket" first</div>
              <button onClick={() => setView("setup")} className="mt-3 px-6 py-2.5 bg-card border border-border rounded-xl font-mono text-xs cursor-pointer text-foreground">Go to Setup</button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              {optimalBracket && (
                <div className="text-center mb-6">
                  <div className="text-[10px] text-muted-foreground font-mono tracking-widest mb-1.5">PREDICTED CHAMPION</div>
                  <div className="inline-block px-8 py-3 rounded-xl bg-yellow-500/10 border-2 border-yellow-500">
                    <span className="text-2xl font-extrabold font-mono text-yellow-400">🏆 {optimalBracket.champion}</span>
                  </div>
                  {optimalBracket.championship?.length === 2 && (
                    <div className="font-mono text-xs text-muted-foreground mt-2">
                      Championship: {optimalBracket.championship[0]} vs {optimalBracket.championship[1]}
                    </div>
                  )}
                </div>
              )}

              {optimalBracket?.finalFour && (
                <div className="mb-6">
                  <div className="text-[10px] text-muted-foreground font-mono tracking-widest text-center mb-2.5">FINAL FOUR</div>
                  <div className="flex justify-center gap-2">
                    {optimalBracket.finalFour.map((t, i) => (
                      <div key={i} className={`px-4 py-2 rounded-lg font-mono text-xs font-bold border ${
                        t === optimalBracket.champion ? "bg-yellow-500/10 border-yellow-500 text-yellow-400" : "bg-accent/10 border-accent text-accent"
                      }`}>{t || "TBD"}</div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                {Object.keys(bracket.regions).map(region => {
                  const seeds = bracket.regions[region];
                  const ob = optimalBracket?.regions?.[region];
                  const tr = tourneyResults;
                  const r64Winners = ob?.r64?.map(g => g.winner) || [];
                  const r32Winners = ob?.r32?.map(g => g.winner) || [];
                  const s16Winners = ob?.s16?.map(g => g.winner) || [];
                  const e8Winner = ob?.e8 || "";

                  return (
                    <NCAABCard key={region} className="p-3 overflow-hidden">
                      <div className="font-mono text-xs font-bold text-accent mb-2.5 tracking-wide flex justify-between items-center">
                        <span>{region.toUpperCase()}</span>
                        {e8Winner && <span className="text-[10px] text-yellow-400 font-bold">→ {e8Winner}</span>}
                      </div>
                      <div className="flex gap-1 text-[9px] font-mono">
                        {/* R64 */}
                        <div className="flex flex-col gap-0.5 shrink-0">
                          <div className="text-[7px] text-muted-foreground text-center mb-0.5 tracking-wide">R64</div>
                          {SEED_MATCHUPS.map(([a, b], idx) => (
                            <div key={idx} className="mb-px">
                              <BracketSlot name={seeds[a]} seed={a + 1} isWinner={r64Winners[idx] === seeds[a]} champPct={tr?.[seeds[a]]?.champPct} />
                              <BracketSlot name={seeds[b]} seed={b + 1} isWinner={r64Winners[idx] === seeds[b]} champPct={tr?.[seeds[b]]?.champPct} />
                            </div>
                          ))}
                        </div>
                        {/* R32 */}
                        <div className="flex flex-col justify-around shrink-0">
                          <div className="text-[7px] text-muted-foreground text-center mb-0.5 tracking-wide">R32</div>
                          {[0, 1, 2, 3].map(idx => (
                            <div key={idx} className="mb-1">
                              <BracketSlot name={r64Winners[idx * 2]} isWinner={r32Winners[idx] === r64Winners[idx * 2]} compact />
                              <BracketSlot name={r64Winners[idx * 2 + 1]} isWinner={r32Winners[idx] === r64Winners[idx * 2 + 1]} compact />
                            </div>
                          ))}
                        </div>
                        {/* S16 */}
                        <div className="flex flex-col justify-around shrink-0">
                          <div className="text-[7px] text-muted-foreground text-center mb-0.5 tracking-wide">S16</div>
                          {[0, 1].map(idx => (
                            <div key={idx} className="mb-2">
                              <BracketSlot name={r32Winners[idx * 2]} isWinner={s16Winners[idx] === r32Winners[idx * 2]} compact />
                              <BracketSlot name={r32Winners[idx * 2 + 1]} isWinner={s16Winners[idx] === r32Winners[idx * 2 + 1]} compact />
                            </div>
                          ))}
                        </div>
                        {/* E8 */}
                        <div className="flex flex-col justify-center shrink-0">
                          <div className="text-[7px] text-muted-foreground text-center mb-0.5 tracking-wide">E8</div>
                          <BracketSlot name={s16Winners[0]} isWinner={e8Winner === s16Winners[0]} compact />
                          <BracketSlot name={s16Winners[1]} isWinner={e8Winner === s16Winners[1]} compact />
                        </div>
                      </div>
                    </NCAABCard>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Rankings View */}
      {view === "rankings" && (
        <div>
          {!tourneyResults ? (
            <div className="text-center py-10 text-muted-foreground">
              <div className="text-4xl mb-3">📊</div>
              <div className="font-mono text-[13px]">Run tournament simulation to see rankings</div>
              <button onClick={() => setView("setup")} className="mt-3 px-6 py-2.5 bg-card border border-border rounded-xl font-mono text-xs cursor-pointer text-foreground">Go to Setup</button>
            </div>
          ) : (
            <NCAABCard className="p-0 overflow-hidden">
              <div className="p-4 border-b border-border">
                <div className="font-mono text-[13px] font-bold text-accent tracking-widest">TOURNAMENT PROBABILITIES</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">{tourneySims.toLocaleString()} simulations</div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full font-mono text-[11px]">
                  <thead>
                    <tr className="border-b border-border">
                      {["#", "TEAM", "R32", "S16", "E8", "F4", "FINAL", "🏆"].map(h => (
                        <th key={h} className={`py-2.5 px-3 text-muted-foreground font-semibold text-[10px] tracking-wide ${h === "TEAM" ? "text-left" : "text-center"}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(tourneyResults)
                      .sort((a, b) => b[1].champPct - a[1].champPct)
                      .map(([team, data], idx) => (
                        <tr key={team} className={`border-b border-border/20 ${idx < 3 ? "bg-accent/5" : idx % 2 === 0 ? "" : "bg-muted/20"}`}>
                          <td className={`py-2 px-3 text-center ${idx < 3 ? "text-accent font-bold" : "text-muted-foreground"}`}>{idx + 1}</td>
                          <td className={`py-2 px-3 font-bold ${idx === 0 ? "text-yellow-400" : idx < 3 ? "text-accent" : "text-foreground"}`}>
                            {idx === 0 ? "🏆 " : ""}{team}
                          </td>
                          {[data.r32Pct, data.s16Pct, data.e8Pct, data.f4Pct, data.titlePct, data.champPct].map((p, i) => (
                            <td key={i} className="py-2 px-3 text-center">
                              <div className={`${p > 0.5 ? "text-accent font-bold" : p > 0.2 ? "text-foreground" : "text-muted-foreground"}`}>
                                {(p * 100).toFixed(1)}%
                              </div>
                              <ProbBar pct={p} color={i === 5 ? "bg-yellow-400" : i >= 4 ? "bg-accent" : "bg-primary"} />
                            </td>
                          ))}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </NCAABCard>
          )}
        </div>
      )}
    </div>
  );
}
