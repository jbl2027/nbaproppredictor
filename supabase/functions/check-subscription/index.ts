import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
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
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY is not set");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError) throw new Error(`Auth error: ${userError.message}`);
    const user = userData.user;
    if (!user?.email) throw new Error("User not authenticated");
    logStep("User authenticated", { email: user.email });

    // Check for manually granted subscription (no stripe_customer_id)
    const { data: manualSub } = await supabaseClient
      .from('user_subscriptions')
      .select('subscription_tier, stripe_customer_id')
      .eq('user_id', user.id)
      .maybeSingle();

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });

    if (customers.data.length === 0) {
      logStep("No Stripe customer found");

      // If there's a manually granted tier (no stripe_customer_id), preserve it
      if (manualSub && !manualSub.stripe_customer_id && manualSub.subscription_tier !== 'free') {
        logStep("Preserving manually granted tier", { tier: manualSub.subscription_tier });
        const PRO_PRODUCT = 'prod_U30ZuMlXNvONBx';
        const PREMIUM_PRODUCT = 'prod_U30ZLvUgMC5HBn';
        const productId = manualSub.subscription_tier === 'premium' ? PREMIUM_PRODUCT
          : manualSub.subscription_tier === 'pro' ? PRO_PRODUCT : null;
        return new Response(JSON.stringify({ subscribed: true, product_id: productId, subscription_end: null }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Upsert free tier
      await supabaseClient.from('user_subscriptions').upsert({
        user_id: user.id,
        subscription_tier: 'free',
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });

      return new Response(JSON.stringify({ subscribed: false, product_id: null, subscription_end: null }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const customerId = customers.data[0].id;
    const subscriptions = await stripe.subscriptions.list({ customer: customerId, status: "active", limit: 1 });

    let productId: string | null = null;
    let subscriptionEnd: string | null = null;
    let tier = 'free';
    let stripeSubId: string | null = null;

    if (subscriptions.data.length > 0) {
      const sub = subscriptions.data[0];
      productId = sub.items.data[0].price.product as string;
      const endRaw = sub.current_period_end;
      subscriptionEnd = typeof endRaw === 'number'
        ? new Date(endRaw * 1000).toISOString()
        : typeof endRaw === 'string'
          ? new Date(endRaw).toISOString()
          : null;
      stripeSubId = sub.id;

      // Determine tier from product ID
      const PRO_PRODUCT = 'prod_U30ZuMlXNvONBx';
      const PREMIUM_PRODUCT = 'prod_U30ZLvUgMC5HBn';
      if (productId === PRO_PRODUCT) tier = 'pro';
      else if (productId === PREMIUM_PRODUCT) tier = 'premium';
      logStep("Active subscription", { tier, productId });
    }

    // Upsert subscription cache
    await supabaseClient.from('user_subscriptions').upsert({
      user_id: user.id,
      stripe_customer_id: customerId,
      subscription_tier: tier,
      stripe_subscription_id: stripeSubId,
      current_period_end: subscriptionEnd,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });

    return new Response(JSON.stringify({
      subscribed: subscriptions.data.length > 0,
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
