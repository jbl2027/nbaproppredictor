import { useState, useCallback, useMemo } from "react";
import { NCAABCard, BracketSlot, ProbBar, SimCountPicker, ProgressBar } from "@/components/ncaab/shared";
import {
  R32_SLOT_LABELS,
  DEFAULT_BRACKET_TEAMS,
  runBracketSimChunk,
  generateOptimalBracket,
  type SimCounts,
  type BracketProbabilities,
  type OptimalBracket,
  type BracketMatchup,
} from "@/lib/worldcup/bracket";
import type { TeamRating, ModelConstants } from "@/lib/worldcup/types";

interface Props {
  ratings: Record<string, TeamRating>;
  consts: ModelConstants;
}

// The 16 Round-of-32 matchups, expressed as pairs of slot indices.
const MATCHUPS: [number, number][] = [
  [0, 1], [2, 3], [4, 5], [6, 7], [8, 9], [10, 11], [12, 13], [14, 15],     // top half
  [16, 17], [18, 19], [20, 21], [22, 23], [24, 25], [26, 27], [28, 29], [30, 31], // bottom half
];

function MatchColumn({ matchups }: { matchups: BracketMatchup[] }) {
  return (
    <div className="flex flex-col justify-around gap-2 shrink-0">
      {matchups.map((m, i) => (
        <div key={i}>
          <BracketSlot name={m.t1} isWinner={m.winner === m.t1} compact />
          <BracketSlot name={m.t2} isWinner={m.winner === m.t2} compact />
          {m.pct > 0 && m.pct < 1 && (
            <div className="text-[6px] text-muted-foreground text-center">{(m.pct * 100).toFixed(0)}%</div>
          )}
        </div>
      ))}
    </div>
  );
}

