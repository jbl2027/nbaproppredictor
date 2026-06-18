import { Helmet } from "react-helmet-async";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { isValidElement, Children, type ReactNode } from "react";

function answerToText(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(answerToText).join(" ");
  if (isValidElement(node)) {
    const children = (node.props as { children?: ReactNode })?.children;
    return Children.toArray(children).map(answerToText).join(" ");
  }
  return "";
}

const faqs = [
  {
    q: "What is Prop Predictor?",
    a: "Prop Predictor is a simulation-based sports analytics platform that projects player props and game outcomes using Monte Carlo simulations and Bayesian statistical models. We currently cover NBA, MLB, and NCAAB — generating probabilities, projections, and edges so you can see exactly where the model thinks sportsbooks have mispriced lines.",
  },
  {
    q: "How are the projections calculated?",
    a: (
      <>
        Every projection runs through thousands of Monte Carlo simulations on top of a Bayesian-weighted statistical model. Different sports use different inputs, but the framework is the same.
        <br /><br /><strong>NBA model factors:</strong>
        <ul className="list-disc pl-5 mt-2 space-y-1">
          <li>Season averages and recent form (last 5 games)</li>
          <li>Projected minutes and pace adjustments</li>
          <li>Opponent matchup modifiers (defense vs position, etc.)</li>
          <li>Real-time injury-based minute redistribution</li>
          <li>Vegas spread and total context</li>
        </ul>
        <br /><strong>MLB model factors:</strong>
        <ul className="list-disc pl-5 mt-2 space-y-1">
          <li>Bayesian regression of pitcher and batter rates (with stabilization weights from FanGraphs research)</li>
          <li>Multi-season blending — current year is weighted against prior years based on sample size</li>
          <li>Confirmed lineup data with platoon splits (L/R)</li>
          <li>Park factors for K's and hits</li>
          <li>Recent-form weighting (last 5 starts for pitchers)</li>
          <li>Pitcher-vs-team matchup history</li>
          <li>log5 method to combine batter and pitcher rates</li>
        </ul>
        <br /><strong>NCAAB model factors:</strong>
        <ul className="list-disc pl-5 mt-2 space-y-1">
          <li>Adjusted offensive and defensive efficiency</li>
          <li>Four Factors (eFG%, TOV%, ORB%, FT rate)</li>
          <li>Tempo and possession-level matchup simulation</li>
        </ul>
        <p className="mt-3">All inputs feed into thousands of simulated games to produce a probability distribution — not a single point estimate. That's how we generate confidence tiers and identify mispriced lines.</p>
      </>
    ),
  },
  {
    q: 'What does "edge" mean?',
    a: (
      <>
        Edge is the difference between the model's projected statistic and the sportsbook line.
        <br /><br />Example:
        <ul className="list-none pl-0 mt-2 space-y-0.5 text-text2">
          <li>Sportsbook Line: 14.5 points</li>
          <li>Model Projection: 16.5 points</li>
          <li>Edge: +2.0</li>
        </ul>
        <p className="mt-2">Bigger edges suggest the line may be mispriced. Edge is one of two key signals — the other is probability, which tells you how often the model expects the projection to clear the line. Both matter: a +3.0 edge with a 53% probability is very different from a +1.0 edge with a 68% probability.</p>
      </>
    ),
  },
  {
    q: "What is +EV Mode?",
    a: (
      <>
        +EV Mode is a toggle on the Best Bets page that adds true expected-value math on top of every projection.
        <br /><br />When enabled, you'll see four extra columns:
        <ul className="list-disc pl-5 mt-2 space-y-1">
          <li><strong>Fair Odds</strong> — what the sportsbook line "should" be priced at, based on our model</li>
          <li><strong>Book Odds</strong> — the actual sportsbook price</li>
          <li><strong>No-Vig Implied</strong> — the sportsbook's true probability after we strip out the vig</li>
          <li><strong>EV%</strong> — your expected return per dollar wagered</li>
        </ul>
        <p className="mt-2">Toggle between American and Decimal odds, sort by EV%, and surface the bets where our model and the book disagree most. This is how serious bettors think — beyond just edge, you want positive expected value.</p>
      </>
    ),
  },
  {
    q: "What sports are supported?",
    a: (
      <>
        We currently cover three sports with full models live:
        <ul className="list-disc pl-5 mt-2 space-y-1">
          <li><strong>NBA</strong> — points, rebounds, assists, PRA, threes, and more</li>
          <li><strong>MLB</strong> — pitcher strikeouts, hits allowed, batter hits, total bases, and batter strikeouts</li>
          <li><strong>NCAAB</strong> — game outcomes, spreads, totals, plus full conference tournament and March Madness bracket simulators</li>
        </ul>
        <p className="mt-2">Additional sports and prop types are added regularly.</p>
      </>
    ),
  },
  {
    q: "Are MLB props included?",
    a: "Yes. MLB pitcher and batter props are part of the regular Best Bets board and follow the same access rules as NBA — Free users see the top pick, Pro unlocks Medium/Low confidence plus one High, and Premium unlocks every confidence tier across all sports.",
  },
  {
    q: "Is this a picks service?",
    a: "No. Prop Predictor is a sports analytics and research platform, not a tout service. We don't sell guaranteed plays — we run data-driven simulations and combine a top-down market read with our own bottom-up model to surface where lines may be mispriced. You bring the judgment and bankroll discipline; we speed up the research and show you where the value is.",
  },
  {
    q: "What is included in the Free plan?",
    a: (
      <>
        The Free plan lets you try the platform with no credit card required:
        <ul className="list-disc pl-5 mt-2 space-y-1">
          <li>5 NBA simulations per day</li>
          <li>3 NCAAB simulations per day</li>
          <li>Top-ranked Best Bet visible</li>
          <li>Top-ranked MLB Best Bet visible</li>
          <li>Option to buy extra simulations one-time (25 for $4.99 or 50 for $9.99)</li>
        </ul>
      </>
    ),
  },
  {
    q: "What is included in Pro ($9.99/mo)?",
    a: (
      <>
        Pro is for users who want regular betting volume from the model:
        <ul className="list-disc pl-5 mt-2 space-y-1">
          <li>Unlimited simulations across all sports</li>
          <li>Medium and Low confidence Best Bets unlocked</li>
          <li>One High confidence Best Bet visible per day</li>
          <li>Full projection breakdowns for every player prop</li>
          <li>+EV Mode with fair odds and EV% calculations</li>
        </ul>
        <p className="mt-2">If you bet a few props a day, this is the right tier.</p>
      </>
    ),
  },
  {
    q: "What is included in Premium ($19.99/mo)?",
    a: (
      <>
        Premium is the full version — everything we build, unlocked:
        <ul className="list-disc pl-5 mt-2 space-y-1">
          <li>Everything in Pro</li>
          <li>All High confidence Best Bets (Pro only shows one)</li>
          <li>Complete Best Bets table — every prop, every confidence tier, every filter</li>
          <li>Full NCAAB suite including March Madness bracket and conference tournament simulators</li>
          <li>Early access to new sports, models, and tools as they launch</li>
        </ul>
        <p className="mt-2">This is our most popular tier — bettors who want every edge the model finds choose Premium.</p>
      </>
    ),
  },
  {
    q: "Can I earn free Premium access?",
    a: (
      <>
        Yes — through our affiliate program. If you have at least 5,000 followers on X, Instagram, TikTok, or YouTube and post sports betting or sports analytics content, you can apply to receive:
        <ul className="list-disc pl-5 mt-2 space-y-1">
          <li>Free Premium subscription</li>
          <li>A personal discount code to share with your audience (with commissions on every signup)</li>
          <li>Access to the full model for your own content</li>
        </ul>
        <p className="mt-2">Apply via the "Earn Free Premium" button on the pricing page, or email jake@theproppredictor.com directly.</p>
      </>
    ),
  },
  {
    q: "Why are some projections different from sportsbook lines?",
    a: "Sportsbooks set lines to balance betting action and manage risk — not to publish a pure statistical projection. They build in vig (typically 4–10% per market) and shade lines toward public sentiment. Our model ignores all of that and focuses purely on the data: player rates, matchup context, lineups, parks, recent form. That's why disagreements show up — and that's exactly where edge comes from.",
  },
  {
    q: "Is this guaranteed to win?",
    a: "No model can guarantee wins, and anyone who tells you otherwise is selling something dangerous. Prop Predictor identifies positive expected-value opportunities based on probabilities — but variance is real, and even strong edges lose in the short term. Long-term profit comes from disciplined bankroll management, betting at consistent stakes, and trusting the math over enough volume for the edge to play out. We provide the projections; how you bet them is up to you.",
  },
  {
    q: "Do I need betting experience to use it?",
    a: "Not at all. The Best Bets page is sortable, filterable, and ranks every prop by edge and confidence — beginners can simply look at the top of the list. More experienced bettors can dig into individual projections, distributions, recent form data, platoon splits, and EV calculations. The depth is there if you want it; the simplicity is there if you don't.",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. Subscriptions can be canceled at any time directly from your account, and you'll keep full access through the end of your billing period. No retention emails, no friction.",
  },
];

