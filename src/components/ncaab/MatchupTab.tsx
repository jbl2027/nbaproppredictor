import { useState, useCallback } from "react";
import { NCAABCard, StatBar, BigNumber, MarginChart, TeamSelect, SimCountPicker } from "./shared";
import { runSimulation, getTeamData } from "@/lib/ncaab/simulation";
import type { SimulationResult } from "@/lib/ncaab/types";
import { useNCAABSimulationUsage } from "@/hooks/useNCAABSimulationUsage";
import { NCAAB_FREE_DAILY_SIMS, TIERS } from "@/lib/subscription";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  teamResults: Record<string, any>[] | null;
  fourFactors: Record<string, any>[] | null;
  gameLogs: Record<string, any>[] | null;
  availableTeams: string[];
  isPremium: boolean;
  initialTeam1?: string;
  initialTeam2?: string;
}

function NCAABUpgradeModal({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const handleCheckout = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return toast.error("Please log in first");
      const { data, error } = await supabase.functions.invoke('create-checkout', {
        body: { priceId: TIERS.premium.price_id },
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (error) throw error;
      if (data?.url) window.open(data.url, '_blank');
    } catch (e: any) {
      toast.error(e.message || "Failed to start checkout");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">Daily Limit Reached</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-sm mb-1">
          You've used all <strong>{NCAAB_FREE_DAILY_SIMS} free NCAAB simulations</strong> for today.
        </p>
        <p className="text-muted-foreground text-sm mb-5">
          Upgrade to Premium for unlimited NCAAB matchup simulations.
        </p>
        <button
          onClick={handleCheckout}
          className="w-full py-3 rounded-xl text-sm font-semibold bg-gradient-to-br from-accent to-primary text-primary-foreground transition-all hover:-translate-y-0.5"
        >
          Upgrade to Premium — {TIERS.premium.price}/mo
        </button>
      </DialogContent>
    </Dialog>
  );
}

export function MatchupTab({ teamResults, fourFactors, gameLogs, availableTeams, isPremium, initialTeam1, initialTeam2 }: Props) {
  const [team1, setTeam1] = useState(initialTeam1 || "");
  const [team2, setTeam2] = useState(initialTeam2 || "");
  const [simCount, setSimCount] = useState(10000);
  const [isRunning, setIsRunning] = useState(false);
  const [simResult, setSimResult] = useState<(SimulationResult & { team1Name: string; team2Name: string }) | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);

  const { remaining, increment, loading: usageLoading } = useNCAABSimulationUsage();

  const allDataLoaded = teamResults && fourFactors && gameLogs;

  const getTeam = useCallback((name: string) => getTeamData(name, teamResults, fourFactors, gameLogs), [teamResults, fourFactors, gameLogs]);

  const runSim = useCallback(async () => {
    if (!team1 || !team2 || team1 === team2) return;

    // Premium users have no limit
    if (!isPremium) {
      if (remaining <= 0) {
        setShowUpgrade(true);
        return;
      }
      await increment();
    }

    setIsRunning(true);
    setTimeout(() => {
      const d1 = getTeam(team1), d2 = getTeam(team2);
      setSimResult({ ...runSimulation(d1, d2, d1.games, d2.games, simCount), team1Name: team1, team2Name: team2 });
      setIsRunning(false);
    }, 50);
  }, [team1, team2, simCount, getTeam, isPremium, remaining, increment]);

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
      <NCAABUpgradeModal open={showUpgrade} onOpenChange={setShowUpgrade} />

      {/* Usage counter for non-premium users */}
      {!isPremium && !usageLoading && (
        <div className={`flex items-center justify-end gap-2 mb-4 text-xs font-mono ${remaining === 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border ${remaining === 0 ? 'border-destructive/40 bg-destructive/10 text-destructive' : 'border-border bg-card'}`}>
            🏀 {remaining}/{NCAAB_FREE_DAILY_SIMS} free sims today
            {remaining === 0 && <span className="text-destructive font-semibold"> · Upgrade for more</span>}
          </span>
        </div>
      )}

      <div className="grid grid-cols-[1fr_auto_1fr] gap-5 items-center mb-6">
        <div>
          <label className="text-[11px] text-muted-foreground font-mono block mb-1.5 tracking-widest">TEAM 1</label>
          <TeamSelect value={team1} onChange={v => { setTeam1(v); setSimResult(null); }} teams={availableTeams} />
        </div>
        <div className="font-mono text-lg font-extrabold text-border pt-5">VS</div>
        <div>
          <label className="text-[11px] text-muted-foreground font-mono block mb-1.5 tracking-widest">TEAM 2</label>
          <TeamSelect value={team2} onChange={v => { setTeam2(v); setSimResult(null); }} teams={availableTeams} />
        </div>
      </div>

      <SimCountPicker value={simCount} onChange={setSimCount} />

      <div className="text-center mb-6">
        <button
          onClick={runSim}
          disabled={!team1 || !team2 || team1 === team2 || isRunning}
          className="px-12 py-4 rounded-xl font-mono text-base font-extrabold tracking-wide bg-gradient-to-br from-accent to-primary text-primary-foreground shadow-lg hover:-translate-y-0.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none"
        >
          {isRunning ? "SIMULATING..." : "RUN SIMULATION"}
        </button>
      </div>

      {/* Matchup Preview */}
      {team1 && team2 && team1 !== team2 && (() => {
        const d1 = getTeam(team1), d2 = getTeam(team2);
        if (!d1.fourFactors || !d2.fourFactors) return null;
        return (
          <NCAABCard>
            <div className="font-mono text-xs text-accent text-center mb-4 tracking-widest">MATCHUP PREVIEW</div>
            <div className="flex justify-between mb-4 font-mono text-sm font-extrabold">
              <span className="text-accent">{team1}</span>
              <span className="text-primary">{team2}</span>
            </div>
            <StatBar label="Adj. OE" val1={d1.fourFactors["Adj OE"] || 0} val2={d2.fourFactors["Adj OE"] || 0} />
            <StatBar label="Adj. DE" val1={d1.fourFactors["Adj DE"] || 0} val2={d2.fourFactors["Adj DE"] || 0} higherIsBetter={false} />
            <StatBar label="eFG%" val1={d1.fourFactors.eFG || 0} val2={d2.fourFactors.eFG || 0} format="pct" />
            <StatBar label="TO%" val1={d1.fourFactors["TOV%"] || 0} val2={d2.fourFactors["TOV%"] || 0} higherIsBetter={false} format="pct" />
            <StatBar label="OREB%" val1={d1.fourFactors["O Reb%"] || 0} val2={d2.fourFactors["O Reb%"] || 0} format="pct" />
          </NCAABCard>
        );
      })()}

      {/* Results */}
      {simResult && (
        <div className="mt-6">
          <div className="text-center mb-7">
            <div className="font-mono text-xl font-extrabold">
              <span className="text-accent">{simResult.team1Name}</span>
              <span className="text-border mx-3.5">vs</span>
              <span className="text-primary">{simResult.team2Name}</span>
            </div>
            <div className="text-[11px] text-muted-foreground font-mono mt-1">{simResult.numSims.toLocaleString()} sims • Neutral court</div>
          </div>

          <NCAABCard className="mb-4">
            <div className="flex justify-between items-center mb-3.5">
              <div className="font-mono font-extrabold text-[30px] text-accent">{(simResult.team1WinPct * 100).toFixed(1)}%</div>
              <div className="text-[10px] text-muted-foreground font-mono tracking-widest">WIN PROBABILITY</div>
              <div className="font-mono font-extrabold text-[30px] text-primary">{(simResult.team2WinPct * 100).toFixed(1)}%</div>
            </div>
            <div className="flex h-2.5 rounded-md overflow-hidden gap-0.5">
              <div className="bg-accent rounded" style={{ width: `${simResult.team1WinPct * 100}%` }} />
              <div className="bg-primary rounded" style={{ width: `${simResult.team2WinPct * 100}%` }} />
            </div>
          </NCAABCard>

          <div className="grid grid-cols-3 gap-3 mb-4">
            <NCAABCard>
              <BigNumber
                label="Spread"
                value={(simResult.predictedSpread > 0 ? "+" : "") + simResult.predictedSpread.toFixed(1)}
                className={simResult.predictedSpread < 0 ? "text-accent" : "text-primary"}
              />
            </NCAABCard>
            <NCAABCard>
              <BigNumber label="Total" value={simResult.predictedTotal.toFixed(1)} sub={`${simResult.totalRange.low.toFixed(0)}-${simResult.totalRange.high.toFixed(0)}`} />
            </NCAABCard>
            <NCAABCard>
              <BigNumber label="Score" value={`${simResult.avgT1Score.toFixed(0)}-${simResult.avgT2Score.toFixed(0)}`} />
            </NCAABCard>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <NCAABCard>
              <BigNumber label={`${simResult.team1Name} ML`} value={simResult.team1ML > 0 ? `+${simResult.team1ML}` : `${simResult.team1ML}`} className="text-accent" />
            </NCAABCard>
            <NCAABCard>
              <BigNumber label={`${simResult.team2Name} ML`} value={simResult.team2ML > 0 ? `+${simResult.team2ML}` : `${simResult.team2ML}`} className="text-primary" />
            </NCAABCard>
          </div>

          <NCAABCard>
            <MarginChart buckets={simResult.marginBuckets} team1={simResult.team1Name} team2={simResult.team2Name} />
          </NCAABCard>
        </div>
      )}
    </div>
  );
}
