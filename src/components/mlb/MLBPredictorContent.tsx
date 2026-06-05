import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useMLBPitcherData, useMLBTeamBatting, useMLBGameLogs } from "@/hooks/useMLBData";
import { useMLBLineupData, type MLBLineupDataMap } from "@/hooks/useMLBLineupData";
import { useSubscription } from "@/hooks/useSubscription";
import { useMLBSimulationUsage } from "@/hooks/useMLBSimulationUsage";
import { MLB_FREE_DAILY_SIMS } from "@/lib/subscription";
import { buildPrediction } from "@/lib/mlb/simulation";
import { TEAMS, TEAM_NAMES, normalizeTeam } from "@/lib/mlb/constants";
import type { MLBPrediction, GameLog } from "@/lib/mlb/types";

function getLineupInputForMatchup(
  lineupData: MLBLineupDataMap | null | undefined,
  pitcherTeam: string,
  oppTeam: string,
) {
  if (!lineupData) return null;
  const gameEntry = Object.values(lineupData).find(g =>
    (g.homeTeam === pitcherTeam && g.awayTeam === oppTeam) ||
    (g.homeTeam === oppTeam && g.awayTeam === pitcherTeam)
  );
  if (!gameEntry) return null;
  const pitcherIsHome = gameEntry.homeTeam === pitcherTeam;
  const opposingLineup = pitcherIsHome ? gameEntry.awayLineup : gameEntry.homeLineup;
  const splits = pitcherIsHome ? gameEntry.homePitcherSplits : gameEntry.awayPitcherSplits;
  if (!opposingLineup && !splits) return null;
  return {
    lineupKRate: opposingLineup?.lineupKRate ?? null,
    pitcherSplits: splits ?? null,
    leftyCount: opposingLineup?.leftyCount ?? 0,
    rightyCount: opposingLineup?.rightyCount ?? 0,
  };
}

function DistChart({ dist, color }: { dist: { k: number; prob: number }[]; color: string }) {
  const maxProb = Math.max(...dist.map(d => d.prob));
  return (
    <div className="flex items-end gap-0.5 h-20 px-1">
      {dist.filter(d => d.k <= 14).map(d => {
        const h = maxProb > 0 ? (d.prob / maxProb) * 70 : 0;
        return (
          <div key={d.k} className="flex flex-col items-center flex-1">
            <span className="text-[9px] text-text3 mb-0.5">
              {d.prob > 0.02 ? `${(d.prob * 100).toFixed(0)}%` : ""}
            </span>
            <div style={{ height: h, background: color }} className="w-full rounded-t min-h-[2px] transition-all" />
            <span className="text-[9px] text-text3 mt-0.5">{d.k}</span>
          </div>
        );
      })}
    </div>
  );
}

type StatView = "both" | "k" | "h";

