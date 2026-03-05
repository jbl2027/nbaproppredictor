import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const logStep = (step: string, details?: any) => {
  const d = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[CHECK-SUBSCRIPTION] ${step}${d}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError) throw new Error(`Auth error: ${userError.message}`);
    const user = userData.user;
    if (!user?.email) throw new Error("User not authenticated");
    logStep("User authenticated", { email: user.email });

    // Read subscription from Supabase only — no Stripe API calls
    const { data: sub } = await supabaseClient
      .from('user_subscriptions')
      .select('subscription_tier, current_period_end, stripe_customer_id')
      .eq('user_id', user.id)
      .maybeSingle();

    const tier = sub?.subscription_tier ?? 'free';
    const subscriptionEnd = sub?.current_period_end ?? null;

    // Map tier back to product_id for frontend compatibility
    const PRO_PRODUCT = 'prod_U30ZuMlXNvONBx';
    const PREMIUM_PRODUCT = 'prod_U30ZLvUgMC5HBn';
    let productId: string | null = null;
    if (tier === 'pro') productId = PRO_PRODUCT;
    else if (tier === 'premium') productId = PREMIUM_PRODUCT;

    logStep("Returning tier from DB", { tier, productId });

    return new Response(JSON.stringify({
      subscribed: tier !== 'free',
      product_id: productId,
      subscription_end: subscriptionEnd,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    logStep("ERROR", { message: msg });
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
