import { useState, useCallback } from "react";
import { AppNavigation } from "@/components/AppNavigation";
import { AccountMenu } from "@/components/AccountMenu";
import { Instagram } from "lucide-react";
import logo from "@/assets/logo.png";
import MLBBestBetsContent from "@/components/mlb/MLBBestBetsContent";
import MLBPredictorContent from "@/components/mlb/MLBPredictorContent";
import MLBBatterPredictorContent from "@/components/mlb/MLBBatterPredictorContent";
import MLBParlayBuilderContent from "@/components/mlb/MLBParlayBuilderContent";
import HRModelTab from "@/components/mlb/HRModelTab";
import type { MLBPredictorInitial } from "@/components/mlb/MLBPredictorContent";
import type { MLBBatterPredictorInitial } from "@/components/mlb/MLBBatterPredictorContent";
import type { MLBBestBetRow } from "@/components/mlb/MLBBestBetsTable";
import type { BatterStatType } from "@/lib/mlb/batterTypes";
import { Seo } from "@/components/Seo";

const MLB = () => {
  const [activeTab, setActiveTab] = useState<"best-bets" | "predictor" | "batter-predictor" | "home-runs" | "parlay-builder">("best-bets");
  const [predictorInitial, setPredictorInitial] = useState<MLBPredictorInitial | null>(null);
  const [batterPredictorInitial, setBatterPredictorInitial] = useState<MLBBatterPredictorInitial | null>(null);

  const handleRowClick = useCallback((row: MLBBestBetRow) => {
    if (row.propCategory === "batter") {
      setBatterPredictorInitial({
        batterName: row.pitcherName,
        batterTeam: row.pitcherTeam,
        oppTeam: row.oppTeam,
        stat: row.stat as BatterStatType,
        line: row.line,
      });
      setActiveTab("batter-predictor");
    } else {
      setPredictorInitial({
        pitcher: row.pitcherName,
        pitcherTeam: row.pitcherTeam,
        oppTeam: row.oppTeam,
      });
      setActiveTab("predictor");
    }
  }, []);

  return (
    <>
      <Seo
        title="MLB Prop Predictor — Pitcher & Batter Prop Projections"
        description="MLB pitcher and batter prop projections using Log5, Poisson, and Bayesian models. Confirmed lineups, park factors, and EV-ranked best bets."
        path="/mlb"
      />
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />
      <div className="glow-orb glow-orb-blue" />
      <div className="max-w-[1200px] mx-auto px-5 py-8 pb-16 relative z-[1]">
        <header className="flex items-center gap-4 mb-6">
          <img src={logo} alt="Prop Predictor logo" className="w-14 h-14 rounded-xl" />
          <div>
            <h1 className="font-serif text-4xl font-normal tracking-tight gradient-title mb-0.5">MLB Prop Predictor</h1>
            <p className="text-text3 text-xs font-light tracking-widest">MLB · LOG5 · POISSON · BAYESIAN</p>
          </div>
          <div className="ml-auto flex items-center gap-3">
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

        <div className="flex justify-center gap-1 mb-6">
          <div className="flex gap-1 bg-card border border-border rounded-xl p-1">
            {([
              { id: "best-bets", label: "⚾ Best Bets" },
              { id: "predictor", label: "🎯 Pitcher Predictor" },
              { id: "batter-predictor", label: "⚾ Batter Predictor" },
              { id: "parlay-builder", label: "🎰 Parlay Builder" },
              { id: "home-runs", label: "💣 Home Runs" },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === "best-bets") {
                    setPredictorInitial(null);
                    setBatterPredictorInitial(null);
                  }
                }}
                className={`px-5 py-2 rounded-lg text-sm font-medium transition-all border-none cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-primary text-primary-foreground"
                    : "text-text2 hover:text-foreground bg-transparent"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <h2 className="sr-only">MLB Prop Tools</h2>
        {activeTab === "best-bets" && <MLBBestBetsContent onRowClick={handleRowClick} />}
        {activeTab === "predictor" && <MLBPredictorContent initial={predictorInitial} />}
        {activeTab === "batter-predictor" && <MLBBatterPredictorContent initial={batterPredictorInitial} />}
        {activeTab === "parlay-builder" && <MLBParlayBuilderContent />}
        {activeTab === "home-runs" && <HRModelTab />}
      </div>
    </>
  );
};

export default MLB;
