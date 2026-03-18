import { AppNavigation } from "@/components/AppNavigation";
import { AccountMenu } from "@/components/AccountMenu";
import logo from "@/assets/logo.png";
import { Construction } from "lucide-react";

const MLB = () => (
  <>
    <div className="noise-overlay" />
    <div className="glow-orb glow-orb-orange" />
    <div className="glow-orb glow-orb-blue" />
    <div className="max-w-[1200px] mx-auto px-5 py-8 pb-16 relative z-[1]">
      <header className="flex items-center gap-4 mb-6">
        <img src={logo} alt="Logo" className="w-14 h-14 rounded-xl" />
        <div>
          <h1 className="font-serif text-4xl font-normal tracking-tight gradient-title mb-0.5">Prop Predictor</h1>
          <p className="text-text3 text-xs font-light tracking-widest">MONTE CARLO SIMULATION · BAYESIAN PROJECTION</p>
        </div>
        <div className="ml-auto">
          <AccountMenu />
        </div>
      </header>

      <AppNavigation />

      <div className="flex flex-col items-center justify-center py-24 text-center">
        <Construction size={56} className="text-primary mb-6" />
        <h2 className="font-serif text-3xl font-normal gradient-title mb-3">MLB Prop Bets</h2>
        <p className="text-text2 text-lg max-w-md">
          Coming soon — our MLB model is currently being built. Stay tuned!
        </p>
      </div>
    </div>
  </>
);

export default MLB;
