import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { tierFromProductId, type SubscriptionTier } from "@/lib/subscription";

const CACHE_KEY = "pp_sub_tier";
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

function getCachedTier(): SubscriptionTier | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Date.now() - parsed.ts > CACHE_TTL) return null;
    return parsed.tier as SubscriptionTier;
  } catch {
    return null;
  }
}

function setCachedTier(tier: SubscriptionTier) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ tier, ts: Date.now() }));
  } catch { /* quota exceeded — ignore */ }
}

export function useSubscription() {
  const cached = getCachedTier();
  const [tier, setTier] = useState<SubscriptionTier>(cached ?? 'free');
  const [loading, setLoading] = useState(cached == null);

  const refresh = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setTier('free');
        setCachedTier('free');
        setLoading(false);
        return;
      }

      // Admin users always get premium access
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", session.user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (roleData) {
        setTier('premium');
        setCachedTier('premium');
        setLoading(false);
        return;
      }

      const { data, error } = await supabase.functions.invoke('check-subscription', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (error) throw error;
      const productId = data?.product_id ?? null;
      const resolved = tierFromProductId(productId);
      setTier(resolved);
      setCachedTier(resolved);
    } catch (e) {
      console.error('check-subscription error', e);
      if (!getCachedTier()) {
        setTier('free');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 60_000);
    return () => clearInterval(interval);
  }, [refresh]);

  return { tier, loading, refreshSubscription: refresh };
}
