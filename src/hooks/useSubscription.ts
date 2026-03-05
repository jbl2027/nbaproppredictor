import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { tierFromProductId, type SubscriptionTier } from "@/lib/subscription";

export function useSubscription() {
  const [tier, setTier] = useState<SubscriptionTier>('free');
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setTier('free'); setLoading(false); return; }

      // Admin users always get premium access
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", session.user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (roleData) { setTier('premium'); setLoading(false); return; }

      const { data, error } = await supabase.functions.invoke('check-subscription', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (error) throw error;
      const productId = data?.product_id ?? null;
      setTier(tierFromProductId(productId));
    } catch (e) {
      console.error('check-subscription error', e);
      setTier('free');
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
