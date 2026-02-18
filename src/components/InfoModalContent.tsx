import React from "react";

const Section = ({ title }: { title: string }) => (
  <h2 className="font-serif text-lg font-semibold text-foreground mt-6 mb-3 first:mt-0">{title}</h2>
);

const Step = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="mb-4">
    <p className="text-sm font-semibold text-foreground mb-1">{label}</p>
    <p className="text-sm text-text2 leading-relaxed">{children}</p>
  </div>
);

const Bullet = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="mb-4 flex gap-2">
    <span className="text-primary mt-0.5 shrink-0">•</span>
    <div>
      <span className="text-sm font-semibold text-foreground">{label}: </span>
      <span className="text-sm text-text2 leading-relaxed">{children}</span>
    </div>
  </div>
);

export const InfoModalContent = () => (
  <div className="text-sm">
    <Section title="How to Use the Best Bets Board" />

    <Step label="Open the dashboard">
      Navigate to Best Bets. You'll see a table of players and props. Each row lists the player, game, stat (e.g., points + assists), sportsbook line, the model's projection, the edge (difference between projection and line), the probability of the result, a confidence category (high/medium/low), and the recommended pick (over or under).
    </Step>

    <Step label="Filter the board">
      Use the Stat Type dropdown to focus on points, rebounds, assists, etc., choose a Confidence level, and set a Min Edge threshold to only show props where the model's advantage exceeds a certain value.
    </Step>

    <Step label="Interpret the columns">
      The Edge column shows how many points the projection differs from the listed line. Prob is the estimated probability of the recommended side hitting, and Conf. signals whether the model considers the pick high or medium confidence. Pick is the side (Over or Under) the model favors.
    </Step>

    <Step label="Cross‑check information">
      Use the board as a starting point, then verify injury news, lineup changes and other context before placing a bet. The model does not scrape injury reports or breaking news as of right now, so you should supplement its data with up‑to‑the‑minute sources.
    </Step>

    <div className="border-t border-border my-5" />

    <Section title="How to Use the Manual Predictor" />

    <Step label="Enter player and matchup">
      In the Predictor tab, type a player's name and select the opponent from the dropdown.
    </Step>

    <Step label="Set the context">
      Choose the prop stat (points, rebounds, assists, etc.), input the game spread (favorite/underdog spread), the game total (combined over/under) and the sportsbook prop line, or the line you believe is likely.
    </Step>

    <Step label="Run the simulation">
      Click Run Projection. The tool outputs: a projected stat value with a range; over and under probabilities indicating the model's simulated likelihood of each outcome; a simulation distribution graph showing the distribution of possible outcomes with the prop line marked; a projection breakdown that explains how season average, recent form, expected minutes and pace modifiers contributed to the projection; and a table of the player's last ten games with minutes and stat outputs for additional context.
    </Step>

    <Step label="Interpret the results">
      A higher over/under probability indicates more expected value for that side. The confidence tag (high/medium/low) gives a qualitative sense of reliability. Always combine the model's output with your own research (injuries, rest days, matchups) before wagering.
    </Step>

    <div className="border-t border-border my-5" />

    <Section title="Disclaimers & Responsible Use" />

    <Bullet label="Research tool, not a pick service">
      Prop Predictor is designed to help bettors identify edges but does not guarantee winners. Outcomes are subject to variance, and no simulation can account for all real‑world factors.
    </Bullet>

    <Bullet label="Injury/news limitation">
      The tool does not ingest real‑time injury reports or lineup news. Projections may be skewed if a star player is ruled out or plays limited minutes. Always check reputable injury sources and beat writers before betting.
    </Bullet>

    <Bullet label="Gambling carries risk">
      Betting involves financial risk. Only stake money you can afford to lose, and ensure sports betting is legal in your jurisdiction. Use the model to inform decisions, not as a sole determinant.
    </Bullet>

    <Bullet label="Paid features">
      Access to full daily "Best Bets" and advanced simulations may require a subscription. Details are available on the site's pricing page.
    </Bullet>
  </div>
);
