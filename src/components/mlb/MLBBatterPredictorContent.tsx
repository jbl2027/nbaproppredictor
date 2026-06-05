import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useMLBBatterData } from "@/hooks/useMLBBatterData";
import { useMLBPitcherData, useMLBGameLogs } from "@/hooks/useMLBData";
import { useMLBLineupData } from "@/hooks/useMLBLineupData";
import { useMLBBatterGameLogs } from "@/hooks/useMLBBatterGameLogs";
import { useSubscription } from "@/hooks/useSubscription";
import { useMLBSimulationUsage } from "@/hooks/useMLBSimulationUsage";
import { MLB_FREE_DAILY_SIMS } from "@/lib/subscription";
import { simulateBatterProp, getPitcherRateForBatterProp, getPitcherSplitRateForBatterProp } from "@/lib/mlb/batterSimulation";
import { TEAMS, TEAM_NAMES, DEFAULT_PARK_FACTORS, DEFAULT_HIT_PARK_FACTORS, DEFAULT_K_PARK_FACTORS } from "@/lib/mlb/constants";
import { BATTER_STAT_LABELS, type BatterStatType, type BatterSimulationResult } from "@/lib/mlb/batterTypes";
import { BatterPredictionCard } from "./BatterPredictionCard";

export interface MLBBatterPredictorInitial {
  batterName: string;
  batterTeam: string;
  oppTeam: string;
  stat: BatterStatType;
  line: number;
}

