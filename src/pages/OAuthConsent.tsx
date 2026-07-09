import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import logo from "@/assets/logo.png";

// The `supabase.auth.oauth` namespace is in beta; provide a minimal typed wrapper.
type OAuthResult = {
  data?: {
    client?: { name?: string; redirect_uris?: string[] } | null;
    scope?: string;
    redirect_url?: string;
    redirect_to?: string;
  } | null;
  error?: { message: string } | null;
};
const oauth = (supabase.auth as unknown as {
  oauth: {
    getAuthorizationDetails: (id: string) => Promise<OAuthResult>;
    approveAuthorization: (id: string) => Promise<OAuthResult>;
    denyAuthorization: (id: string) => Promise<OAuthResult>;
  };
}).oauth;

export default function OAuthConsent() {
  const [params] = useSearchParams();
  const authorizationId = params.get("authorization_id") ?? "";
  const [details, setDetails] = useState<OAuthResult["data"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!authorizationId) {
        setError("Missing authorization request.");
        return;
      }
      const { data: sess } = await supabase.auth.getSession();
      if (!sess.session) {
        const next = window.location.pathname + window.location.search;
        window.location.href = "/auth?next=" + encodeURIComponent(next);
        return;
      }
      const { data, error } = await oauth.getAuthorizationDetails(authorizationId);
      if (!active) return;
      if (error) {
        setError(error.message);
        return;
      }
      const immediate = data?.redirect_url ?? data?.redirect_to;
      if (immediate && !data?.client) {
        window.location.href = immediate;
        return;
      }
      setDetails(data ?? null);
    })();
    return () => {
      active = false;
    };
  }, [authorizationId]);

  async function decide(approve: boolean) {
    setBusy(true);
    const { data, error } = approve
      ? await oauth.approveAuthorization(authorizationId)
      : await oauth.denyAuthorization(authorizationId);
    if (error) {
      setBusy(false);
      setError(error.message);
      return;
    }
    const target = data?.redirect_url ?? data?.redirect_to;
    if (!target) {
      setBusy(false);
      setError("No redirect returned by the authorization server.");
      return;
    }
    window.location.href = target;
  }

  const clientName = details?.client?.name ?? "an app";

  return (
    <>
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />
      <div className="min-h-screen flex items-center justify-center px-5 relative z-[1]">
        <div className="w-full max-w-md">
          <div className="flex items-center justify-center gap-3 mb-8">
            <img src={logo} alt="Prop Predictor logo" className="w-11 h-11 rounded-lg" />
            <h1 className="font-serif text-3xl gradient-title">Connect app</h1>
          </div>

          <div className="bg-card border border-border rounded-2xl p-7 space-y-5">
            {error ? (
              <div className="text-center space-y-2">
                <p className="text-foreground font-medium">Could not complete this request</p>
                <p className="text-sm text-text3">{error}</p>
              </div>
            ) : !details ? (
              <div className="flex items-center justify-center py-8">
                <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin" />
              </div>
            ) : (
              <>
                <div className="space-y-2 text-center">
                  <h2 className="text-lg font-semibold text-foreground">
                    Connect {clientName} to Prop Predictor
                  </h2>
                  <p className="text-sm text-text3">
                    This lets {clientName} use Prop Predictor's tools as you, while you're
                    signed in.
                  </p>
                </div>

                <div className="bg-surface2 border border-border rounded-[10px] p-4 text-xs text-text3 leading-relaxed space-y-2">
                  <p className="text-foreground font-medium">This will allow it to:</p>
                  <ul className="list-disc list-inside space-y-1">
                    <li>Read your basic profile and email</li>
                    <li>Query MLB, NBA, and World Cup analytics tools on your behalf</li>
                  </ul>
                  <p>This does not bypass Prop Predictor's permissions or plan limits.</p>
                </div>

                <div className="flex gap-3">
                  <button
                    disabled={busy}
                    onClick={() => decide(false)}
                    className="flex-1 py-3 rounded-xl text-sm font-semibold bg-surface2 border border-border text-text2 hover:text-foreground transition-all disabled:opacity-40"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => decide(true)}
                    className="flex-1 py-3 rounded-xl text-sm font-semibold bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground transition-all hover:-translate-y-0.5 disabled:opacity-40"
                  >
                    {busy ? "..." : "Approve"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
