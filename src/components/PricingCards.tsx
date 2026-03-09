import { Check } from "lucide-react";
import { TIERS, type SubscriptionTier } from "@/lib/subscription";

interface Props {
  currentTier?: SubscriptionTier;
  onSelectPlan: (plan: SubscriptionTier) => void;
  loading?: boolean;
}

const plans = [
  {
    tier: 'free' as SubscriptionTier,
    name: 'FREE',
    price: '$0',
    subtitle: 'Get started with the basics — no card required.',
    features: ['5 simulations per day', 'Top ranked bet only', 'Buy extra sims anytime'],
    cta: 'Continue Free',
    popular: false,
  },
  {
    tier: 'pro' as SubscriptionTier,
    name: 'PRO',
    price: '$9.99',
    subtitle: 'Unlimited sims and unlock more confidence tiers.',
    features: ['Unlimited simulations', 'Unlock Medium + Low confidence bets', 'Everything in Free'],
    cta: 'Upgrade to Pro',
    popular: false,
  },
  {
    tier: 'premium' as SubscriptionTier,
    name: 'PREMIUM',
    price: '$19.99',
    subtitle: 'Every tool, every filter, every edge — unlocked.',
    features: ['Unlimited simulations', 'Full Best Bets access', 'All rankings + filters', 'March Madness & Other Advanced Features', 'Everything in Pro'],
    cta: 'Upgrade to Premium',
    popular: true,
  },
];

export function PricingCards({ currentTier, onSelectPlan, loading }: Props) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 max-w-4xl mx-auto">
      {plans.map((plan) => {
        const isCurrent = currentTier === plan.tier;
        return (
          <div
            key={plan.tier}
            className={`relative bg-card border rounded-2xl p-6 flex flex-col transition-all ${
              plan.popular
                ? 'border-primary shadow-[0_0_30px_hsl(var(--primary)/0.15)]'
                : isCurrent
                ? 'border-nba-green shadow-[0_0_20px_hsl(var(--nba-green)/0.1)]'
                : 'border-border hover:border-border2'
            }`}
          >
            {plan.popular && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground text-[0.65rem] font-bold uppercase tracking-widest px-4 py-1 rounded-full">
                Most Popular
              </div>
            )}
            {isCurrent && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[hsl(var(--nba-green))] text-white text-[0.65rem] font-bold uppercase tracking-widest px-4 py-1 rounded-full">
                Your Plan
              </div>
            )}

            <h3 className="text-xs font-bold tracking-[0.2em] text-text3 mb-3 mt-1">
              {plan.name}
            </h3>
            <div className="mb-2">
              <span className="text-3xl font-serif font-normal text-foreground">{plan.price}</span>
              {plan.tier !== 'free' && <span className="text-text3 text-sm ml-1">/month</span>}
            </div>
            <p className="text-text3 text-xs mb-5 leading-relaxed">{plan.subtitle}</p>

            <ul className="space-y-2.5 mb-6 flex-1">
              {plan.features.map((f) => (
                <li key={f} className="flex items-start gap-2 text-sm text-text2">
                  <Check size={15} className="text-[hsl(var(--nba-green))] mt-0.5 shrink-0" />
                  {f}
                </li>
              ))}
            </ul>

            <button
              onClick={() => onSelectPlan(plan.tier)}
              disabled={isCurrent || loading}
              className={`w-full py-3 rounded-xl text-sm font-semibold transition-all ${
                isCurrent
                  ? 'bg-secondary text-text3 cursor-default'
                  : plan.popular
                  ? 'bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)]'
                  : plan.tier === 'premium'
                  ? 'bg-gradient-to-br from-accent to-[hsl(170,60%,35%)] text-accent-foreground hover:-translate-y-0.5'
                  : 'bg-secondary text-foreground border border-border hover:bg-muted'
              } disabled:opacity-40`}
            >
              {isCurrent ? 'Your Plan' : plan.cta}
            </button>
          </div>
        );
      })}
    </div>
  );
}
