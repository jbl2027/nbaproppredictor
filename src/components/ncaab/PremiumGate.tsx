import { Link } from "react-router-dom";

export function PremiumGate({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative">
      <div className="blur-sm pointer-events-none select-none opacity-50">
        {children}
      </div>
      <div className="absolute inset-0 flex items-center justify-center z-10">
        <div className="bg-card border border-border rounded-2xl p-8 text-center shadow-2xl max-w-sm">
          <div className="text-4xl mb-3">🔒</div>
          <h3 className="font-serif text-lg font-bold text-foreground mb-2">Premium Feature</h3>
          <p className="text-sm text-muted-foreground mb-5">
            Matchup simulations and full tournament brackets are available exclusively for Premium subscribers.
          </p>
          <Link
            to="/pricing"
            className="inline-block px-8 py-3 rounded-xl font-mono text-sm font-bold tracking-wide bg-gradient-to-br from-accent to-primary text-primary-foreground shadow-lg hover:-translate-y-0.5 transition-all"
          >
            UPGRADE TO PREMIUM
          </Link>
        </div>
      </div>
    </div>
  );
}
