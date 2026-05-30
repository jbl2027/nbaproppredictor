import { useNavigate, Link } from "react-router-dom";
import { PricingCards } from "@/components/PricingCards";
import { FaqSection } from "@/components/FaqSection";
import { Seo } from "@/components/Seo";
import type { SubscriptionTier } from "@/lib/subscription";
import logo from "@/assets/logo.png";
import { Instagram, BarChart3, Target, Zap, LineChart, Lock } from "lucide-react";

export default function Landing() {
  const navigate = useNavigate();

  const handleSelect = (plan: SubscriptionTier) => {
    navigate(`/auth?plan=${plan}`);
  };

  return (
    <>
      <Seo
        title="Prop Predictor — AI Sports Predictions & World Cup 2026 Model"
        description="Find +EV NBA, MLB & NCAAB player props plus FIFA World Cup 2026 match predictions. Monte Carlo simulations and a Dixon-Coles model rank every prop and match by edge, probability, and expected value."
        path="/"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SportsEvent",
          name: "FIFA World Cup 2026",
          sport: "Soccer",
          startDate: "2026-06-11",
          endDate: "2026-07-19",
          description:
            "World Cup 2026 match predictions powered by a Dixon-Coles model with Bayesian shrinkage — match results, totals, both teams to score, live odds and daily value picks.",
          location: {
            "@type": "Place",
            name: "United States, Canada & Mexico",
          },
        }}
      />
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />
      <div className="glow-orb glow-orb-blue" />

      <div className="min-h-screen relative z-[1]">
        {/* ── Top nav ── */}
        <nav className="max-w-[1200px] mx-auto px-5 py-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src={logo} alt="Prop Predictor" className="w-9 h-9 rounded-lg" />
            <span className="font-serif text-lg text-foreground tracking-tight">Prop Predictor</span>
          </div>
          <div className="flex items-center gap-4">
            <a
              href="https://www.instagram.com/prop.predictor/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-text3 hover:text-foreground transition-colors hidden sm:block"
              aria-label="Instagram"
            >
              <Instagram size={20} />
            </a>
            <a
              href="https://x.com/PropPredictorAI"
              target="_blank"
              rel="noopener noreferrer"
              className="text-text3 hover:text-foreground transition-colors hidden sm:block"
              aria-label="X"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
            </a>
            <Link
              to="/auth"
              className="text-sm text-text2 hover:text-foreground transition-colors"
            >
              Sign in
            </Link>
            <Link
              to="/auth?plan=free"
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)]"
            >
              Try Free
            </Link>
          </div>
        </nav>

        {/* ── Hero ── */}
        <section className="max-w-[1200px] mx-auto px-5 pt-12 pb-16 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/30 mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            <span className="text-xs font-semibold text-primary tracking-wide">
              NBA · MLB · NCAAB · <span className="text-foreground font-bold">⚽ WORLD CUP 2026</span>
            </span>
          </div>

          <h1 className="font-serif text-4xl md:text-6xl font-normal tracking-tight gradient-title mb-5 max-w-3xl mx-auto leading-[1.1]">
            Find +EV player props in seconds.
          </h1>
          <p className="text-text2 text-base md:text-lg max-w-2xl mx-auto leading-relaxed mb-8">
            Monte Carlo simulations rank every NBA, MLB, and NCAAB prop by edge, probability, and expected value — plus <span className="text-foreground font-semibold">new World Cup 2026 match predictions</span> powered by a Dixon-Coles model. Stop guessing and start finding real edges.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center items-center mb-3">
            <Link
              to="/auth?plan=free"
              className="w-full sm:w-auto px-7 py-3.5 rounded-xl text-base font-semibold bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)]"
            >
              Try Free — No Card Required
            </Link>
            <a
              href="#proof"
              className="w-full sm:w-auto px-7 py-3.5 rounded-xl text-base font-semibold bg-card border border-border text-foreground hover:bg-secondary transition-all"
            >
              See Live Results →
            </a>
          </div>
          <p className="text-text3 text-xs mt-2">
            5 free NBA sims daily · 3 free NCAAB sims · Top Best Bet free across all sports
          </p>
        </section>

        {/* ── Best Bets preview ── */}
        <section className="max-w-[1100px] mx-auto px-5 pb-16">
          <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-[0_0_60px_hsl(var(--primary)/0.1)]">
            <div className="border-b border-border px-5 py-3 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <span className="text-[0.7rem] font-bold uppercase tracking-[0.12em] text-text3">
                  Today's Best Bets
                </span>
                <span className="text-xs text-text3/70 hidden sm:inline">· sample preview</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[0.65rem] font-bold uppercase tracking-wider text-[hsl(var(--nba-green))] bg-[hsl(var(--nba-green))]/10 border border-[hsl(var(--nba-green))]/30 px-2 py-0.5 rounded-md">
                  Live
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm font-mono">
                <thead>
                  <tr className="text-text3 border-b border-border/70">
                    <th className="text-left py-2.5 px-4 font-semibold text-[0.7rem] uppercase tracking-wider">Player</th>
                    <th className="text-left py-2.5 px-2 font-semibold text-[0.7rem] uppercase tracking-wider">Stat</th>
                    <th className="text-right py-2.5 px-2 font-semibold text-[0.7rem] uppercase tracking-wider">Line</th>
                    <th className="text-right py-2.5 px-2 font-semibold text-[0.7rem] uppercase tracking-wider">Proj</th>
                    <th className="text-right py-2.5 px-2 font-semibold text-[0.7rem] uppercase tracking-wider">Edge</th>
                    <th className="text-right py-2.5 px-2 font-semibold text-[0.7rem] uppercase tracking-wider hidden sm:table-cell">Prob</th>
                    <th className="text-center py-2.5 px-2 font-semibold text-[0.7rem] uppercase tracking-wider">Conf</th>
                    <th className="text-left py-2.5 px-2 font-semibold text-[0.7rem] uppercase tracking-wider">Pick</th>
                  </tr>
                </thead>
                <tbody>
                  <SampleRow player="Tarik Skubal" stat="Pitcher K's" line={7.5} proj={9.4} edge={1.9} prob={71} conf="high" pick="OVER" />
                  <SampleRow player="Aaron Judge" stat="Total Bases" line={1.5} proj={2.1} edge={0.6} prob={68} conf="high" pick="OVER" />
                  <SampleRow player="Luka Dončić" stat="Points" line={32.5} proj={35.2} edge={2.7} prob={64} conf="high" pick="OVER" />
                  <SampleRow player="Cooper Flagg" stat="Rebounds" line={9.5} proj={8.1} edge={-1.4} prob={59} conf="medium" pick="UNDER" />
                  <SampleRow player="Bobby Witt Jr." stat="Hits" line={1.5} proj={1.8} edge={0.3} prob={56} conf="medium" pick="OVER" blurred />
                </tbody>
              </table>
            </div>

            <div className="border-t border-border bg-secondary/30 px-5 py-3 flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs text-text3 flex items-center gap-1.5">
                <Lock size={12} />
                Sign up free to see today's actual picks
              </span>
              <Link to="/auth?plan=free" className="text-xs font-semibold text-primary hover:underline">
                Unlock Best Bets →
              </Link>
            </div>
          </div>
        </section>

        {/* ── Sports coverage ── */}
        <section className="max-w-[1100px] mx-auto px-5 pb-20">
          <div className="text-center mb-10">
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-primary mb-2">Coverage</p>
            <h2 className="font-serif text-3xl md:text-4xl gradient-title mb-3">
              Four sports. One model engine.
            </h2>
            <p className="text-text3 text-sm md:text-base max-w-xl mx-auto">
              Every projection runs through 10,000+ Monte Carlo simulations on top of a Bayesian-weighted model tuned for each sport.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <SportCard
              emoji="⚽"
              title="World Cup 2026"
              tagline="Match predictions, all tournament"
              bullets={[
                "Match result, totals, both teams to score",
                "Dixon-Coles model with Bayesian shrinkage",
                "Live odds, value flags, daily picks",
              ]}
              free
            />
            <SportCard
              emoji="🏀"
              title="NBA"
              tagline="Player props, all season"
              bullets={[
                "Points, rebounds, assists, PRA, 3PM",
                "Real-time injury minute redistribution",
                "Pace, opponent, and matchup modifiers",
              ]}
            />
            <SportCard
              emoji="⚾"
              title="MLB"
              tagline="Pitcher & batter props"
              bullets={[
                "Pitcher K's, hits allowed",
                "Batter hits, total bases, K's",
                "Confirmed lineups + platoon splits",
              ]}
            />
            <SportCard
              emoji="🏆"
              title="NCAAB"
              tagline="Including March Madness"
              bullets={[
                "Game spreads, totals, moneylines",
                "Conference tournament simulators",
                "Full bracket Monte Carlo",
              ]}
            />
          </div>
          <div className="text-center mt-6">
            <Link to="/world-cup-2026" className="text-sm font-semibold text-primary hover:underline">
              Explore the World Cup 2026 model →
            </Link>
          </div>
        </section>

        {/* ── How it works ── */}
        <section className="max-w-[1100px] mx-auto px-5 pb-20">
          <div className="text-center mb-10">
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-primary mb-2">How it works</p>
            <h2 className="font-serif text-3xl md:text-4xl gradient-title mb-3">
              From data to edge in three steps.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <StepCard
              num="01"
              icon={<BarChart3 size={20} />}
              title="We simulate every prop"
              body="Each player's matchup runs through 10,000+ Monte Carlo simulations using season averages, recent form, lineup data, park factors, and platoon splits — generating a full probability distribution, not a single guess."
            />
            <StepCard
              num="02"
              icon={<Target size={20} />}
              title="We compare to the book"
              body="Every projection is matched against live sportsbook lines and odds. We strip out the vig, calculate true probabilities, and surface where the market and our model disagree."
            />
            <StepCard
              num="03"
              icon={<Zap size={20} />}
              title="You see the edges"
              body="Bets are ranked by edge, probability, and EV%. Filter by stat, sport, or confidence tier. Sort by what matters to you. Every projection is one click from a full breakdown."
            />
          </div>
        </section>

        {/* ── Proof / results ── */}
        <section id="proof" className="max-w-[1100px] mx-auto px-5 pb-20 scroll-mt-12">
          <div className="bg-card border border-border rounded-2xl p-8 md:p-10">
            <div className="flex items-start justify-between flex-wrap gap-6 mb-8">
              <div>
                <p className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-primary mb-2">
                  Tracked daily
                </p>
                <h2 className="font-serif text-3xl md:text-4xl gradient-title mb-3">
                  Transparent, verifiable results.
                </h2>
                <p className="text-text3 text-sm md:text-base max-w-xl">
                  Every pick is logged and graded daily. We publish wins, losses, and ROI — so you know exactly how the model is performing before you trust it with your money.
                </p>
              </div>
              <Link
                to="/auth"
                className="px-6 py-3 rounded-xl text-sm font-semibold bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)] whitespace-nowrap"
              >
                View Recent Results →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ProofCard
                icon={<LineChart size={18} />}
                stat="Daily"
                label="Picks logged & graded"
                detail="Every Best Bet is recorded the moment it's published, then graded against final results."
              />
              <ProofCard
                icon={<BarChart3 size={18} />}
                stat="100%"
                label="Public performance log"
                detail="Win rate, ROI, and breakdown by confidence tier — all visible on the Results page."
              />
            </div>
          </div>
        </section>

        {/* ── Pricing ── */}
        <section id="pricing" className="max-w-[1200px] mx-auto px-5 pb-16 scroll-mt-12">
          <div className="text-center mb-10">
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-primary mb-2">Pricing</p>
            <h2 className="font-serif text-3xl md:text-4xl gradient-title mb-3">
              Start free. Upgrade when you're ready.
            </h2>
            <p className="text-text3 text-sm md:text-base max-w-xl mx-auto">
              No credit card required to try. Cancel anytime.
            </p>
          </div>

          <PricingCards onSelectPlan={handleSelect} />
        </section>

        {/* ── Final CTA ── */}
        <section className="max-w-[800px] mx-auto px-5 pb-20 text-center">
          <div className="bg-gradient-to-br from-card to-secondary border border-border rounded-2xl p-10">
            <h2 className="font-serif text-2xl md:text-3xl text-foreground mb-3">
              Ready to bet smarter?
            </h2>
            <p className="text-text3 text-sm mb-6 max-w-md mx-auto">
              Join thousands of bettors using simulation-based projections instead of gut feel.
            </p>
            <Link
              to="/auth?plan=free"
              className="inline-block px-8 py-3.5 rounded-xl text-base font-semibold bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)]"
            >
              Try Free Now
            </Link>
            <p className="text-text3 text-xs mt-3">No credit card required.</p>
          </div>
        </section>

        {/* ── FAQ ── */}
        <div className="px-5 pb-16">
          <FaqSection />
        </div>

        {/* ── Footer ── */}
        <footer className="border-t border-border max-w-[1200px] mx-auto px-5 py-8 mt-8 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-2.5">
            <img src={logo} alt="Prop Predictor" className="w-7 h-7 rounded-md" />
            <span className="text-text3 text-xs">© {new Date().getFullYear()} Prop Predictor. Bet responsibly.</span>
          </div>
          <div className="flex items-center gap-5 text-xs text-text3">
            <a
              href="https://www.instagram.com/prop.predictor/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors flex items-center gap-1.5"
            >
              <Instagram size={14} />
              Instagram
            </a>
            <a
              href="https://x.com/PropPredictorAI"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors flex items-center gap-1.5"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
              X
            </a>
            <a href="mailto:jake@theproppredictor.com" className="hover:text-foreground transition-colors">
              Contact
            </a>
          </div>
        </footer>
      </div>
    </>
  );
}

