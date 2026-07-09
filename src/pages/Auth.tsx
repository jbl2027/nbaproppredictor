import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { TIERS } from "@/lib/subscription";
import { toast } from "sonner";
import logo from "@/assets/logo.png";
import { Instagram } from "lucide-react";
import { Seo } from "@/components/Seo";

type AuthMode = "login" | "signup" | "forgot" | "reset";

export default function Auth() {
  const [searchParams] = useSearchParams();
  const plan = searchParams.get("plan") || "free";
  // Same-origin relative redirect target (e.g. OAuth consent flow). Validated to
  // avoid open redirects: must start with a single "/" and not "//".
  const rawNext = searchParams.get("next");
  const safeNext = rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : null;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [mode, setMode] = useState<AuthMode>("login");
  const [loading, setLoading] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [referralSource, setReferralSource] = useState("");
  const navigate = useNavigate();

  // Listen for PASSWORD_RECOVERY event (user clicked reset link in email)
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setMode("reset");
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const redirectAfterAuth = async () => {
    // OAuth consent (or any preserved same-origin target) takes priority.
    if (safeNext) { window.location.href = safeNext; return; }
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
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth`,
        });
        if (error) throw error;
        toast.success("Check your email for a password reset link!");
        setMode("login");
      } else if (mode === "reset") {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw error;
        toast.success("Password updated successfully!");
        setMode("login");
        navigate("/");
      } else if (mode === "signup") {
        const { data: signUpData, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: safeNext ? `${window.location.origin}${safeNext}` : window.location.origin },
        });
        if (error) throw error;

        // Save referral source immediately via edge function (no localStorage needed)
        if (referralSource && signUpData?.user?.id) {
          try {
            await supabase.functions.invoke('save-referral', {
              body: { userId: signUpData.user.id, source: referralSource },
            });
          } catch (e) {
            console.error("Failed to save referral source", e);
            // Non-blocking — don't prevent signup from completing
          }
        }

        toast.success("Check your email to verify your account!");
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

  const title = mode === "signup" ? "Sign Up" : mode === "forgot" ? "Reset Password" : mode === "reset" ? "New Password" : "Log In";

  return (
    <>
      <Seo
        title={`${title} — Prop Predictor`}
        description="Sign in or create a Prop Predictor account to access NBA, MLB, and NCAAB player prop projections, Best Bets, and EV tools."
        path="/auth"
        noindex
      />
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />

      <div className="min-h-screen flex items-center justify-center px-5 relative z-[1]">
        <div className="w-full max-w-md">
          <div className="flex items-center justify-center gap-3 mb-8">
            <img src={logo} alt="Prop Predictor logo" className="w-11 h-11 rounded-lg" />
            <h1 className="font-serif text-4xl gradient-title">{title}</h1>
          </div>
          <div className="flex items-center justify-center gap-4 mb-6">
            <a href="https://www.instagram.com/prop.predictor/" target="_blank" rel="noopener noreferrer" className="text-text3 hover:text-foreground transition-colors" aria-label="Instagram">
              <Instagram size={22} />
            </a>
            <a href="https://x.com/PropPredictorAI" target="_blank" rel="noopener noreferrer" className="text-text3 hover:text-foreground transition-colors" aria-label="X">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
            </a>
          </div>

          {plan !== 'free' && mode === 'login' && (
            <div className="text-center mb-4 text-sm text-text3">
              Selected plan: <span className="text-foreground font-medium capitalize">{plan}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="bg-card border border-border rounded-2xl p-7 space-y-4">
            {mode === "reset" ? (
              <div>
                <label htmlFor="auth-new-password" className="block text-xs font-medium text-text2 mb-1.5">New Password</label>
                <input
                  id="auth-new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={6}
                  className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10"
                />
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-text2 mb-1.5">Email</label>
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10"
                  />
                </div>

                {mode !== "forgot" && (
                  <div>
                    <label htmlFor="auth-password" className="block text-xs font-medium text-text2 mb-1.5">Password</label>
                    <input
                      id="auth-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={6}
                      className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10"
                    />
                  </div>
                )}
              </>
            )}

            {mode === "signup" && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="auth-referral" className="block text-xs font-medium text-text2 mb-1.5">How did you hear about us? <span className="text-text3 font-normal">(optional)</span></label>
                  <select
                    id="auth-referral"
                    value={referralSource}
                    onChange={(e) => setReferralSource(e.target.value)}
                    className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground text-sm outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 appearance-none cursor-pointer"
                  >
                    <option value="">Select one...</option>
                    <option value="Reddit">Reddit</option>
                    <option value="X">X</option>
                    <option value="Instagram">Instagram</option>
                    <option value="Google">Google</option>
                    <option value="Facebook">Facebook</option>
                    <option value="Friends/Family">Friends/Family</option>
                    <option value="AI (ChatGPT, Claude, etc.)">AI (ChatGPT, Claude, etc.)</option>
                  </select>
                </div>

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
              disabled={loading || (mode === "signup" && !agreed)}
              className="w-full py-3.5 border-none rounded-xl text-base font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)] disabled:opacity-40"
            >
              {loading ? "..." : mode === "signup" ? "Sign Up" : mode === "forgot" ? "Send Reset Link" : mode === "reset" ? "Update Password" : "Sign In"}
            </button>

            {mode === "login" && (
              <button
                type="button"
                onClick={() => setMode("forgot")}
                className="w-full text-sm text-text3 hover:text-foreground transition-colors bg-transparent border-none cursor-pointer"
              >
                Forgot your password?
              </button>
            )}

            <button
              type="button"
              onClick={() => setMode(mode === "signup" ? "login" : mode === "forgot" ? "login" : "signup")}
              className="w-full text-sm text-text3 hover:text-foreground transition-colors bg-transparent border-none cursor-pointer"
            >
              {mode === "signup" ? "Already have an account? Sign in" : mode === "forgot" ? "Back to sign in" : "Need an account? Sign up"}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