export function FaqSection() {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": faqs.map((f) => ({
      "@type": "Question",
      "name": f.q,
      "acceptedAnswer": { "@type": "Answer", "text": answerToText(f.a) },
    })),
  };
  return (
    <div className="max-w-2xl mx-auto mt-16">
      <Helmet>
        <script type="application/ld+json">{JSON.stringify(faqJsonLd)}</script>
      </Helmet>
      <h2 className="font-serif text-2xl md:text-3xl font-normal tracking-tight gradient-title text-center mb-8">
        Frequently Asked Questions
      </h2>

      <Accordion type="single" collapsible className="space-y-2">
        {faqs.map((faq, i) => (
          <AccordionItem
            key={i}
            value={`faq-${i}`}
            className="border border-border rounded-xl bg-card px-5 overflow-hidden"
          >
            <AccordionTrigger className="text-base md:text-lg text-foreground font-medium hover:no-underline py-5">
              {faq.q}
            </AccordionTrigger>
            <AccordionContent className="text-sm md:text-base text-text2 leading-relaxed pb-5">
              {faq.a}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      <p className="text-center text-text3 text-sm mt-10">
        Still have questions?{" "}
        <a
          href="mailto:jake@theproppredictor.com"
          className="text-primary hover:underline"
        >
          Email our founder — jake@theproppredictor.com
        </a>
      </p>
    </div>
  );
}