export function BracketSimulator({ ratings, consts }: Props) {
  const availableTeams = useMemo(() => Object.keys(ratings).sort(), [ratings]);

  const [teams, setTeams] = useState<string[]>(() =>
    DEFAULT_BRACKET_TEAMS.map((t) => (t && ratings[t] ? t : "")),
  );
  const [sims, setSims] = useState(5000);
  const [results, setResults] = useState<Record<string, BracketProbabilities> | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [optimal, setOptimal] = useState<OptimalBracket | null>(null);
  const [optimalRunning, setOptimalRunning] = useState(false);
  const [view, setView] = useState<"setup" | "bracket" | "rankings">("setup");

  const updateTeam = (slot: number, team: string) => {
    setTeams((prev) => {
      const next = [...prev];
      next[slot] = team;
      return next;
    });
    setResults(null);
    setOptimal(null);
  };

  const allFilled = teams.every((t) => t !== "");

  const runSim = useCallback(() => {
    if (!allFilled) return;
    setRunning(true);
    setProgress(0);
    setResults(null);

    const counts: Record<string, SimCounts> = {};
    teams.forEach((t) => { counts[t] = { r16: 0, qf: 0, sf: 0, final: 0, champ: 0 }; });

    const chunkSize = 250;
    const total = sims;
    let done = 0;

    const runChunk = () => {
      const end = Math.min(done + chunkSize, total);
      runBracketSimChunk(teams, ratings, counts, done, end);
      done = end;
      setProgress(done / total);
      if (done < total) {
        setTimeout(runChunk, 0);
      } else {
        const res: Record<string, BracketProbabilities> = {};
        teams.forEach((t) => {
          const c = counts[t];
          res[t] = {
            r16Pct: c.r16 / total,
            qfPct: c.qf / total,
            sfPct: c.sf / total,
            finalPct: c.final / total,
            champPct: c.champ / total,
          };
        });
        setResults(res);
        setRunning(false);
      }
    };
    setTimeout(runChunk, 50);
  }, [teams, sims, allFilled, ratings]);

  const runOptimal = useCallback(() => {
    if (!allFilled) return;
    setOptimalRunning(true);
    setTimeout(() => {
      const res = generateOptimalBracket(teams, ratings, consts);
      setOptimal(res);
      setOptimalRunning(false);
      setView("bracket");
    }, 50);
  }, [teams, ratings, consts, allFilled]);

  if (availableTeams.length === 0) {
    return (
      <div className="text-center py-16 text-muted-foreground">
        <div className="text-4xl mb-4">⚽</div>
        <div className="font-mono text-sm">Upload team ratings in the Admin tab first</div>
      </div>
    );
  }

  return (
    <div>
      {/* Sub-nav */}
      <div className="flex gap-1 bg-card border border-border rounded-xl p-1 mb-6 w-fit">
        {(["setup", "bracket", "rankings"] as const).map((tab) => (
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
            {[
              { title: "TOP HALF", matchups: MATCHUPS.slice(0, 8) },
              { title: "BOTTOM HALF", matchups: MATCHUPS.slice(8, 16) },
            ].map((half) => (
              <NCAABCard key={half.title} className="p-4">
                <div className="font-mono text-[13px] font-bold text-accent mb-3 tracking-wide">{half.title}</div>
                <div className="flex flex-col gap-3">
                  {half.matchups.map(([a, b], mi) => (
                    <div key={mi} className="flex flex-col gap-1.5">
                      {[a, b].map((slot) => (
                        <div key={slot} className="flex items-center gap-1.5">
                          <span className="font-mono text-[9px] text-muted-foreground w-[88px] text-right shrink-0 truncate">{R32_SLOT_LABELS[slot]}</span>
                          <select
                            value={teams[slot]}
                            onChange={(e) => updateTeam(slot, e.target.value)}
                            className="flex-1 min-w-0 bg-card border border-border rounded-lg px-1.5 py-1 font-mono text-[11px] text-foreground outline-none focus:border-primary"
                          >
                            <option value="">Select team...</option>
                            {availableTeams.map((t) => <option key={t} value={t}>{t}</option>)}
                          </select>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </NCAABCard>
            ))}
          </div>

          {!allFilled && (
            <div className="text-center font-mono text-[11px] text-yellow-400 mb-4">
              Fill all 32 Round of 32 slots to simulate
            </div>
          )}

          <SimCountPicker value={sims} onChange={setSims} counts={[1000, 5000, 10000]} />

          <div className="flex gap-3 justify-center mb-6">
            <button
              onClick={runSim}
              disabled={running || !allFilled}
              className="px-9 py-3.5 rounded-xl font-mono text-sm font-extrabold bg-gradient-to-br from-accent to-primary text-primary-foreground shadow-lg hover:-translate-y-0.5 transition-all disabled:opacity-50"
            >
              {running ? `SIMULATING... ${(progress * 100).toFixed(0)}%` : "SIMULATE TOURNAMENT"}
            </button>
            <button
              onClick={runOptimal}
              disabled={optimalRunning || running || !allFilled}
              className="px-9 py-3.5 rounded-xl font-mono text-sm font-extrabold border border-yellow-500 bg-yellow-500/10 text-yellow-400 hover:-translate-y-0.5 transition-all disabled:opacity-50"
            >
              {optimalRunning ? "GENERATING..." : "🏆 OPTIMAL BRACKET"}
            </button>
          </div>

          {running && <ProgressBar progress={progress} />}
        </div>
      )}

      {/* Bracket View */}
      {view === "bracket" && (
        <div>
          {!optimal ? (
            <div className="text-center py-10 text-muted-foreground">
              <div className="text-4xl mb-3">🏆</div>
              <div className="font-mono text-[13px]">Run "Optimal Bracket" first to see the visual bracket</div>
              <button onClick={() => setView("setup")} className="mt-3 px-6 py-2.5 bg-card border border-border rounded-xl font-mono text-xs cursor-pointer text-foreground">Go to Setup</button>
            </div>
          ) : (
            <div>
              {/* Champion */}
              <div className="text-center mb-6">
                <div className="text-[10px] text-muted-foreground font-mono tracking-widest mb-1.5">PREDICTED CHAMPION</div>
                <div className="inline-block px-8 py-3 rounded-xl bg-yellow-500/10 border-2 border-yellow-500">
                  <span className="text-2xl font-extrabold font-mono text-yellow-400">🏆 {optimal.champion}</span>
                </div>
                <div className="font-mono text-xs text-muted-foreground mt-2">
                  Final: {optimal.finalTwo[0]} vs {optimal.finalTwo[1]}
                </div>
              </div>

              {/* Semifinalists */}
              <div className="mb-6">
                <div className="text-[10px] text-muted-foreground font-mono tracking-widest text-center mb-2.5">SEMIFINALISTS</div>
                <div className="flex justify-center gap-2 flex-wrap">
                  {optimal.semifinalists.map((t, i) => (
                    <div key={i} className={`px-4 py-2 rounded-lg font-mono text-xs font-bold border ${
                      t === optimal.champion ? "bg-yellow-500/10 border-yellow-500 text-yellow-400" : "bg-accent/10 border-accent text-accent"
                    }`}>{t || "TBD"}</div>
                  ))}
                </div>
              </div>

              {/* Visual bracket: left half feeds right, right half feeds left, final in the middle */}
              <NCAABCard className="p-4 overflow-x-auto">
                <div className="flex justify-center items-stretch gap-2 text-[9px] font-mono min-w-fit">
                  {/* Left half */}
                  <MatchColumn matchups={optimal.r32.slice(0, 8)} />
                  <MatchColumn matchups={optimal.r16.slice(0, 4)} />
                  <MatchColumn matchups={optimal.qf.slice(0, 2)} />
                  <MatchColumn matchups={optimal.sf.slice(0, 1)} />

                  {/* Final / champion center */}
                  <div className="flex flex-col justify-center items-center gap-1 px-2 shrink-0">
                    <div className="text-[7px] text-muted-foreground tracking-wide mb-1">FINAL</div>
                    <BracketSlot name={optimal.final.t1} isWinner={optimal.final.winner === optimal.final.t1} compact />
                    <BracketSlot name={optimal.final.t2} isWinner={optimal.final.winner === optimal.final.t2} compact />
                    {optimal.final.pct > 0 && (
                      <div className="text-[6px] text-muted-foreground">{(optimal.final.pct * 100).toFixed(0)}%</div>
                    )}
                    <div className="text-base mt-1">🏆</div>
                    <div className="text-[9px] font-bold text-yellow-400 text-center max-w-[70px] truncate">{optimal.champion}</div>
                  </div>

                  {/* Right half */}
                  <MatchColumn matchups={optimal.sf.slice(1, 2)} />
                  <MatchColumn matchups={optimal.qf.slice(2, 4)} />
                  <MatchColumn matchups={optimal.r16.slice(4, 8)} />
                  <MatchColumn matchups={optimal.r32.slice(8, 16)} />
                </div>
              </NCAABCard>
            </div>
          )}
        </div>
      )}

      {/* Rankings View */}
      {view === "rankings" && (
        <div>
          {!results ? (
            <div className="text-center py-10 text-muted-foreground">
              <div className="text-4xl mb-3">📊</div>
              <div className="font-mono text-[13px]">Run tournament simulation to see rankings</div>
              <button onClick={() => setView("setup")} className="mt-3 px-6 py-2.5 bg-card border border-border rounded-xl font-mono text-xs cursor-pointer text-foreground">Go to Setup</button>
            </div>
          ) : (
            <NCAABCard className="p-0 overflow-hidden">
              <div className="p-4 border-b border-border">
                <div className="font-mono text-[13px] font-bold text-accent tracking-widest">TOURNAMENT PROBABILITIES</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">{sims.toLocaleString()} simulations</div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full font-mono text-[11px]">
                  <thead>
                    <tr className="border-b border-border">
                      {["#", "TEAM", "R16", "QF", "SF", "FINAL", "🏆"].map((h) => (
                        <th key={h} className={`py-2.5 px-3 text-muted-foreground font-semibold text-[10px] tracking-wide ${h === "TEAM" ? "text-left" : "text-center"}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(results)
                      .sort((a, b) => b[1].champPct - a[1].champPct)
                      .map(([team, data], idx) => (
                        <tr key={team} className={`border-b border-border/20 ${idx < 3 ? "bg-accent/5" : idx % 2 === 0 ? "" : "bg-muted/20"}`}>
                          <td className={`py-2 px-3 text-center ${idx < 3 ? "text-accent font-bold" : "text-muted-foreground"}`}>{idx + 1}</td>
                          <td className={`py-2 px-3 font-bold ${idx === 0 ? "text-yellow-400" : idx < 3 ? "text-accent" : "text-foreground"}`}>
                            {idx === 0 ? "🏆 " : ""}{team}
                          </td>
                          {[data.r16Pct, data.qfPct, data.sfPct, data.finalPct, data.champPct].map((p, i) => (
                            <td key={i} className="py-2 px-3 text-center">
                              <div className={`${p > 0.5 ? "text-accent font-bold" : p > 0.2 ? "text-foreground" : "text-muted-foreground"}`}>
                                {(p * 100).toFixed(1)}%
                              </div>
                              <ProbBar pct={p} color={i === 4 ? "bg-yellow-400" : i >= 3 ? "bg-accent" : "bg-primary"} />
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