function SampleRow({
  player,
  stat,
  line,
  proj,
  edge,
  prob,
  conf,
  pick,
  blurred = false,
}: {
  player: string;
  stat: string;
  line: number;
  proj: number;
  edge: number;
  prob: number;
  conf: "high" | "medium" | "low";
  pick: "OVER" | "UNDER";
  blurred?: boolean;
}) {
  const confColor =
    conf === "high"
      ? "text-[hsl(var(--nba-green))] bg-[hsl(var(--nba-green))]/10 border-[hsl(var(--nba-green))]/30"
      : conf === "medium"
      ? "text-[hsl(var(--nba-yellow))] bg-[hsl(var(--nba-yellow))]/10 border-[hsl(var(--nba-yellow))]/30"
      : "text-text3 bg-secondary border-border";

  const probColor =
    prob >= 65
      ? "text-[hsl(var(--nba-green))]"
      : prob >= 55
      ? "text-[hsl(var(--nba-yellow))]"
      : "text-text2";

  return (
    <tr className={`border-b border-border/40 last:border-0 ${blurred ? "blur-[3px] select-none" : ""}`}>
      <td className="py-3 px-4 text-foreground font-medium">{player}</td>
      <td className="py-3 px-2 text-text2 text-xs">{stat}</td>
      <td className="py-3 px-2 text-right text-text2">{line}</td>
      <td className="py-3 px-2 text-right text-foreground font-semibold">{proj.toFixed(1)}</td>
      <td className={`py-3 px-2 text-right font-semibold ${edge >= 0 ? "text-[hsl(var(--nba-green))]" : "text-[hsl(var(--nba-red))]"}`}>
        {edge >= 0 ? "+" : ""}
        {edge.toFixed(1)}
      </td>
      <td className={`py-3 px-2 text-right font-semibold hidden sm:table-cell ${probColor}`}>
        {prob}%
      </td>
      <td className="py-3 px-2 text-center">
        <span className={`text-[0.6rem] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${confColor}`}>
          {conf}
        </span>
      </td>
      <td className="py-3 px-2 text-foreground font-semibold text-xs">{pick}</td>
    </tr>
  );
}

