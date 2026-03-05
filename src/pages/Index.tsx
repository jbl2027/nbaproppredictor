import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { useGameData } from "@/hooks/useGameData";
import { useInjuries } from "@/hooks/useInjuries";
import { useSeasonExclusions } from "@/hooks/useSeasonExclusions";
import { useSubscription } from "@/hooks/useSubscription";
import { useSimulationUsage } from "@/hooks/useSimulationUsage";
import { runSimulation } from "@/lib/simulation";
import { PlayerSearch } from "@/components/PlayerSearch";
import { SimulationResults } from "@/components/SimulationResults";
import { SimLimitModal } from "@/components/SimLimitModal";
import { AccountMenu } from "@/components/AccountMenu";
import type { StatType, SimulationResult } from "@/lib/types";
import { STAT_LABELS } from "@/lib/types";
import { Link } from "react-router-dom";
import { AppNavigation } from "@/components/AppNavigation";
import logo from "@/assets/logo.png";
import { Instagram, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CreatorProgramModal } from "@/components/CreatorProgramModal";

const Index = () => {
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
  const [infoOpen, setInfoOpen] = useState(false);
  const [limitOpen, setLimitOpen] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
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

    // Check sim limit for free tier
    if (tier === 'free' && remaining <= 0) {
      setLimitOpen(true);
      return;
    }

    setSimulating(true);

    // Increment usage for free tier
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

  return (
    <>
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />
      <div className="glow-orb glow-orb-blue" />

      <SimLimitModal open={limitOpen} onOpenChange={setLimitOpen} />
      <CreatorProgramModal open={creatorOpen} onOpenChange={setCreatorOpen} />

      <div className="max-w-[1000px] mx-auto px-5 py-8 pb-16 relative z-[1]">
        <header className="flex items-center gap-4 mb-10">
          <img src={logo} alt="Logo" className="w-14 h-14 rounded-xl" />
          <div>
            <h1 className="font-serif text-4xl font-normal tracking-tight gradient-title mb-0.5">Prop Predictor</h1>
            <p className="text-text3 text-xs font-light tracking-widest">MONTE CARLO SIMULATION · BAYESIAN PROJECTION</p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <button
              onClick={() => setCreatorOpen(true)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground tracking-wide transition-all hover:brightness-110 hover:shadow-[0_4px_16px_hsl(var(--primary)/0.35)]"
            >
              Earn Free Premium
            </button>
            <button onClick={() => setInfoOpen(true)} className="text-amber-500 hover:text-amber-400 transition-colors" aria-label="Injury notice">
              <AlertTriangle size={22} />
            </button>
            <a href="https://www.instagram.com/prop.predictor/" target="_blank" rel="noopener noreferrer" className="text-text3 hover:text-foreground transition-colors" aria-label="Instagram">
              <Instagram size={22} />
            </a>
            <AccountMenu />
          </div>
        </header>

        <Dialog open={infoOpen} onOpenChange={setInfoOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl font-normal text-amber-500 flex items-center gap-2">
                <AlertTriangle size={24} /> Injury Report Notice
              </DialogTitle>
            </DialogHeader>
            <div className="text-sm text-text2 leading-relaxed space-y-3">
              <p>Injuries are now tracked and <span className="text-foreground font-medium">updated throughout the day</span> on this app.</p>
              <p>However, the NBA does not release its <span className="text-foreground font-medium">official final injury report until 5:00 PM ET</span> each game day.</p>
              <p>We recommend doing your own injury research before 5 PM ET.</p>
            </div>
          </DialogContent>
        </Dialog>

        <AppNavigation />

        {/* Sim counter for free tier */}
        {tier === 'free' && (
          <div className="text-center mb-4">
            <span className="text-xs text-text3 bg-secondary px-3 py-1 rounded-full">
              Sims remaining today: <span className="text-foreground font-medium">{remaining}</span>
            </span>
          </div>
        )}

        {dataLoading ? (
          <div className="text-center text-text3 py-20">
            <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin mx-auto mb-2.5" />
            Loading data...
          </div>
        ) : !gameData ? (
          <div className="bg-card border border-border rounded-2xl p-10 text-center">
            <p className="text-text2 mb-4">No game data available yet.</p>
            <Link to="/admin" className="text-primary hover:underline text-sm">Admin: Upload game data →</Link>
          </div>
        ) : (
          <>
            <div className="bg-card border border-border rounded-2xl p-7 mb-5 hover:border-border2 transition-colors">
              <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-5">Player & Matchup</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-text2 mb-1.5">Player Name</label>
                  <PlayerSearch players={players} value={playerName} onChange={setPlayerName} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text2 mb-1.5">Opponent</label>
                  <select value={opponent} onChange={(e) => setOpponent(e.target.value)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10">
                    <option value="">Select team...</option>
                    {teams.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-text2 mb-1.5">Prop Stat</label>
                  <select value={stat} onChange={(e) => setStat(e.target.value as StatType)} className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none cursor-pointer appearance-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10">
                    {Object.entries(STAT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-text2 mb-1.5">Game Spread</label>
                  <input type="number" value={spread} onChange={(e) => setSpread(e.target.value)} placeholder="e.g. -4.5" step="0.5" className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text2 mb-1.5">Game Total (O/U)</label>
                  <input type="number" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="e.g. 224.5" step="0.5" className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-text2 mb-1.5">Prop Line</label>
                  <input type="number" value={line} onChange={(e) => setLine(e.target.value)} placeholder="e.g. 24.5" step="0.5" className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10" />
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
        )}
      </div>
    </>
  );
};

export default Index;
