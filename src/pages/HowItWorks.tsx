import { AppNavigation } from "@/components/AppNavigation";
import { AccountMenu } from "@/components/AccountMenu";
import { Seo } from "@/components/Seo";
import logo from "@/assets/logo.png";
import {
  Instagram,
  TrendingUp,
  LineChart,
  Layers,
  Trophy,
  CircleDot,
  Target,
  Zap,
  ArrowRight,
  Sparkles,
  BarChart3,
  Trophy as TrophyIcon,
  Clock,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { LucideIcon } from "lucide-react";

/* ---------- small building blocks ---------- */

const Pill = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-text2">
    {children}
  </span>
);

const SectionHeading = ({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
}) => (
  <div className="mb-8 text-center">
    {eyebrow && (
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
        {eyebrow}
      </p>
    )}
    <h2 className="font-serif text-2xl md:text-3xl gradient-title">{title}</h2>
    {subtitle && (
      <p className="mx-auto mt-3 max-w-2xl text-sm text-text2 leading-relaxed">
        {subtitle}
      </p>
    )}
  </div>
);

const FeatureCard = ({
  icon: Icon,
  title,
  children,
  tag,
}: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
  tag?: string;
}) => (
  <div className="group rounded-2xl border border-border bg-card p-5 transition-all hover:border-border2">
    <div className="mb-3 flex items-center gap-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10 text-accent">
        <Icon size={18} />
      </span>
      <h3 className="font-serif text-lg text-foreground">{title}</h3>
      {tag && (
        <span className="ml-auto rounded-full bg-accent/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
          {tag}
        </span>
      )}
    </div>
    <p className="text-sm text-text2 leading-relaxed">{children}</p>
  </div>
);

const SportBlock = ({
  icon: Icon,
  sport,
  status,
  statusTone = "live",
  children,
}: {
  icon: LucideIcon;
  sport: string;
  status: string;
  statusTone?: "live" | "limited" | "soon";
  children: React.ReactNode;
}) => {
  const toneClass =
    statusTone === "live"
      ? "bg-[hsl(var(--nba-green))]/15 text-[hsl(var(--nba-green))]"
      : statusTone === "limited"
      ? "bg-[hsl(var(--nba-yellow))]/15 text-[hsl(var(--nba-yellow))]"
      : "bg-muted text-text3";
  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-foreground">
          <Icon size={20} />
        </span>
        <h3 className="font-serif text-xl text-foreground">{sport}</h3>
        <span
          className={`ml-auto rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wide ${toneClass}`}
        >
          {status}
        </span>
      </div>
      <div className="space-y-3 text-sm text-text2 leading-relaxed">{children}</div>
    </div>
  );
};

const Feat = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex gap-2.5">
    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
    <p>
      <span className="font-semibold text-foreground">{label} — </span>
      {children}
    </p>
  </div>
);

const Step = ({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
}) => (
  <div className="flex gap-4">
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-card font-serif text-sm text-accent">
      {n}
    </span>
    <div>
      <h4 className="mb-1 text-sm font-semibold text-foreground">{title}</h4>
      <p className="text-sm text-text2 leading-relaxed">{children}</p>
    </div>
  </div>
);

/* ---------- page ---------- */