function SportCard({
  emoji,
  title,
  tagline,
  bullets,
  free = false,
}: {
  emoji: string;
  title: string;
  tagline: string;
  bullets: string[];
  free?: boolean;
}) {
  return (
    <div className={`bg-card border rounded-2xl p-6 transition-all hover:-translate-y-0.5 ${free ? "border-primary shadow-[0_0_30px_hsl(var(--primary)/0.1)]" : "border-border hover:border-border2"}`}>
      <div className="flex items-start justify-between mb-3">
        <div className="text-3xl">{emoji}</div>
        {free && (
          <span className="text-[0.6rem] font-bold uppercase tracking-wider text-primary bg-primary/10 border border-primary/30 px-2 py-0.5 rounded-md">
            Free Beta
          </span>
        )}
      </div>
      <h3 className="font-serif text-2xl text-foreground mb-1">{title}</h3>
      <p className="text-text3 text-xs uppercase tracking-wider font-semibold mb-4">{tagline}</p>
      <ul className="space-y-2">
        {bullets.map((b) => (
          <li key={b} className="flex items-start gap-2 text-sm text-text2">
            <span className="text-primary mt-0.5">·</span>
            {b}
          </li>
        ))}
      </ul>
    </div>
  );
}

function StepCard({
  num,
  icon,
  title,
  body,
}: {
  num: string;
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="bg-card border border-border rounded-2xl p-6 relative overflow-hidden">
      <span className="absolute top-3 right-4 text-5xl font-serif text-primary/10 leading-none select-none">
        {num}
      </span>
      <div className="text-primary mb-4 relative">{icon}</div>
      <h3 className="font-serif text-xl text-foreground mb-2 relative">{title}</h3>
      <p className="text-text3 text-sm leading-relaxed relative">{body}</p>
    </div>
  );
}

function ProofCard({
  icon,
  stat,
  label,
  detail,
}: {
  icon: React.ReactNode;
  stat: string;
  label: string;
  detail: string;
}) {
  return (
    <div className="bg-secondary/40 border border-border rounded-xl p-5">
      <div className="flex items-center gap-2 text-primary mb-2">{icon}</div>
      <div className="text-3xl font-serif text-foreground mb-1">{stat}</div>
      <div className="text-xs text-text2 font-semibold mb-2">{label}</div>
      <p className="text-text3 text-xs leading-relaxed">{detail}</p>
    </div>
  );
}
