import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { TIERS } from "@/lib/subscription";
import { toast } from "sonner";
import logo from "@/assets/logo.png";
import { ReferralSurveyModal } from "@/components/ReferralSurveyModal";

export default function Auth() {
  const [searchParams] = useSearchParams();
  const plan = searchParams.get("plan") || "free";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [showReferral, setShowReferral] = useState(false);
  const navigate = useNavigate();

  const redirectAfterAuth = async () => {
    if (plan === 'pro' || plan === 'premium') {
      const priceId = plan === 'pro' ? TIERS.pro.price_id : TIERS.premium.price_id;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) { navigate("/"); return; }
        const { data, error } = await supabase.functions.invoke('create-checkout', {
          body: { priceId },
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (error) throw error;
        if (data?.url) { window.location.href = data.url; return; }
      } catch (e: any) {
        toast.error("Could not start checkout: " + e.message);
      }
    }
    navigate("/");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        toast.success("Check your email to verify your account!");
        setShowReferral(true);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await redirectAfterAuth();
      }
    } catch (err: any) {
      toast.error(err.message);
    }

    setLoading(false);
  };

  const handleGoogleSignIn = async () => {
    const { error } = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (error) toast.error(error.message);
  };

  return (
    <>
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />

      <div className="min-h-screen flex items-center justify-center px-5 relative z-[1]">
        <div className="w-full max-w-md">
          <div className="flex items-center justify-center gap-3 mb-8">
            <img src={logo} alt="Logo" className="w-11 h-11 rounded-lg" />
            <h1 className="font-serif text-4xl gradient-title">{isSignUp ? "Sign Up" : "Log In"}</h1>
          </div>

          {plan !== 'free' && (
            <div className="text-center mb-4 text-sm text-text3">
              Selected plan: <span className="text-foreground font-medium capitalize">{plan}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="bg-card border border-border rounded-2xl p-7 space-y-4">
            <div>
              <label className="block text-xs font-medium text-text2 mb-1.5">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-text2 mb-1.5">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10"
              />
            </div>

            {isSignUp && (
              <div className="space-y-3">
                <div className="bg-surface2 border border-border rounded-[10px] p-4 max-h-48 overflow-y-auto text-xs text-text3 leading-relaxed space-y-2">
                  <p className="font-semibold text-foreground">By creating an account and using the platform, you acknowledge and agree to the following:</p>
                  <p>The Platform provides statistical projections, probability estimates, simulations, and analytical tools for informational, educational, and entertainment purposes only. Nothing on this Platform constitutes gambling advice, betting advice, financial advice, legal advice, or investment advice.</p>
                  <p>All projections are generated from mathematical models using historical data and assumptions. Sports outcomes are inherently unpredictable, and past performance or model outputs do not guarantee future results. You understand that wagering involves financial risk and that you may lose some or all money wagered.</p>
                  <p>You are solely responsible for your decisions and for complying with all applicable laws in your jurisdiction. By using this Platform, you agree that the platform and its owners are not liable for any losses, damages, or consequences arising from your use of the Platform.</p>
                  <p>By creating an account, you agree to receive informational and promotional emails from us. You may unsubscribe at any time using the link provided in each email.</p>
                </div>
                <label className="flex items-start gap-2.5 cursor-pointer text-sm text-text2">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => setAgreed(e.target.checked)}
                    className="mt-0.5 accent-primary w-4 h-4"
                  />
                  <span>I have read and agree to the terms above</span>
                </label>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || (isSignUp && !agreed)}
              className="w-full py-3.5 border-none rounded-xl text-base font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)] disabled:opacity-40"
            >
              {loading ? "..." : isSignUp ? "Sign Up" : "Sign In"}
            </button>

            <button
              type="button"
              onClick={() => setIsSignUp(!isSignUp)}
              className="w-full text-sm text-text3 hover:text-foreground transition-colors bg-transparent border-none cursor-pointer"
            >
              {isSignUp ? "Already have an account? Sign in" : "Need an account? Sign up"}
            </button>

            <div className="flex items-center gap-3 my-1">
              <div className="flex-1 h-px bg-border" />
              <span className="text-xs text-text3">or</span>
              <div className="flex-1 h-px bg-border" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="w-full flex items-center justify-center gap-2.5 py-3 border border-border rounded-xl bg-surface2 text-foreground text-sm font-medium cursor-pointer transition-all hover:bg-muted"
            >
              <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24.1 24.1 0 0 0 0 21.56l7.98-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
              Continue with Google
            </button>
          </form>
        </div>
      </div>

      <ReferralSurveyModal open={showReferral} onComplete={() => setShowReferral(false)} />
    </>
  );
}