export default function HowItWorks() {
  return (
    <>
      <Seo
        title="How It Works — Sports Analytics & Simulation Platform"
        description="Prop Predictor is a data-driven sports analytics platform. See how our simulations and dual market + model edge approach help you find value across MLB, NBA, NCAAB, and World Cup."
        path="/how-it-works"
      />
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />
      <div className="glow-orb glow-orb-blue" />

      <div className="relative z-[1] min-h-screen px-5 py-8">
        {/* top bar */}
        <div className="mx-auto mb-6 flex max-w-5xl items-center justify-between">
          <img src={logo} alt="Prop Predictor logo" className="h-9 w-9 rounded-lg" />
          <div className="flex items-center gap-3">
            <a
              href="https://www.instagram.com/prop.predictor/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-text3 transition-colors hover:text-foreground"
              aria-label="Instagram"
            >
              <Instagram size={22} />
            </a>
            <a
              href="https://x.com/PropPredictorAI"
              target="_blank"
              rel="noopener noreferrer"
              className="text-text3 transition-colors hover:text-foreground"
              aria-label="X"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </a>
            <AccountMenu />
          </div>
        </div>

        <AppNavigation />

        <main className="mx-auto max-w-5xl">
          {/* HERO */}
          <section className="mb-16 text-center animate-fade-up">
            <div className="mb-5 flex justify-center">
              <Pill>
                <Sparkles size={13} className="text-accent" /> Advanced sports analytics
              </Pill>
            </div>
            <h1 className="mx-auto max-w-3xl font-serif text-4xl leading-tight md:text-5xl gradient-title">
              We're not a picks service. We're a research engine for smarter bettors.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base text-text2 leading-relaxed">
              Prop Predictor runs data-driven simulations across every game on the board to
              surface where the market may be mispriced. No tout plays, no guarantees —
              just transparent probabilities, projections, and edges so you can do better
              research in minutes instead of hours.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-2.5">
              <Pill>
                <BarChart3 size={13} className="text-accent" /> Thousands of simulations per game
              </Pill>
              <Pill>
                <Layers size={13} className="text-accent" /> Market EV + Model EV
              </Pill>
              <Pill>
                <Target size={13} className="text-accent" /> Built for value, not volume
              </Pill>
            </div>
          </section>

          {/* DUAL EDGE PHILOSOPHY */}
          <section className="mb-16">
            <SectionHeading
              eyebrow="The core idea"
              title="Two views of the same bet"
              subtitle="Most tools give you one angle. We combine a top-down read of the whole market with a bottom-up simulation of the player or matchup — and only get excited when both point the same way."
            />
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-border bg-card p-6">
                <div className="mb-3 flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[hsl(var(--nba-blue))]/15 text-[hsl(var(--nba-blue))]">
                    <TrendingUp size={18} />
                  </span>
                  <h3 className="font-serif text-lg text-foreground">Top-down: Market EV</h3>
                </div>
                <p className="text-sm text-text2 leading-relaxed">
                  We pull pricing from every major US sportsbook we track, strip out the vig,
                  and build a consensus of what the broader market truly believes. When one
                  book hangs a number that's out of step with everyone else, that gap is a
                  line-shopping edge — and Market EV measures it for you.
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-6">
                <div className="mb-3 flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/15 text-accent">
                    <LineChart size={18} />
                  </span>
                  <h3 className="font-serif text-lg text-foreground">Bottom-up: Model EV</h3>
                </div>
                <p className="text-sm text-text2 leading-relaxed">
                  Independently, our simulation engine projects each outcome from the ground up
                  using player rates, matchups, form, lineups, and game context. Model EV
                  compares our own probability to the price you can actually bet — completely
                  ignoring what the market thinks.
                </p>
              </div>
            </div>
            <div className="mt-4 flex items-start gap-3 rounded-2xl border border-accent/30 bg-accent/5 p-5">
              <Zap size={18} className="mt-0.5 shrink-0 text-accent" />
              <p className="text-sm text-text2 leading-relaxed">
                <span className="font-semibold text-foreground">
                  Where both agree is where the edge lives.
                </span>{" "}
                A bet that looks strong from the market's perspective <em>and</em> from our own
                model is far more trustworthy than one that only looks good from a single angle.
                This dual-confirmation approach is what makes our research different.
              </p>
            </div>
          </section>

          {/* SPORTS */}
          <section className="mb-16">
            <SectionHeading
              eyebrow="What we cover"
              title="Every product, one platform"
              subtitle="Each sport has its own models and tools, all built on the same simulation-first foundation."
            />

            <div className="space-y-4">
              {/* MLB */}
              <SportBlock icon={CircleDot} sport="MLB" status="Live" statusTone="live">
                <p>
                  Our deepest sport — three connected tools for the baseball board, refreshed
                  daily with confirmed lineups, park context, and recent form.
                </p>
                <Feat label="Player Props">
                  Pitcher strikeouts and hits, plus batter hits, total bases, and strikeouts —
                  each with a projection, hit probability, and edge versus the book.
                </Feat>
                <Feat label="Home Run Model">
                  A dedicated model ranking every hitter's chance to go yard, blending power
                  profile, the pitcher they're facing, and ballpark factors.
                </Feat>
                <Feat label="Parlay Builder (1+ Hit Cheatsheet)">
                  Build smarter same-game and cross-game slips with multi-book consensus
                  pricing, a Market EV line-shopping signal, the best available odds, and a
                  blended grade — combining the top-down and bottom-up edge in one view.
                </Feat>
              </SportBlock>

              {/* NBA */}
              <SportBlock icon={Target} sport="NBA" status="Live" statusTone="live">
                <p>
                  Simulation-based projections for the full prop menu — points, rebounds,
                  assists, PRA, threes, and more.
                </p>
                <Feat label="What drives the numbers">
                  Season form and recent games, projected minutes, pace and matchup context,
                  and real-time injury-based minute redistribution so the projection reflects
                  who's actually on the floor.
                </Feat>
                <Feat label="Best Bets + Manual Predictor">
                  Scan a ranked, filterable board of the day's strongest spots, or run your own
                  player-versus-matchup projection with a full outcome distribution and
                  +EV math.
                </Feat>
              </SportBlock>

              {/* NCAAB */}
              <SportBlock icon={BarChart3} sport="NCAAB" status="Live" statusTone="live">
                <p>
                  Game-level simulation for college basketball, plus the tools that make March
                  the most fun month of the year.
                </p>
                <Feat label="Matchup engine">
                  Tempo and efficiency-driven simulations of spreads, totals, and game outcomes
                  for the day's slate.
                </Feat>
                <Feat label="Bracket simulators">
                  Run full conference tournament and March Madness brackets thousands of times
                  to see each team's real odds to advance, upset potential, and where the value
                  hides on the board.
                </Feat>
              </SportBlock>

              {/* World Cup */}
              <SportBlock
                icon={TrophyIcon}
                sport="World Cup 2026"
                status="Limited Edition"
                statusTone="limited"
              >
                <p>
                  A special, limited-run product built for the tournament — daily match
                  modeling powered by our own simulation engine and refreshed odds.
                </p>
                <Feat label="Match modeling">
                  Win/draw/loss probabilities, projected scorelines, and goal distributions for
                  every fixture, with visual heatmaps of likely results.
                </Feat>
                <Feat label="Full bracket simulation — coming soon">
                  Simulate the entire 48-team field through the knockout rounds to track every
                  nation's live odds to reach each stage and lift the trophy.
                </Feat>
              </SportBlock>

              {/* Coming soon */}
              <div className="rounded-2xl border border-dashed border-border2 bg-card/50 p-6">
                <div className="mb-4 flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-text3">
                    <Clock size={20} />
                  </span>
                  <h3 className="font-serif text-xl text-foreground">On the roadmap</h3>
                  <span className="ml-auto rounded-full bg-muted px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-text3">
                    Coming soon
                  </span>
                </div>
                <p className="mb-4 text-sm text-text2 leading-relaxed">
                  We're actively building the data pipelines and models to bring the same
                  simulation-first approach to more sports.
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <Pill>
                    <Trophy size={13} className="text-text3" /> WNBA
                  </Pill>
                  <Pill>
                    <Trophy size={13} className="text-text3" /> NFL
                  </Pill>
                  <Pill>
                    <Trophy size={13} className="text-text3" /> NCAAF
                  </Pill>
                </div>
              </div>
            </div>
          </section>

          {/* HOW TO USE */}
          <section className="mb-16">
            <SectionHeading
              eyebrow="Your workflow"
              title="How to use it to bet smarter"
              subtitle="The platform is built to compress hours of research into a few focused minutes."
            />
            <div className="grid gap-6 rounded-2xl border border-border bg-card p-6 md:grid-cols-2">
              <Step n={1} title="Start with the board">
                Open the sport you're betting and scan the ranked list. Everything is sorted so
                the strongest spots float to the top — beginners can stop here.
              </Step>
              <Step n={2} title="Check both edges">
                Look for plays where Model EV and Market EV agree. That dual confirmation is
                your highest-confidence signal that a number is off.
              </Step>
              <Step n={3} title="Line-shop the best price">
                Use the best-odds and per-book comparison to make sure you're getting the
                strongest available number — small price differences compound over time.
              </Step>
              <Step n={4} title="Add your own context">
                We give you the math; you add the judgment. Confirm late injury news, weather,
                and lineup changes before you place a bet.
              </Step>
              <Step n={5} title="Run a custom projection">
                Want to test a specific player or matchup? Use the manual predictors to simulate
                it yourself and see the full range of outcomes.
              </Step>
              <Step n={6} title="Bet disciplined, over volume">
                Edges are small by nature. Consistent stakes and patience over enough bets are
                what turn a real edge into real profit.
              </Step>
            </div>
          </section>

          {/* THE MATH OF EDGE */}
          <section className="mb-16">
            <SectionHeading
              eyebrow="Why edges matter"
              title="Small advantages compound fast"
              subtitle="At standard -110 odds you only need to hit 52.4% to break even. Everything above that is profit over time — which is why we obsess over finding value, not chasing big nights."
            />
            <div className="grid gap-2">
              {[
                { wr: "53%", profit: "+$200", roi: "+1.0%" },
                { wr: "55%", profit: "+$1,000", roi: "+5.0%" },
                { wr: "57%", profit: "+$2,800", roi: "+14.0%" },
                { wr: "59%", profit: "+$4,600", roi: "+23.0%" },
                { wr: "60%", profit: "+$5,400", roi: "+27.0%" },
              ].map((row) => (
                <div
                  key={row.wr}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-muted/40 px-4 py-2.5 text-sm"
                >
                  <span className="w-28 font-semibold text-foreground">{row.wr} win rate</span>
                  <span className="text-[hsl(var(--nba-green))]">Profit: {row.profit}</span>
                  <span className="text-text3">|</span>
                  <span className="text-text3">ROI: {row.roi}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-center text-xs text-text3">
              Illustrative figures based on 1,000 bets at $20 each, -110 odds.
            </p>
          </section>

          {/* CTA */}
          <section className="mb-12">
            <div className="rounded-3xl border border-border bg-gradient-to-b from-card to-secondary/40 p-8 text-center md:p-10">
              <h2 className="font-serif text-2xl md:text-3xl gradient-title">
                Do better research, in less time
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-text2 leading-relaxed">
                Jump into the live boards and start finding spots where the market and the model
                agree.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  to="/"
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-md transition-all hover:opacity-90"
                >
                  Explore MLB <ArrowRight size={16} />
                </Link>
                <Link
                  to="/pricing"
                  className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground transition-all hover:border-border2"
                >
                  View Plans
                </Link>
              </div>
              <p className="mt-6 text-xs text-text3">
                Questions?{" "}
                <a
                  href="mailto:jake@theproppredictor.com"
                  className="text-accent hover:underline"
                >
                  jake@theproppredictor.com
                </a>
              </p>
            </div>
          </section>
        </main>
      </div>
    </>
  );
}
