import { useState, useCallback } from "react";
import { AppNavigation } from "@/components/AppNavigation";
import { AccountMenu } from "@/components/AccountMenu";
import logo from "@/assets/logo.png";
import MLBBestBetsContent from "@/components/mlb/MLBBestBetsContent";
import MLBPredictorContent from "@/components/mlb/MLBPredictorContent";
import type { MLBPredictorInitial } from "@/components/mlb/MLBPredictorContent";
import type { MLBBestBetRow } from "@/components/mlb/MLBBestBetsTable";

const MLB = () => {
  const [activeTab, setActiveTab] = useState<"best-bets" | "predictor">("best-bets");
  const [predictorInitial, setPredictorInitial] = useState<MLBPredictorInitial | null>(null);

  const handleRowClick = useCallback((row: MLBBestBetRow) => {
    setPredictorInitial({
      pitcher: row.pitcherName,
      pitcherTeam: row.pitcherTeam,
      oppTeam: row.oppTeam,
    });
    setActiveTab("predictor");
  }, []);

  return (
    <>
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />
      <div className="glow-orb glow-orb-blue" />
      <div className="max-w-[1200px] mx-auto px-5 py-8 pb-16 relative z-[1]">
        <header className="flex items-center gap-4 mb-6">
          <img src={logo} alt="Logo" className="w-14 h-14 rounded-xl" />
          <div>
            <h1 className="font-serif text-4xl font-normal tracking-tight gradient-title mb-0.5">Prop Predictor</h1>
            <p className="text-text3 text-xs font-light tracking-widest">MLB PITCHING · LOG5 · POISSON · BAYESIAN</p>
          </div>
          <div className="ml-auto">
            <AccountMenu />
          </div>
        </header>

        <AppNavigation />

        {/* Pitching sub-tabs */}
        <div className="flex justify-center gap-1 mb-6">
          <div className="flex gap-1 bg-card border border-border rounded-xl p-1">
            {([
              { id: "best-bets", label: "⚾ Best Bets" },
              { id: "predictor", label: "🎯 Predictor" },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                onClick={() => { setActiveTab(tab.id); if (tab.id === "best-bets") setPredictorInitial(null); }}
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

        {activeTab === "best-bets" && <MLBBestBetsContent onRowClick={handleRowClick} />}
        {activeTab === "predictor" && <MLBPredictorContent initial={predictorInitial} />}
      </div>
    </>
  );
};

export default MLB;
