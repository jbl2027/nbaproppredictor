import { Link } from "react-router-dom";
import { Seo } from "@/components/Seo";
import { FIXTURES } from "@/lib/worldcup/fixtures";
import { getFlagUrl } from "@/lib/worldcup/countryFlags";
import logo from "@/assets/logo.png";
import { Instagram, Target, BarChart3, Zap, Lock } from "lucide-react";

function PreviewFlag({ team, size = 16 }: { team: string; size?: number }) {
  const url = getFlagUrl(team);
  if (!url) return null;
  return (
    <img
      src={url}
      alt={`${team} flag`}
      width={size}
      height={size}
      className="inline-block rounded-sm object-cover shrink-0 align-text-bottom"
      style={{ width: size, height: size }}
      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
    />
  );
}

const TOURNAMENT_START = "2026-06-11";
const TOURNAMENT_END = "2026-07-19";

function formatMatchDate(iso: string) {
  // Parse 'yyyy-MM-dd' without timezone offset.
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export default function WorldCupPreview() {
  const totalMatches = FIXTURES.length;
  const teams = Array.from(
    new Set(FIXTURES.flatMap((f) => [f.home, f.away])),
  ).sort();
  const firstMatches = FIXTURES.slice(0, 12);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "SportsEvent",
      name: "FIFA World Cup 2026",
      sport: "Soccer",
      startDate: TOURNAMENT_START,
      endDate: TOURNAMENT_END,
      description:
        "World Cup 2026 match predictions powered by a Dixon-Coles model with Bayesian shrinkage — match results, totals, both teams to score, live odds and daily value picks.",
      location: {
        "@type": "Place",
        name: "United States, Canada & Mexico",
      },
      organizer: {
        "@type": "Organization",
        name: "FIFA",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: "https://theproppredictor.com/",
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "World Cup 2026",
          item: "https://theproppredictor.com/world-cup-2026",
        },
      ],
    },
  ];

  return (
    <>
      <Seo
        title="World Cup 2026 Predictions — Dixon-Coles Match Model"
        description="FIFA World Cup 2026 match predictions: 1X2 results, over/under 2.5 goals, both teams to score, live odds and daily value picks. Powered by a Dixon-Coles Poisson model with Bayesian shrinkage."
        path="/world-cup-2026"
        ogType="website"
        jsonLd={jsonLd}
      />
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />
      <div className="glow-orb glow-orb-blue" />

      <div className="min-h-screen relative z-[1]">
        {/* ── Top nav ── */}
        <nav className="max-w-[1200px] mx-auto px-5 py-5 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <img src={logo} alt="Prop Predictor logo" className="w-9 h-9 rounded-lg" />
            <span className="font-serif text-lg text-foreground tracking-tight">Prop Predictor</span>
          </Link>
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
            <Link to="/auth" className="text-sm text-text2 hover:text-foreground transition-colors">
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
        <header className="max-w-[1200px] mx-auto px-5 pt-12 pb-12 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/30 mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            <span className="text-xs font-semibold text-primary tracking-wide">
              ⚽ June 11 – July 19, 2026 · USA · Canada · Mexico
            </span>
          </div>

          <h1 className="font-serif text-4xl md:text-6xl font-normal tracking-tight gradient-title mb-5 max-w-3xl mx-auto leading-[1.1]">
            World Cup 2026 match predictions.
          </h1>
          <p className="text-text2 text-base md:text-lg max-w-2xl mx-auto leading-relaxed mb-8">
            Every {totalMatches} group-stage match modeled with a Dixon-Coles Poisson engine and Bayesian
            shrinkage — match result (1X2), over/under 2.5 goals, both teams to score, scoreline heatmaps,
            and value picks against live sportsbook odds.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center items-center mb-3">
            <Link
              to="/auth?plan=free"
              className="w-full sm:w-auto px-7 py-3.5 rounded-xl text-base font-semibold bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)]"
            >
              See Live Predictions — Free
            </Link>
            <Link
              to="/"
              className="w-full sm:w-auto px-7 py-3.5 rounded-xl text-base font-semibold bg-card border border-border text-foreground hover:bg-secondary transition-all"
            >
              Explore all sports →
            </Link>
          </div>
          <p className="text-text3 text-xs mt-2">
            {teams.length} nations · {totalMatches} group-stage matches · updated daily through the tournament
          </p>
        </header>

        {/* ── How the model works ── */}
        <section className="max-w-[1100px] mx-auto px-5 pb-16">
          <div className="text-center mb-10">
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-primary mb-2">The model</p>
            <h2 className="font-serif text-3xl md:text-4xl gradient-title mb-3">
              How the World Cup 2026 model works.
            </h2>
            <p className="text-text3 text-sm md:text-base max-w-xl mx-auto">
              The same disciplined, probability-first approach behind our NBA, MLB, and NCAAB models — tuned for soccer.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FeatureCard
              icon={<BarChart3 size={20} />}
              title="Dixon-Coles engine"
              body="Each team's attack and defense ratings feed a Poisson scoreline model with the Dixon-Coles low-score correction, producing a full probability grid for every result."
            />
            <FeatureCard
              icon={<Target size={20} />}
              title="Bayesian shrinkage"
              body="Ratings are shrunk toward the field to avoid over-reacting to small samples — giving stable, well-calibrated probabilities for 1X2, totals, and both teams to score."
            />
            <FeatureCard
              icon={<Zap size={20} />}
              title="Value vs. the book"
              body="Model probabilities are compared against live sportsbook odds. We strip the vig, compute edges, and flag the best value pick for each match."
            />
          </div>
        </section>

        {/* ── Fixtures preview ── */}
        <section className="max-w-[1000px] mx-auto px-5 pb-16">
          <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-[0_0_60px_hsl(var(--primary)/0.1)]">
            <div className="border-b border-border px-5 py-3 flex items-center justify-between flex-wrap gap-2">
              <span className="text-[0.7rem] font-bold uppercase tracking-[0.12em] text-text3">
                Opening fixtures · Group stage
              </span>
              <span className="text-[0.65rem] font-bold uppercase tracking-wider text-primary bg-primary/10 border border-primary/30 px-2 py-0.5 rounded-md">
                {totalMatches} matches
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-text3 border-b border-border/70">
                    <th className="text-left py-2.5 px-4 font-semibold text-[0.7rem] uppercase tracking-wider">Date</th>
                    <th className="text-left py-2.5 px-2 font-semibold text-[0.7rem] uppercase tracking-wider">Match</th>
                    <th className="text-left py-2.5 px-2 font-semibold text-[0.7rem] uppercase tracking-wider hidden sm:table-cell">Venue</th>
                  </tr>
                </thead>
                <tbody>
                  {firstMatches.map((f, i) => (
                    <tr key={`${f.date}-${f.home}-${f.away}-${i}`} className="border-b border-border/40 last:border-0">
                      <td className="py-3 px-4 text-text2 whitespace-nowrap">{formatMatchDate(f.date)}</td>
                      <td className="py-3 px-2 text-foreground font-medium">
                        <span className="inline-flex items-center gap-1"><PreviewFlag team={f.home} /> {f.home}</span>
                        <span className="text-text3 mx-1">vs</span>
                        <span className="inline-flex items-center gap-1"><PreviewFlag team={f.away} /> {f.away}</span>
                      </td>
                      <td className="py-3 px-2 text-text3 hidden sm:table-cell">{f.venue_country}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border-t border-border bg-secondary/30 px-5 py-3 flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs text-text3 flex items-center gap-1.5">
                <Lock size={12} />
                Sign up free to see model predictions, odds, and value picks for every match
              </span>
              <Link to="/auth?plan=free" className="text-xs font-semibold text-primary hover:underline">
                Unlock predictions →
              </Link>
            </div>
          </div>
        </section>

        {/* ── Markets covered ── */}
        <section className="max-w-[1100px] mx-auto px-5 pb-16">
          <div className="text-center mb-10">
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-primary mb-2">Markets</p>
            <h2 className="font-serif text-3xl md:text-4xl gradient-title mb-3">
              Every market that matters.
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            <MarketCard title="Match result (1X2)" body="Win, draw, or loss probabilities for every group-stage match." />
            <MarketCard title="Over / under 2.5 goals" body="Total-goals probabilities with full goal-distribution charts." />
            <MarketCard title="Both teams to score" body="BTTS yes/no probabilities derived from the scoreline grid." />
            <MarketCard title="Scoreline heatmaps" body="A 6×6 grid showing the most likely exact scorelines." />
            <MarketCard title="Live odds & edges" body="Model probability vs. sportsbook implied probability, vig-free." />
            <MarketCard title="Daily value picks" body="The single best-value outcome flagged for each match." />
          </div>
        </section>

        {/* ── Final CTA ── */}
        <section className="max-w-[800px] mx-auto px-5 pb-20 text-center">
          <div className="bg-gradient-to-br from-card to-secondary border border-border rounded-2xl p-10">
            <h2 className="font-serif text-2xl md:text-3xl text-foreground mb-3">
              Ready for World Cup 2026?
            </h2>
            <p className="text-text3 text-sm mb-6 max-w-md mx-auto">
              Get model-backed predictions for all {totalMatches} group-stage matches — plus NBA, MLB, and NCAAB player props.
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

        {/* ── Footer ── */}
        <footer className="border-t border-border max-w-[1200px] mx-auto px-5 py-8 mt-8 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-2.5">
            <img src={logo} alt="Prop Predictor logo" className="w-7 h-7 rounded-md" />
            <span className="text-text3 text-xs">© {new Date().getFullYear()} Prop Predictor. Bet responsibly.</span>
          </div>
          <div className="flex items-center gap-5 text-xs text-text3">
            <Link to="/" className="hover:text-foreground transition-colors">Home</Link>
            <Link to="/pricing" className="hover:text-foreground transition-colors">Pricing</Link>
            <a href="mailto:jake@theproppredictor.com" className="hover:text-foreground transition-colors">Contact</a>
          </div>
        </footer>
      </div>
    </>
  );
}

function FeatureCard({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="bg-card border border-border rounded-2xl p-6">
      <div className="text-primary mb-4">{icon}</div>
      <h3 className="font-serif text-xl text-foreground mb-2">{title}</h3>
      <p className="text-text3 text-sm leading-relaxed">{body}</p>
    </div>
  );
}

function MarketCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="bg-secondary/40 border border-border rounded-xl p-5">
      <h3 className="text-sm font-semibold text-foreground mb-1.5">{title}</h3>
      <p className="text-text3 text-xs leading-relaxed">{body}</p>
    </div>
  );
}