export default function MLBBatterPredictorContent({ initial }: { initial?: MLBBatterPredictorInitial | null }) {
  const navigate = useNavigate();
  const { tier } = useSubscription();
  const { remaining, increment } = useMLBSimulationUsage();
  const { data: batterData, isLoading: bdLoading } = useMLBBatterData();
  const { data: pitcherData } = useMLBPitcherData();
  const { data: gameLogs } = useMLBGameLogs();
  const { data: lineupData } = useMLBLineupData();
  const { data: batterGameLogs } = useMLBBatterGameLogs();

  const [batterName, setBatterName] = useState(initial?.batterName || "");
  const [batterTeam, setBatterTeam] = useState(initial?.batterTeam || "NYY");
  const [oppTeam, setOppTeam] = useState(initial?.oppTeam || "BOS");
  const [stat, setStat] = useState<BatterStatType>(initial?.stat || "batter_hits");
  const [line, setLine] = useState<string>(initial?.line?.toString() || "1.5");
  const [lineupSlotInput, setLineupSlotInput] = useState<string>("");
  const [results, setResults] = useState<BatterSimulationResult[]>([]);
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSugg, setShowSugg] = useState(false);
  const [autoRan, setAutoRan] = useState(false);

  const batterNames = useMemo(() => batterData ? Object.keys(batterData).sort() : [], [batterData]);

  const handleChange = (v: string) => {
    setBatterName(v);
    if (v.length >= 2 && batterNames.length) {
      setSuggestions(batterNames.filter(n => n.toLowerCase().includes(v.toLowerCase())).slice(0, 8));
      setShowSugg(true);
    } else setShowSugg(false);
  };

  const runSim = (overrideName?: string, overrideTeam?: string, overrideOpp?: string, overrideStat?: BatterStatType, overrideLine?: number) => {
    setError("");
    const useName = overrideName ?? batterName;
    const useTeam = overrideTeam ?? batterTeam;
    const useOpp = overrideOpp ?? oppTeam;
    const useStat = overrideStat ?? stat;
    const useLine = overrideLine ?? parseFloat(line);

    if (!useName || !batterData) return setError("Enter a batter name and wait for data to load.");
    const batter = batterData[useName];
    if (!batter) return setError(`"${useName}" not found in batter data.`);
    if (isNaN(useLine)) return setError("Enter a valid line.");

    // Try to auto-detect lineup slot + opposing pitcher
    let lineupSlot: number | null = lineupSlotInput ? parseInt(lineupSlotInput) : null;
    let oppPitcher: string | null = null;
    let oppPitcherRate: number | null = null;
    let oppPitcherHand: "L" | "R" | null = null;
    let oppPitcherSplits: any | null = null;
    let gameHomeTeam = useTeam; // fallback: park assumes batter team is home

    if (lineupData) {
      const game = Object.values(lineupData).find(g =>
        (g.homeTeam === useTeam && g.awayTeam === useOpp) ||
        (g.homeTeam === useOpp && g.awayTeam === useTeam),
      );
      if (game) {
        const isHome = game.homeTeam === useTeam;
        gameHomeTeam = game.homeTeam;
        oppPitcher = isHome ? game.awayPitcher : game.homePitcher;
        oppPitcherHand = isHome
          ? (game.awayPitcherHand || null)
          : (game.homePitcherHand || null);
        oppPitcherSplits = isHome ? game.awayPitcherSplits : game.homePitcherSplits;
        if (lineupSlot == null) {
          const lineup = isHome ? game.homeLineup : game.awayLineup;
          if (lineup?.batters?.length) {
            const targetLower = useName.toLowerCase();
            const targetLast = useName.split(" ").pop()?.toLowerCase() || "";
            const targetFirst = useName.split(" ")[0]?.toLowerCase() || "";

            let idx = lineup.batters.findIndex(b => b.name.toLowerCase() === targetLower);

            if (idx < 0 && targetLast.length > 2) {
              const matches = lineup.batters
                .map((b, i) => ({ b, i }))
                .filter(({ b }) => {
                  const bLast = b.name.split(" ").pop()?.toLowerCase() || "";
                  const bFirst = b.name.split(" ")[0]?.toLowerCase() || "";
                  return bLast === targetLast && bFirst[0] === targetFirst[0];
                });
              if (matches.length === 1) idx = matches[0].i;
            }

            if (idx < 0 && targetLast.length > 3) {
              const matches = lineup.batters
                .map((b, i) => ({ b, i }))
                .filter(({ b }) => b.name.split(" ").pop()?.toLowerCase() === targetLast);
              if (matches.length === 1) idx = matches[0].i;
            }

            if (idx >= 0) lineupSlot = idx + 1;
          }
        }
        // Fallback: assume RHP when handedness unknown (~70% of MLB pitchers)
        if (!oppPitcherHand && oppPitcher) oppPitcherHand = "R";
        if (oppPitcher) {
          oppPitcherRate = getPitcherSplitRateForBatterProp(useStat, oppPitcherSplits, batter.batSide, oppPitcherHand);
        }
        if (oppPitcherRate == null && oppPitcher && pitcherData) {
          oppPitcherRate = getPitcherRateForBatterProp(useStat, pitcherData, oppPitcher, gameLogs);
        }
      }
    }

    const parkFactor = useStat === "batter_strikeouts"
      ? (DEFAULT_K_PARK_FACTORS[gameHomeTeam] || 100)
      : (DEFAULT_HIT_PARK_FACTORS[gameHomeTeam] || 100);

    try {
      const sim = simulateBatterProp({
        batter,
        stat: useStat,
        line: useLine,
        lineupSlot,
        oppPitcherHand,
        oppPitcherRateAllowed: oppPitcherRate,
        parkFactor,
      });
      sim.oppTeam = useOpp;
      sim.oppPitcher = oppPitcher;
      setResults(prev => [sim, ...prev]);
    } catch (e: any) {
      setError(e.message || "Simulation failed");
    }
  };

  const handleRunClick = async () => {
    setError("");
    if (!batterName || !batterData) return setError("Enter a batter name and wait for data to load.");
    if (tier === 'free') {
      if (remaining <= 0) {
        navigate('/pricing');
        return;
      }
      await increment();
    }
    runSim();
  };



  useEffect(() => {
    if (initial && batterData && !autoRan) {
      setBatterName(initial.batterName);
      setBatterTeam(initial.batterTeam);
      setOppTeam(initial.oppTeam);
      setStat(initial.stat);
      setLine(initial.line.toString());
      runSim(initial.batterName, initial.batterTeam, initial.oppTeam, initial.stat, initial.line);
      setAutoRan(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial, batterData, autoRan]);

  if (bdLoading) {
    return (
      <div className="text-center text-text3 py-20">
        <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin mx-auto mb-2.5" />
        Loading batter data...
      </div>
    );
  }

  if (!batterData) {
    return (
      <div className="bg-card border border-border rounded-2xl p-10 text-center">
        <p className="text-text2 mb-4">No batter data available yet.</p>
        <p className="text-text3 text-sm">Ask admin to run "Fetch Batter Stats" in the admin panel.</p>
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
        <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-5">Run Batter Simulation</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="relative sm:col-span-2">
            <label className="block text-xs font-medium text-text2 mb-1.5">Batter Name</label>
            <input
              value={batterName}
              onChange={(e) => handleChange(e.target.value)}
              onFocus={() => suggestions.length && setShowSugg(true)}
              onBlur={() => setTimeout(() => setShowSugg(false), 200)}
              placeholder="Start typing..."
              className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-accent focus:ring-[3px] focus:ring-accent/10 font-mono"
            />
            {showSugg && suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 z-50 bg-card border border-border rounded-xl max-h-48 overflow-y-auto mt-1 shadow-lg">
                {suggestions.map(s => (
                  <div
                    key={s}
                    onClick={() => { setBatterName(s); setShowSugg(false); }}
                    className="px-4 py-2.5 cursor-pointer text-sm font-mono text-foreground hover:bg-secondary border-b border-border/40 last:border-0"
                  >{s}</div>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-text2 mb-1.5">Batter Team</label>
            <select value={batterTeam} onChange={(e) => setBatterTeam(e.target.value)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none cursor-pointer appearance-none">
              {TEAMS.map(t => <option key={t} value={t}>{t} — {TEAM_NAMES[t]}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-text2 mb-1.5">Opponent</label>
            <select value={oppTeam} onChange={(e) => setOppTeam(e.target.value)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none cursor-pointer appearance-none">
              {TEAMS.map(t => <option key={t} value={t}>{t} — {TEAM_NAMES[t]}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-text2 mb-1.5">Stat Type</label>
            <select value={stat} onChange={(e) => setStat(e.target.value as BatterStatType)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none cursor-pointer appearance-none">
              {(Object.keys(BATTER_STAT_LABELS) as BatterStatType[]).map(k => (
                <option key={k} value={k}>{BATTER_STAT_LABELS[k]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-text2 mb-1.5">Line</label>
            <input
              type="number"
              step="0.5"
              value={line}
              onChange={(e) => setLine(e.target.value)}
              className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text2 mb-1.5">Lineup Slot (optional, 1-9)</label>
            <input
              type="number"
              min="1"
              max="9"
              value={lineupSlotInput}
              onChange={(e) => setLineupSlotInput(e.target.value)}
              placeholder="Auto-detect"
              className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none font-mono"
            />
          </div>
        </div>
        <button
          onClick={handleRunClick}
          disabled={!batterName}
          className="w-full mt-4 py-3.5 border-none rounded-xl text-base font-semibold cursor-pointer bg-gradient-to-br from-accent to-[hsl(var(--accent)/0.7)] text-accent-foreground tracking-wide transition-all hover:-translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Run Simulation
        </button>
        {error && (
          <div className="bg-nba-red/10 border border-nba-red/20 rounded-[10px] px-4 py-3.5 text-nba-red text-sm mt-3">{error}</div>
        )}
      </div>

      {results.map((r, i) => (
        <BatterPredictionCard key={`${r.batterName}-${r.stat}-${i}`} sim={r} batterGameLogs={batterGameLogs} />
      ))}
    </div>
  );
}