function PredictionCard({ pred, gameLogs, statView }: { pred: MLBPrediction; gameLogs: GameLog[] | null; statView: StatView }) {
  const [showLogs, setShowLogs] = useState(false);
  const pitcherLogs = useMemo(() =>
    gameLogs ? gameLogs.filter(g => g.name === pred.pitcher && g.isStart).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 10) : [],
    [gameLogs, pred.pitcher]
  );

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="p-5 flex justify-between items-center border-b border-border bg-secondary/30">
        <div>
          <div className="font-mono font-bold text-lg text-foreground">{pred.pitcher}</div>
          <div className="text-text3 text-sm mt-0.5">{pred.pitcherTeam} vs {pred.oppTeam}</div>
        </div>
        <div className="flex gap-6 items-center">
          <div className="text-center">
            <div className="text-2xl font-black font-mono text-primary">{pred.expectedK.toFixed(1)}</div>
            <div className="text-[10px] text-text3 uppercase">K's</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-black font-mono text-accent">{pred.expectedH.toFixed(1)}</div>
            <div className="text-[10px] text-text3 uppercase">Hits</div>
          </div>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-4 border-b border-border">
        {[
          { label: "Pitcher K%", val: `${(pred.pitcherK * 100).toFixed(1)}%` },
          { label: pred.teamKSource === "lineup" ? "Lineup K%" : "Team K%", val: `${(pred.teamK * 100).toFixed(1)}%` },
          { label: "Est BF", val: pred.estBF.toFixed(0) },
          { label: "Pitcher H/BF", val: `${(pred.pitcherH * 100).toFixed(1)}%` },
        ].map(s => (
          <div key={s.label} className="p-3 text-center border-r border-border last:border-r-0">
            <div className="font-mono font-bold text-foreground text-sm">{s.val}</div>
            <div className="text-[9px] text-text3 uppercase tracking-wide">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Platoon splits row — K's */}
      {pred.platoonUsed && pred.vsLeftK != null && pred.vsRightK != null && (
        <div className="grid grid-cols-4 border-b border-border bg-secondary/20">
          {[
            { label: "vs LHB K%", val: `${(pred.vsLeftK * 100).toFixed(1)}%` },
            { label: "vs RHB K%", val: `${(pred.vsRightK * 100).toFixed(1)}%` },
            { label: "Lineup L/R", val: `${pred.leftyCount ?? 0}L / ${pred.rightyCount ?? 0}R` },
            { label: "Data Source", val: pred.teamKSource === "lineup" ? "✓ Lineup" : pred.teamKSource === "team" ? "Team Avg" : "League Avg" },
          ].map(s => (
            <div key={s.label} className="p-3 text-center border-r border-border last:border-r-0">
              <div className="font-mono font-bold text-foreground text-sm">{s.val}</div>
              <div className="text-[9px] text-text3 uppercase tracking-wide">{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Platoon splits row — Hits */}
      {pred.platoonUsed && pred.vsLeftH != null && pred.vsRightH != null && (
        <div className="grid grid-cols-4 border-b border-border bg-secondary/10">
          {[
            { label: "vs LHB H%", val: `${(pred.vsLeftH * 100).toFixed(1)}%` },
            { label: "vs RHB H%", val: `${(pred.vsRightH * 100).toFixed(1)}%` },
            { label: "Lineup L/R", val: `${pred.leftyCount ?? 0}L / ${pred.rightyCount ?? 0}R` },
            { label: "Platoon Adj", val: "Active" },
          ].map(s => (
            <div key={s.label} className="p-3 text-center border-r border-border last:border-r-0">
              <div className="font-mono font-bold text-foreground text-sm">{s.val}</div>
              <div className="text-[9px] text-text3 uppercase tracking-wide">{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Game Log toggle */}
      {pitcherLogs.length > 0 && (
        <div className="border-b border-border">
          <button
            onClick={() => setShowLogs(!showLogs)}
            className="w-full px-5 py-3 bg-transparent border-none text-left cursor-pointer text-sm font-mono text-primary flex items-center justify-between"
          >
            <span>{showLogs ? "▾" : "▸"} Game Log ({pitcherLogs.length} starts)</span>
            <span className="text-text3 text-xs">{showLogs ? "hide" : "show"}</span>
          </button>
          {showLogs && (
            <div className="px-5 pb-4 overflow-x-auto">
              <table className="w-full text-xs font-mono">
                <thead>
                  <tr className="border-b border-border">
                    {["Date", "vs", "IP", "K", "H", "BB", "ER", "BF", "Pit"].map(h => (
                      <th key={h} className="text-text3 font-medium pb-2 px-1.5 text-left">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pitcherLogs.map((g, i) => (
                    <tr key={i} className="border-b border-border/40">
                      <td className="py-1.5 px-1.5 text-text3">{g.date}</td>
                      <td className="py-1.5 px-1.5 text-foreground">{normalizeTeam(g.opponent) || g.opponent}</td>
                      <td className="py-1.5 px-1.5">{g.ipDisplay || g.ip}</td>
                      <td className={`py-1.5 px-1.5 font-bold ${g.so >= 8 ? "text-nba-green" : g.so >= 6 ? "text-nba-yellow" : ""}`}>{g.so}</td>
                      <td className={`py-1.5 px-1.5 font-bold ${g.hits >= 8 ? "text-nba-red" : g.hits <= 2 ? "text-nba-green" : ""}`}>{g.hits}</td>
                      <td className="py-1.5 px-1.5 text-text3">{g.bb}</td>
                      <td className="py-1.5 px-1.5 text-text3">{g.er}</td>
                      <td className="py-1.5 px-1.5 text-text3">{g.bf || "-"}</td>
                      <td className="py-1.5 px-1.5 text-text3">{g.pitches || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* K Distribution */}
      {(statView === "both" || statView === "k") && (
        <div className="border-b border-border p-4">
          <div className="text-xs font-bold text-primary uppercase tracking-wider font-mono mb-2">
            Strikeouts: {pred.expectedK.toFixed(1)}
          </div>
          <DistChart dist={pred.kDist} color="hsl(var(--primary))" />
          <div className="flex flex-wrap gap-1.5 mt-3">
            {Object.entries(pred.kOverProbs).map(([line, prob]) => (
              <span key={line} className="text-[11px] font-mono bg-secondary px-2 py-1 rounded-md">
                O{line} <span className={prob > 0.55 ? "text-nba-green" : prob < 0.4 ? "text-nba-red" : "text-nba-yellow"}>{(prob * 100).toFixed(0)}%</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* H Distribution */}
      {(statView === "both" || statView === "h") && (
        <div className="p-4">
          <div className="text-xs font-bold text-accent uppercase tracking-wider font-mono mb-2">
            Hits Allowed: {pred.expectedH.toFixed(1)}
          </div>
          <DistChart dist={pred.hDist} color="hsl(var(--accent))" />
          <div className="flex flex-wrap gap-1.5 mt-3">
            {Object.entries(pred.hOverProbs).map(([line, prob]) => (
              <span key={line} className="text-[11px] font-mono bg-secondary px-2 py-1 rounded-md">
                O{line} <span className={prob > 0.55 ? "text-nba-green" : prob < 0.4 ? "text-nba-red" : "text-nba-yellow"}>{(prob * 100).toFixed(0)}%</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export interface MLBPredictorInitial {
  pitcher: string;
  pitcherTeam: string;
  oppTeam: string;
}

export default function MLBPredictorContent({ initial }: { initial?: MLBPredictorInitial | null }) {
  const navigate = useNavigate();
  const { tier } = useSubscription();
  const { remaining, increment } = useMLBSimulationUsage();
  const { data: pitcherData, isLoading: pdLoading } = useMLBPitcherData();
  const { data: teamBatting } = useMLBTeamBatting();
  const { data: gameLogs } = useMLBGameLogs();
  const { data: lineupData } = useMLBLineupData();

  const [pitcher, setPitcher] = useState(initial?.pitcher || "");
  const [pitcherTeam, setPitcherTeam] = useState(initial?.pitcherTeam || "BOS");
  const [oppTeam, setOppTeam] = useState(initial?.oppTeam || "NYY");
  const [predictions, setPredictions] = useState<MLBPrediction[]>([]);
  const [statView, setStatView] = useState<StatView>("both");
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSugg, setShowSugg] = useState(false);
  const [autoRan, setAutoRan] = useState(false);

  const pitcherNames = useMemo(() => pitcherData ? Object.keys(pitcherData).sort() : [], [pitcherData]);

  const handleChange = (v: string) => {
    setPitcher(v);
    if (v.length >= 2 && pitcherNames.length) {
      setSuggestions(pitcherNames.filter(n => n.toLowerCase().includes(v.toLowerCase())).slice(0, 8));
      setShowSugg(true);
    } else setShowSugg(false);
  };

  const handlePredict = async () => {
    setError("");
    if (!pitcher || !pitcherData) return setError("Enter a pitcher name and upload data first.");

    if (tier === 'free') {
      if (remaining <= 0) {
        navigate('/pricing');
        return;
      }
      await increment();
    }

    const lineupInput = getLineupInputForMatchup(lineupData, pitcherTeam, oppTeam);
    const pred = buildPrediction(pitcher, pitcherTeam, oppTeam, "", pitcherData, teamBatting?.kRates ?? null, teamBatting?.hRates ?? null, gameLogs, lineupInput);
    if (!pred) return setError(`"${pitcher}" not found in data.`);
    setPredictions(prev => [pred, ...prev]);
  };

  // Auto-run prediction when navigated from best bets
  useEffect(() => {
    if (initial && pitcherData && !autoRan) {
      setPitcher(initial.pitcher);
      setPitcherTeam(initial.pitcherTeam);
      setOppTeam(initial.oppTeam);
      const lineupInput = getLineupInputForMatchup(lineupData, initial.pitcherTeam, initial.oppTeam);
      const pred = buildPrediction(initial.pitcher, initial.pitcherTeam, initial.oppTeam, "", pitcherData, teamBatting?.kRates ?? null, teamBatting?.hRates ?? null, gameLogs, lineupInput);
      if (pred) {
        setPredictions([pred]);
        setAutoRan(true);
      }
    }
  }, [initial, pitcherData, teamBatting, gameLogs, lineupData, autoRan]);

  if (pdLoading) {
    return (
      <div className="text-center text-text3 py-20">
        <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin mx-auto mb-2.5" />
        Loading data...
      </div>
    );
  }

  if (!pitcherData) {
    return (
      <div className="bg-card border border-border rounded-2xl p-10 text-center">
        <p className="text-text2 mb-4">No pitcher data uploaded yet.</p>
        <p className="text-text3 text-sm">Ask admin to upload pitcher stats CSV.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {tier === 'free' && (
        <div className="text-center">
          <span className="text-xs text-text3 bg-secondary px-3 py-1 rounded-full">
            Sims remaining today: <span className="text-foreground font-medium">{remaining}</span> / {MLB_FREE_DAILY_SIMS}
          </span>
        </div>
      )}
      <div className="bg-card border border-border rounded-2xl p-7">
        <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-5">Run Prediction</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="relative sm:col-span-3">
            <label className="block text-xs font-medium text-text2 mb-1.5">Pitcher Name</label>
            <input
              value={pitcher}
              onChange={(e) => handleChange(e.target.value)}
              onFocus={() => suggestions.length && setShowSugg(true)}
              onBlur={() => setTimeout(() => setShowSugg(false), 200)}
              placeholder="Start typing..."
              className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 font-mono"
            />
            {showSugg && suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 z-50 bg-card border border-border rounded-xl max-h-48 overflow-y-auto mt-1 shadow-lg">
                {suggestions.map(s => (
                  <div
                    key={s}
                    onClick={() => { setPitcher(s); setShowSugg(false); }}
                    className="px-4 py-2.5 cursor-pointer text-sm font-mono text-foreground hover:bg-secondary border-b border-border/40 last:border-0"
                  >{s}</div>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-text2 mb-1.5">Pitcher Team</label>
            <select value={pitcherTeam} onChange={(e) => setPitcherTeam(e.target.value)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10">
              {TEAMS.map(t => <option key={t} value={t}>{t} — {TEAM_NAMES[t]}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-text2 mb-1.5">Opponent</label>
            <select value={oppTeam} onChange={(e) => setOppTeam(e.target.value)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10">
              {TEAMS.map(t => <option key={t} value={t}>{t} — {TEAM_NAMES[t]}</option>)}
            </select>
          </div>
        </div>
        <button
          onClick={handlePredict}
          disabled={!pitcher || !pitcherData}
          className="w-full mt-4 py-3.5 border-none rounded-xl text-base font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(24,90%,42%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)] disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none"
        >
          Generate Prediction
        </button>
        {error && (
          <div className="bg-nba-red/10 border border-nba-red/20 rounded-[10px] px-4 py-3.5 text-nba-red text-sm mt-3">{error}</div>
        )}
      </div>

      {predictions.length > 0 && (
        <div className="flex justify-center gap-1">
          <div className="flex gap-1 bg-card border border-border rounded-xl p-1">
            {([
              { id: "both", label: "Both" },
              { id: "k", label: "Strikeouts" },
              { id: "h", label: "Hits Allowed" },
            ] as const).map(o => (
              <button
                key={o.id}
                onClick={() => setStatView(o.id)}
                className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-all border-none cursor-pointer ${
                  statView === o.id ? "bg-primary text-primary-foreground" : "text-text2 hover:text-foreground bg-transparent"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {predictions.map((p, i) => (
        <PredictionCard key={`${p.pitcher}-${i}`} pred={p} gameLogs={gameLogs} statView={statView} />
      ))}
    </div>
  );
}
