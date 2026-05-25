import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppNavigation } from "@/components/AppNavigation";
import { AccountMenu } from "@/components/AccountMenu";
import logo from "@/assets/logo.png";
import { Instagram } from "lucide-react";
import { Seo } from "@/components/Seo";

export default function Results() {
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [resultDate, setResultDate] = useState<string | null>(null);

  useEffect(() => {
    const fetchLatestResult = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("daily_results")
        .select("*")
        .order("result_date", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data) {
        setHtmlContent(null);
        setLoading(false);
        return;
      }

      setResultDate(
        new Date(data.result_date).toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        })
      );

      const { data: signed } = await supabase.storage
        .from("results")
        .createSignedUrl(data.file_path, 3600);

      try {
        if (!signed?.signedUrl) throw new Error("Failed to sign");
        const res = await fetch(signed.signedUrl);
        if (!res.ok) throw new Error("Failed to fetch");
        const text = await res.text();
        setHtmlContent(text);
      } catch {
        setHtmlContent(null);
      }
      setLoading(false);
    };

    fetchLatestResult();
  }, []);

  return (
    <>
      <Seo
        title="Recent Results — Prop Predictor Win Rate & ROI"
        description="Daily tracked performance of Prop Predictor's NBA, MLB, and NCAAB picks. Win rate, ROI, and breakdowns by confidence tier."
        path="/results"
      />
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />
      <div className="glow-orb glow-orb-blue" />

      <div className="min-h-screen relative z-[1] px-5 py-8">
        <div className="flex items-center justify-between max-w-5xl mx-auto mb-6">
          <div className="flex items-center gap-2.5">
            <img src={logo} alt="Prop Predictor logo" className="w-9 h-9 rounded-lg" />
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
        </div>

        <AppNavigation />

        <div className="max-w-5xl mx-auto">
          <h1 className="font-serif text-3xl md:text-4xl gradient-title text-center mb-2">
            Recent Results
          </h1>
          <p className="text-text3 text-sm text-center mb-8">
            Daily performance tracking of our model's picks
          </p>

          {/* Permanent win rate & profitability info */}
          <div className="bg-card border border-border rounded-2xl p-6 mb-8">
            <h2 className="font-serif text-xl md:text-2xl text-foreground mb-4 flex items-center gap-2">
              📊 Understanding Win Rate & Profitability
            </h2>

            <p className="text-text3 text-sm mb-4">
              <span className="font-semibold text-foreground">Break-even win rate at -110 odds:</span>{" "}
              You need to hit 52.4% of bets just to break even. Anything above this is profitable long-term.
            </p>

            <h3 className="text-foreground font-semibold text-sm mb-3 flex items-center gap-2">
              💰 1,000 Bets @ $20 per Bet (-110 odds)
            </h3>

            <div className="grid gap-2 mb-5">
              {[
                { wr: "53%", profit: "+$200", units: "+10 units", roi: "+1.0%" },
                { wr: "55%", profit: "+$1,000", units: "+50 units", roi: "+5.0%" },
                { wr: "57%", profit: "+$2,800", units: "+140 units", roi: "+14.0%" },
                { wr: "59%", profit: "+$4,600", units: "+230 units", roi: "+23.0%" },
                { wr: "60%", profit: "+$5,400", units: "+270 units", roi: "+27.0%" },
              ].map((row) => (
                <div
                  key={row.wr}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-muted/40 rounded-lg px-4 py-2 text-sm"
                >
                  <span className="font-semibold text-foreground w-24">{row.wr} Win Rate</span>
                  <span className="text-green-400">Profit: {row.profit}</span>
                  <span className="text-text3">|</span>
                  <span className="text-text3">{row.units}</span>
                  <span className="text-text3">|</span>
                  <span className="text-text3">ROI: {row.roi}</span>
                </div>
              ))}
            </div>

            <h3 className="text-foreground font-semibold text-sm mb-2 flex items-center gap-2">
              🧠 Key Takeaway
            </h3>
            <p className="text-text3 text-sm">
              Small edges compound fast. Even a 1–2% edge above breakeven turns into meaningful profit over volume — that's the entire game.
            </p>
          </div>

          {loading ? (
            <div className="flex justify-center py-20">
              <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin" />
            </div>
          ) : htmlContent ? (
            <div className="bg-card border border-border rounded-2xl p-6 overflow-x-auto">
              <div
                className="results-html-content"
                dangerouslySetInnerHTML={{ __html: htmlContent }}
              />
            </div>
          ) : (
            <div className="bg-card border border-border rounded-2xl p-12 text-center">
              <div className="text-3xl mb-3">📊</div>
              <h2 className="font-serif text-xl mb-2 text-foreground">
                Recent results coming soon
              </h2>
              <p className="text-text3 text-sm max-w-md mx-auto">
                We're compiling today's results. Check back soon for updated
                performance data from our model's picks.
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
