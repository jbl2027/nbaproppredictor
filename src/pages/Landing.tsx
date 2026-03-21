import { useNavigate, Link } from "react-router-dom";
import { PricingCards } from "@/components/PricingCards";
import { FaqSection } from "@/components/FaqSection";
import type { SubscriptionTier } from "@/lib/subscription";
import logo from "@/assets/logo.png";

export default function Landing() {
  const navigate = useNavigate();

  const handleSelect = (plan: SubscriptionTier) => {
    navigate(`/auth?plan=${plan}`);
  };

  return (
    <>
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />
      <div className="glow-orb glow-orb-blue" />

      <div className="min-h-screen relative z-[1] px-5 py-16">
        <div className="text-center mb-14">
          <div className="flex items-center justify-center gap-3 mb-6">
            <img src={logo} alt="Logo" className="w-14 h-14 rounded-xl" />
          </div>
          <h1 className="font-serif text-4xl md:text-5xl font-normal tracking-tight gradient-title mb-4">
            Smarter bets start with better simulations
          </h1>
          <p className="text-text3 text-sm md:text-base max-w-xl mx-auto leading-relaxed">
            Monte Carlo simulations and Bayesian models, ranking every prop by edge and confidence so you don't have to.
          </p>
        </div>

        <PricingCards onSelectPlan={handleSelect} />

        {/* Results CTA */}
        <div className="max-w-xl mx-auto mt-12 text-center">
          <div className="bg-card border border-border rounded-2xl p-8">
            <div className="text-2xl mb-3">📈</div>
            <h2 className="font-serif text-xl mb-2 text-foreground">
              Want more info?
            </h2>
            <p className="text-text3 text-sm mb-5">
              See how our model performs daily with transparent, tracked results.
            </p>
            <Link
              to="/auth"
              className="inline-block px-6 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-br from-primary to-[hsl(24,90%,42%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)]"
            >
              See our recent results →
            </Link>
          </div>
        </div>

        <FaqSection />
      </div>
    </>
  );
}
