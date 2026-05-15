import { useNavigate } from "react-router-dom";
import { PricingCards } from "@/components/PricingCards";
import { FaqSection } from "@/components/FaqSection";
import { useSubscription } from "@/hooks/useSubscription";
import { TIERS, type SubscriptionTier } from "@/lib/subscription";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { AppNavigation } from "@/components/AppNavigation";
import { AccountMenu } from "@/components/AccountMenu";
import logo from "@/assets/logo.png";
import { Instagram } from "lucide-react";
import { CreatorProgramModal } from "@/components/CreatorProgramModal";
import { useState } from "react";
import { Seo } from "@/components/Seo";

const PRICING_JSONLD = {
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Prop Predictor Subscription",
  "description": "Subscription plans for AI-powered NBA, MLB, and NCAAB player prop projections.",
  "brand": { "@type": "Brand", "name": "Prop Predictor" },
  "offers": [
    { "@type": "Offer", "name": "Free", "price": "0", "priceCurrency": "USD", "url": "https://theproppredictor.com/pricing" },
    { "@type": "Offer", "name": "Pro", "price": "9.99", "priceCurrency": "USD", "url": "https://theproppredictor.com/pricing" },
    { "@type": "Offer", "name": "Premium", "price": "19.99", "priceCurrency": "USD", "url": "https://theproppredictor.com/pricing" }
  ]
};

export default function Pricing() {
  const { tier, loading } = useSubscription();
  const navigate = useNavigate();
  const [creatorOpen, setCreatorOpen] = useState(false);

  const handleSelect = async (plan: SubscriptionTier) => {
    if (plan === 'free') return;

    const priceId = plan === 'pro' ? TIERS.pro.price_id : TIERS.premium.price_id;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return toast.error("Please log in first");

      const { data, error } = await supabase.functions.invoke('create-checkout', {
        body: { priceId },
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (error) throw error;
      if (data?.updated) {
        toast.success("Subscription updated! Changes may take a moment to reflect.");
        window.location.reload();
      } else if (data?.url) {
        window.open(data.url, '_blank');
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to start checkout");
    }
  };

  return (
    <>
      <Seo
        title="Pricing — Prop Predictor Plans (Free, Pro, Premium)"
        description="Compare Prop Predictor plans. Free trials, Pro at $9.99/mo, and Premium at $19.99/mo with full Best Bets, +EV Mode, and NCAAB simulators."
        path="/pricing"
        ogType="product"
        jsonLd={PRICING_JSONLD}
      />
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />
      <div className="glow-orb glow-orb-blue" />

      <div className="max-w-[1200px] mx-auto px-5 py-8 pb-16 relative z-[1]">
        <header className="flex items-center gap-4 mb-6">
          <img src={logo} alt="Prop Predictor logo" className="w-14 h-14 rounded-xl" />
          <div>
            <h1 className="font-serif text-4xl font-normal tracking-tight gradient-title mb-0.5">Pricing</h1>
            <p className="text-text3 text-xs font-light tracking-widest">CHOOSE YOUR PLAN</p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <button
              onClick={() => setCreatorOpen(true)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground tracking-wide transition-all hover:brightness-110 hover:shadow-[0_4px_16px_hsl(var(--primary)/0.35)]"
            >
              Earn Free Premium
            </button>
            <a href="https://www.instagram.com/prop.predictor/" target="_blank" rel="noopener noreferrer" className="text-text3 hover:text-foreground transition-colors" aria-label="Instagram">
              <Instagram size={22} />
            </a>
            <a href="https://x.com/PropPredictorAI" target="_blank" rel="noopener noreferrer" className="text-text3 hover:text-foreground transition-colors" aria-label="X">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
            </a>
            <AccountMenu />
          </div>
          <CreatorProgramModal open={creatorOpen} onOpenChange={setCreatorOpen} />
        </header>

        <AppNavigation />

        <div className="mt-8">
          <h2 className="font-serif text-2xl md:text-3xl gradient-title text-center mb-6">Plans & Pricing</h2>
          <PricingCards currentTier={tier} onSelectPlan={handleSelect} loading={loading} />
        </div>
        <FaqSection />
      </div>
    </>
  );
}
