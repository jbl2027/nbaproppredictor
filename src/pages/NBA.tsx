import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { AppNavigation } from "@/components/AppNavigation";
import { AccountMenu } from "@/components/AccountMenu";
import { CreatorProgramModal } from "@/components/CreatorProgramModal";
import logo from "@/assets/logo.png";
import { Instagram, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import BestBetsContent from "@/components/nba/BestBetsContent";
import PredictorContent from "@/components/nba/PredictorContent";
import { Seo } from "@/components/Seo";

const NBA = () => {
  const [searchParams] = useSearchParams();
  const [infoOpen, setInfoOpen] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);

  // If URL has player param, default to predictor tab
  const defaultTab = searchParams.get("player") ? "predictor" : "best-bets";
  const [activeTab, setActiveTab] = useState(defaultTab);

  // Switch to predictor tab when player param appears (from Best Bets click)
  useEffect(() => {
    if (searchParams.get("player")) {
      setActiveTab("predictor");
    }
  }, [searchParams]);

  return (
    <>
      <Seo
        title="NBA Prop Predictor — Player Prop Projections & Best Bets"
        description="NBA player prop projections from Monte Carlo simulations. Compare model edges, probabilities, and EV against live sportsbook lines."
        path="/"
      />
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />
      <div className="glow-orb glow-orb-blue" />

      <div className="max-w-[1200px] mx-auto px-5 py-8 pb-16 relative z-[1]">
        <header className="flex items-center gap-4 mb-6">
          <img src={logo} alt="Prop Predictor logo" className="w-14 h-14 rounded-xl" />
          <div>
            <h1 className="font-serif text-4xl font-normal tracking-tight gradient-title mb-0.5">NBA Prop Predictor</h1>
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
            <a href="https://x.com/PropPredictorAI" target="_blank" rel="noopener noreferrer" className="text-text3 hover:text-foreground transition-colors" aria-label="X">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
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
        <CreatorProgramModal open={creatorOpen} onOpenChange={setCreatorOpen} />

        <AppNavigation />

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <div className="flex flex-wrap gap-1 bg-card border border-border rounded-xl p-1 mb-6 w-fit">
            {([
              ["best-bets", "Best Bets"],
              ["predictor", "Predictor"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`px-4 py-2 rounded-lg text-xs font-medium transition-all border-none cursor-pointer ${
                  activeTab === id
                    ? "bg-primary text-primary-foreground shadow-md"
                    : "text-muted-foreground hover:text-foreground bg-transparent"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <TabsContent value="best-bets">
            <h2 className="sr-only">NBA Best Bets</h2>
            <BestBetsContent />
          </TabsContent>
          <TabsContent value="predictor">
            <h2 className="sr-only">NBA Player Prop Predictor</h2>
            <PredictorContent />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
};

export default NBA;
