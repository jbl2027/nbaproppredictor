import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useGameData } from "@/hooks/useGameData";
import { useInjuries } from "@/hooks/useInjuries";
import { useSeasonExclusions } from "@/hooks/useSeasonExclusions";
import { useSubscription } from "@/hooks/useSubscription";
import { useSimulationUsage } from "@/hooks/useSimulationUsage";
import { runSimulation } from "@/lib/simulation";
import { PlayerSearch } from "@/components/PlayerSearch";
import { SimulationResults } from "@/components/SimulationResults";
import { SimLimitModal } from "@/components/SimLimitModal";
import type { StatType, SimulationResult } from "@/lib/types";
import { STAT_LABELS } from "@/lib/types";

const PredictorContent = () => {
  const [searchParams] = useSearchParams();
  const { data: gameData, isLoading: dataLoading } = useGameData();
  const { injuries } = useInjuries();
  const { exclusions: seasonExclusions } = useSeasonExclusions();
  const { tier } = useSubscription();
  const { remaining, increment, simCount, bonusSims } = useSimulationUsage();

  const [playerName, setPlayerName] = useState(searchParams.get("player") || "");
  const [opponent, setOpponent] = useState(searchParams.get("opponent") || "");
  const [stat, setStat] = useState<StatType>((searchParams.get("stat") as StatType) || "pts");
  const [spread, setSpread] = useState(searchParams.get("spread") || "");
  const [total, setTotal] = useState(searchParams.get("total") || "");
  const [line, setLine] = useState(searchParams.get("line") || "");
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [error, setError] = useState("");
  const [simulating, setSimulating] = useState(false);
  const [limitOpen, setLimitOpen] = useState(false);
  const autoRanRef = useRef(false);

  const players = gameData ? Object.keys(gameData.players).sort() : [];
  const teams = gameData?.teams ?? [];

  const handleRun = async () => {
    setError("");
    setResult(null);

    if (!gameData) return setError("No game data loaded. Ask admin to upload data.");
    if (!playerName || !gameData.players[playerName]) return setError("Select a valid player.");
    if (!opponent) return setError("Select an opponent.");
    if (!line) return setError("Enter a prop line.");

    if (tier === 'free' && remaining <= 0) {
      setLimitOpen(true);
      return;
    }

    setSimulating(true);

    if (tier === 'free') {
      await increment();
    }

    setTimeout(() => {
      try {
        const r = runSimulation(
          gameData, playerName, opponent, stat, parseFloat(line),
          spread ? parseFloat(spread) : undefined,
          total ? parseFloat(total) : undefined,
          injuries, seasonExclusions
        );
        setResult(r);
      } catch (e: any) {
        setError(e.message);
      }
      setSimulating(false);
    }, 100);
  };

  useEffect(() => {
    if (autoRanRef.current || !gameData || !playerName || !line) return;
    if (!searchParams.get("player")) return;
    autoRanRef.current = true;
    handleRun();
  }, [gameData]);

  if (dataLoading) {
    return (
      <div className="text-center text-text3 py-20">
        <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin mx-auto mb-2.5" />
        Loading data...
      </div>
    );
  }

  if (!gameData) {
    return (
      <div className="bg-card border border-border rounded-2xl p-10 text-center">
        <p className="text-text2 mb-4">No game data available yet.</p>
        <Link to="/admin" className="text-primary hover:underline text-sm">Admin: Upload game data →</Link>
      </div>
    );
  }

  return (
    <>
      <SimLimitModal open={limitOpen} onOpenChange={setLimitOpen} />

      {tier === 'free' && (
        <div className="text-center mb-4">
          <span className="text-xs text-text3 bg-secondary px-3 py-1 rounded-full">
            Sims remaining today: <span className="text-foreground font-medium">{remaining}</span>
          </span>
        </div>
      )}

      <div className="bg-card border border-border rounded-2xl p-7 mb-5 hover:border-border2 transition-colors">
        <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-5">Player & Matchup</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="nba-pred-player" className="block text-xs font-medium text-text2 mb-1.5">Player Name</label>
            <PlayerSearch players={players} value={playerName} onChange={setPlayerName} />
          </div>
          <div>
            <label htmlFor="nba-pred-opponent" className="block text-xs font-medium text-text2 mb-1.5">Opponent</label>
            <select id="nba-pred-opponent" value={opponent} onChange={(e) => setOpponent(e.target.value)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10">
              <option value="">Select team...</option>
              {teams.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="nba-pred-stat" className="block text-xs font-medium text-text2 mb-1.5">Prop Stat</label>
            <select id="nba-pred-stat" value={stat} onChange={(e) => setStat(e.target.value as StatType)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10">
              {Object.entries(STAT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="nba-pred-spread" className="block text-xs font-medium text-text2 mb-1.5">Game Spread</label>
            <input id="nba-pred-spread" type="number" value={spread} onChange={(e) => setSpread(e.target.value)} placeholder="e.g. -4.5" step="0.5" className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10" />
          </div>
          <div>
            <label htmlFor="nba-pred-total" className="block text-xs font-medium text-text2 mb-1.5">Game Total (O/U)</label>
            <input id="nba-pred-total" type="number" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="e.g. 224.5" step="0.5" className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="nba-pred-line" className="block text-xs font-medium text-text2 mb-1.5">Prop Line</label>
            <input id="nba-pred-line" type="number" value={line} onChange={(e) => setLine(e.target.value)} placeholder="e.g. 24.5" step="0.5" className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10" />
          </div>
        </div>

        <button onClick={handleRun} disabled={simulating} className="w-full mt-3 py-3.5 border-none rounded-xl text-base font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)] active:translate-y-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-none">
          {simulating ? "Simulating..." : "Run Projection"}
        </button>

        {error && (
          <div className="bg-nba-red/10 border border-nba-red/20 rounded-[10px] px-4 py-3.5 text-nba-red text-sm mt-3 animate-fade-up">{error}</div>
        )}
      </div>

      {simulating && (
        <div className="text-center py-5 text-text3">
          <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin mx-auto mb-2.5" />
          Running 10,000 simulations...
        </div>
      )}

      {result && <SimulationResults result={result} playerName={playerName} opponent={opponent} stat={stat} line={parseFloat(line)} />}
    </>
  );
};

export default PredictorContent;
