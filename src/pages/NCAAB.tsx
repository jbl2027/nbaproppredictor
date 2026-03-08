import { useState, useMemo, useCallback, useEffect } from "react";
import { AppNavigation } from "@/components/AppNavigation";
import { AccountMenu } from "@/components/AccountMenu";
import { MatchupTab } from "@/components/ncaab/MatchupTab";
import { TournamentTab } from "@/components/ncaab/TournamentTab";
import { ConferenceTourneyTab, createACCConfig, createSECConfig, createBig10Config, createBig12Config } from "@/components/ncaab/ConferenceTourneyTab";
import { PremiumGate } from "@/components/ncaab/PremiumGate";
import { getTeamName, getTeamData } from "@/lib/ncaab/simulation";
import { useSubscription } from "@/hooks/useSubscription";
import type { TeamData } from "@/lib/ncaab/types";
import logo from "@/assets/logo.png";

type NCAABTab = "matchup" | "tournament" | "acc" | "sec" | "big10" | "big12";

export default function NCAAB() {
  const { tier } = useSubscription();
  const isPremium = tier === 'premium';
  const [teamResults, setTeamResults] = useState<Record<string, any>[] | null>(null);
  const [fourFactors, setFourFactors] = useState<Record<string, any>[] | null>(null);
  const [gameLogs, setGameLogs] = useState<Record<string, any>[] | null>(null);
  const [activeTab, setActiveTab] = useState<NCAABTab>("matchup");

  // Load data from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem("ncaab_data");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.teamResults) setTeamResults(parsed.teamResults);
        if (parsed.fourFactors) setFourFactors(parsed.fourFactors);
        if (parsed.gameLogs) setGameLogs(parsed.gameLogs);
      }
    } catch {}
  }, []);

  const availableTeams = useMemo(() => {
    const s = new Set<string>();
    if (teamResults) teamResults.forEach(r => { const n = getTeamName(r); if (n) s.add(n); });
    if (fourFactors) fourFactors.forEach(r => { const n = getTeamName(r); if (n) s.add(n); });
    return [...s].sort();
  }, [teamResults, fourFactors]);

  const allDataLoaded = !!(teamResults && fourFactors && gameLogs);

  const teamDataMap = useMemo(() => {
    const map: Record<string, TeamData> = {};
    availableTeams.forEach(t => { map[t] = getTeamData(t, teamResults, fourFactors, gameLogs); });
    return map;
  }, [availableTeams, teamResults, fourFactors, gameLogs]);

  const accConfig = useMemo(() => createACCConfig(teamDataMap), [teamDataMap]);
  const secConfig = useMemo(() => createSECConfig(teamDataMap), [teamDataMap]);
  const big10Config = useMemo(() => createBig10Config(teamDataMap), [teamDataMap]);
  const big12Config = useMemo(() => createBig12Config(teamDataMap), [teamDataMap]);

  const tabs: { label: string; key: NCAABTab }[] = [
    { label: "Matchup", key: "matchup" },
    { label: "Tournament", key: "tournament" },
    { label: "ACC", key: "acc" },
    { label: "SEC", key: "sec" },
    { label: "Big 10", key: "big10" },
    { label: "Big 12", key: "big12" },
  ];

  return (
    <>
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />

      <div className="max-w-[1100px] mx-auto px-5 py-8 relative z-[1]">
        <header className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <img src={logo} alt="Logo" className="h-9 w-9 rounded-lg" />
            <div>
              <h1 className="font-serif text-xl gradient-title leading-tight">NCAAB Predictor</h1>
              <p className="text-[11px] text-muted-foreground">March Madness Simulator</p>
            </div>
          </div>
          <AccountMenu />
        </header>

        <AppNavigation />

        {/* Data status banner */}
        {!allDataLoaded && (
          <div className="bg-card border border-border rounded-xl p-4 mb-6 text-center">
            <p className="text-sm text-muted-foreground">
              📁 No NCAAB data loaded. Upload CSV files in the <span className="text-primary font-medium">Admin Panel</span> → NCAAB Data tab.
            </p>
          </div>
        )}

        {allDataLoaded && (
          <div className="bg-accent/10 border border-accent/20 rounded-xl px-4 py-2.5 mb-6 flex items-center justify-between">
            <div className="flex gap-6 font-mono text-xs">
              <span><span className="text-accent font-bold">{teamResults!.length}</span> <span className="text-muted-foreground">Teams</span></span>
              <span><span className="text-accent font-bold">{fourFactors!.length}</span> <span className="text-muted-foreground">Four Factors</span></span>
              <span><span className="text-accent font-bold">{gameLogs!.length}</span> <span className="text-muted-foreground">Game Logs</span></span>
            </div>
          </div>
        )}

        {/* Sub-tabs for NCAAB */}
        <div className="flex gap-1 bg-card border border-border rounded-xl p-1 mb-6 w-fit flex-wrap">
          {tabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 rounded-lg text-xs font-medium transition-all border-none cursor-pointer ${
                activeTab === tab.key
                  ? "bg-primary text-primary-foreground shadow-md"
                  : "text-muted-foreground hover:text-foreground bg-transparent"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab content */}
        {activeTab === "matchup" && (
          isPremium ? (
            <MatchupTab teamResults={teamResults} fourFactors={fourFactors} gameLogs={gameLogs} availableTeams={availableTeams} />
          ) : (
            <PremiumGate>
              <MatchupTab teamResults={teamResults} fourFactors={fourFactors} gameLogs={gameLogs} availableTeams={availableTeams} />
            </PremiumGate>
          )
        )}
        {activeTab === "tournament" && (
          isPremium ? (
            <TournamentTab teamResults={teamResults} fourFactors={fourFactors} gameLogs={gameLogs} availableTeams={availableTeams} teamDataMap={teamDataMap} />
          ) : (
            <PremiumGate>
              <TournamentTab teamResults={teamResults} fourFactors={fourFactors} gameLogs={gameLogs} availableTeams={availableTeams} teamDataMap={teamDataMap} />
            </PremiumGate>
          )
        )}
        {activeTab === "acc" && (
          <ConferenceTourneyTab availableTeams={availableTeams} teamDataMap={teamDataMap} allDataLoaded={allDataLoaded} config={accConfig} />
        )}
        {activeTab === "sec" && (
          <ConferenceTourneyTab availableTeams={availableTeams} teamDataMap={teamDataMap} allDataLoaded={allDataLoaded} config={secConfig} />
        )}
        {activeTab === "big10" && (
          <ConferenceTourneyTab availableTeams={availableTeams} teamDataMap={teamDataMap} allDataLoaded={allDataLoaded} config={big10Config} />
        )}
        {activeTab === "big12" && (
          <ConferenceTourneyTab availableTeams={availableTeams} teamDataMap={teamDataMap} allDataLoaded={allDataLoaded} config={big12Config} />
        )}
      </div>
    </>
  );
}
