import { useState, useMemo, useEffect } from "react";
import { AppNavigation } from "@/components/AppNavigation";
import { AccountMenu } from "@/components/AccountMenu";
import { MatchupTab } from "@/components/ncaab/MatchupTab";
import { TournamentTab } from "@/components/ncaab/TournamentTab";
import { ConferenceTourneyTab, createACCConfig, createSECConfig, createBig10Config, createBig12Config } from "@/components/ncaab/ConferenceTourneyTab";
import { PremiumGate } from "@/components/ncaab/PremiumGate";
import { TodaysGamesTab } from "@/components/ncaab/TodaysGamesTab";
import { getTeamName, getTeamData } from "@/lib/ncaab/simulation";
import { useSubscription } from "@/hooks/useSubscription";
import { supabase } from "@/integrations/supabase/client";
import type { TeamData } from "@/lib/ncaab/types";
import logo from "@/assets/logo.png";
import { Seo } from "@/components/Seo";
import { Instagram, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type NCAABTab = "todays-games" | "matchup" | "tournament" | "acc" | "sec" | "big10" | "big12";

export default function NCAAB() {
  const { tier } = useSubscription();
  const isPremium = tier === 'premium';
  const [teamResults, setTeamResults] = useState<Record<string, any>[] | null>(null);
  const [fourFactors, setFourFactors] = useState<Record<string, any>[] | null>(null);
  const [gameLogs, setGameLogs] = useState<Record<string, any>[] | null>(null);
  const [activeTab, setActiveTab] = useState<NCAABTab>("todays-games");
  const [matchupTeams, setMatchupTeams] = useState<{ team1: string; team2: string } | null>(null);

  const handleSelectMatchup = (homeTeam: string, awayTeam: string) => {
    setMatchupTeams({ team1: homeTeam, team2: awayTeam });
    setActiveTab("matchup");
  };
  const [loadingData, setLoadingData] = useState(true);

  // Load data from database on mount
  useEffect(() => {
    async function fetchData() {
      try {
        const { data, error } = await supabase.
        from("ncaab_data").
        select("data").
        order("created_at", { ascending: false }).
        limit(1).
        maybeSingle();

        if (error) throw error;
        if (data?.data) {
          const parsed = data.data as any;
          if (parsed.teamResults) setTeamResults(parsed.teamResults);
          if (parsed.fourFactors) setFourFactors(parsed.fourFactors);
          if (parsed.gameLogs) setGameLogs(parsed.gameLogs);
        }
      } catch (err) {
        console.error("Failed to load NCAAB data:", err);
      }
      setLoadingData(false);
    }
    fetchData();
  }, []);

  const availableTeams = useMemo(() => {
    const s = new Set<string>();
    if (teamResults) teamResults.forEach((r) => {const n = getTeamName(r);if (n) s.add(n);});
    if (fourFactors) fourFactors.forEach((r) => {const n = getTeamName(r);if (n) s.add(n);});
    return [...s].sort();
  }, [teamResults, fourFactors]);

  const allDataLoaded = !!(teamResults && fourFactors && gameLogs);

  const teamDataMap = useMemo(() => {
    const map: Record<string, TeamData> = {};
    availableTeams.forEach((t) => {map[t] = getTeamData(t, teamResults, fourFactors, gameLogs);});
    return map;
  }, [availableTeams, teamResults, fourFactors, gameLogs]);

  const accConfig = useMemo(() => createACCConfig(teamDataMap), [teamDataMap]);
  const secConfig = useMemo(() => createSECConfig(teamDataMap), [teamDataMap]);
  const big10Config = useMemo(() => createBig10Config(teamDataMap), [teamDataMap]);
  const big12Config = useMemo(() => createBig12Config(teamDataMap), [teamDataMap]);

  const mainTabs: {label: string;key: NCAABTab;}[] = [
  { label: "Upcoming Games", key: "todays-games" },
  { label: "Matchup", key: "matchup" },
  { label: "Tournament", key: "tournament" }];

  // Conference bracket simulators — add more conferences here to extend the dropdown.
  const conferenceTabs: {label: string;key: NCAABTab;}[] = [
  { label: "ACC", key: "acc" },
  { label: "SEC", key: "sec" },
  { label: "Big 10", key: "big10" },
  { label: "Big 12", key: "big12" }];
  const activeConference = conferenceTabs.find((t) => t.key === activeTab);


  return (
    <>
      <Seo
        title="NCAAB Predictor — March Madness Bracket Simulator"
        description="College basketball game simulations, conference tournament tools, and a full March Madness bracket simulator powered by adjusted efficiency and Four Factors."
        path="/ncaab"
      />
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />

      <div className="max-w-[1100px] mx-auto px-5 py-8 relative z-[1]">
        <header className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <img src={logo} alt="Prop Predictor logo" className="h-9 w-9 rounded-lg" />
            <div>
              <h1 className="font-serif text-xl gradient-title leading-tight">NCAAB Predictor</h1>
              <p className="text-[11px] text-muted-foreground">March Madness Simulator</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <a href="https://www.instagram.com/prop.predictor/" target="_blank" rel="noopener noreferrer" className="text-text3 hover:text-foreground transition-colors" aria-label="Instagram">
              <Instagram size={22} />
            </a>
            <a href="https://x.com/PropPredictorAI" target="_blank" rel="noopener noreferrer" className="text-text3 hover:text-foreground transition-colors" aria-label="X">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
            </a>
            <AccountMenu />
          </div>
        </header>

        <AppNavigation />

        {/* Loading state */}
        {loadingData &&
        <div className="flex justify-center py-16">
            <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin" />
          </div>
        }

        {/* No data message */}
        {!loadingData && !allDataLoaded &&
        <div className="bg-card border border-border rounded-xl p-8 mb-6 text-center">
            <div className="text-3xl mb-3">🏀</div>
            <p className="text-sm text-muted-foreground">
              NCAAB data is not yet available. Check back soon!
            </p>
            <p className="text-xs text-muted-foreground/60 mt-3">
              College basketball runs Nov–Apr. Check back in the fall.
            </p>
          </div>
        }

        {!loadingData && allDataLoaded &&
        <>
            





          

            {/* Sub-tabs for NCAAB */}
            <div className="flex gap-1 bg-card border border-border rounded-xl p-1 mb-6 w-fit flex-wrap">
              {mainTabs.map((tab) =>
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`px-4 py-2 rounded-lg text-xs font-medium transition-all border-none cursor-pointer ${
                activeTab === tab.key ?
                "bg-primary text-primary-foreground shadow-md" :
                "text-muted-foreground hover:text-foreground bg-transparent"}`
                }>
                {tab.label}
              </button>
            )}
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium transition-all border-none cursor-pointer ${
                    activeConference ?
                    "bg-primary text-primary-foreground shadow-md" :
                    "text-muted-foreground hover:text-foreground bg-transparent"}`
                    }>
                    {activeConference ? `Conference Brackets · ${activeConference.label}` : "Conference Brackets"}
                    <ChevronDown size={14} />
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-44 p-1">
                  {conferenceTabs.map((tab) =>
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className={`block w-full text-left px-3 py-2 rounded-md text-xs font-medium transition-all border-none cursor-pointer ${
                    activeTab === tab.key ?
                    "bg-primary text-primary-foreground" :
                    "text-muted-foreground hover:text-foreground hover:bg-secondary/60 bg-transparent"}`
                    }>
                    {tab.label}
                  </button>
                )}
                </PopoverContent>
              </Popover>
            </div>


            {/* Tab content */}
            {activeTab === "todays-games" &&
          <TodaysGamesTab teamResults={teamResults} fourFactors={fourFactors} gameLogs={gameLogs} availableTeams={availableTeams} teamDataMap={teamDataMap} isPremium={isPremium} onSelectMatchup={handleSelectMatchup} />
          }
            {activeTab === "matchup" &&
          <MatchupTab key={matchupTeams ? `${matchupTeams.team1}-${matchupTeams.team2}` : 'default'} teamResults={teamResults} fourFactors={fourFactors} gameLogs={gameLogs} availableTeams={availableTeams} isPremium={isPremium} initialTeam1={matchupTeams?.team1} initialTeam2={matchupTeams?.team2} />
          }
            {activeTab === "tournament" && (
          isPremium ?
          <TournamentTab teamResults={teamResults} fourFactors={fourFactors} gameLogs={gameLogs} availableTeams={availableTeams} teamDataMap={teamDataMap} /> :

          <PremiumGate>
                  <TournamentTab teamResults={teamResults} fourFactors={fourFactors} gameLogs={gameLogs} availableTeams={availableTeams} teamDataMap={teamDataMap} />
                </PremiumGate>)

          }
            {activeTab === "acc" &&
          <ConferenceTourneyTab availableTeams={availableTeams} teamDataMap={teamDataMap} allDataLoaded={allDataLoaded} config={accConfig} />
          }
            {activeTab === "sec" &&
          <ConferenceTourneyTab availableTeams={availableTeams} teamDataMap={teamDataMap} allDataLoaded={allDataLoaded} config={secConfig} />
          }
            {activeTab === "big10" &&
          <ConferenceTourneyTab availableTeams={availableTeams} teamDataMap={teamDataMap} allDataLoaded={allDataLoaded} config={big10Config} />
          }
            {activeTab === "big12" &&
          <ConferenceTourneyTab availableTeams={availableTeams} teamDataMap={teamDataMap} allDataLoaded={allDataLoaded} config={big12Config} />
          }
          </>
        }
      </div>
    </>);

}