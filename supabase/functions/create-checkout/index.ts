import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Price IDs that are subscriptions vs one-time
const SUBSCRIPTION_PRICES = new Set([
  'price_1T4uYPQzgIzACNV0krDpdAqu', // Pro
  'price_1T4uYgQzgIzACNV0qDVBetx5', // Premium
]);

const logStep = (step: string, details?: any) => {
  const d = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[CREATE-CHECKOUT] ${step}${d}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? ""
  );

  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  const PRO_PRODUCT = 'prod_U30ZuMlXNvONBx';
  const PREMIUM_PRODUCT = 'prod_U30ZLvUgMC5HBn';
  function tierFromProduct(productId: string): string {
    if (productId === PRO_PRODUCT) return 'pro';
    if (productId === PREMIUM_PRODUCT) return 'premium';
    return 'free';
  }

  try {
    const { priceId } = await req.json();
    if (!priceId) throw new Error("priceId is required");

    const authHeader = req.headers.get("Authorization")!;
    const token = authHeader.replace("Bearer ", "");
    const { data } = await supabaseClient.auth.getUser(token);
    const user = data.user;
    if (!user?.email) throw new Error("User not authenticated");

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", { apiVersion: "2025-08-27.basil" });

    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    let customerId: string | undefined;
    if (customers.data.length > 0) customerId = customers.data[0].id;

    const isSubscription = SUBSCRIPTION_PRICES.has(priceId);

    // If this is a subscription price and the customer already has an active subscription,
    // update the existing subscription instead of creating a new one
    if (isSubscription && customerId) {
      const existingSubs = await stripe.subscriptions.list({
        customer: customerId,
        status: 'active',
        limit: 10,
      });

      // Find any active subscription that uses one of our subscription prices
      const existingSub = existingSubs.data.find(sub =>
        sub.items.data.some(item => {
          const itemPriceId = typeof item.price === 'string' ? item.price : item.price.id;
          return SUBSCRIPTION_PRICES.has(itemPriceId);
        })
      );

      if (existingSub) {
        logStep("Found existing subscription, updating instead of creating new", {
          subscriptionId: existingSub.id,
          newPriceId: priceId,
        });

        // Update the existing subscription to the new price (proration by default)
        const subItem = existingSub.items.data[0];
        const updatedSub = await stripe.subscriptions.update(existingSub.id, {
          items: [{
            id: subItem.id,
            price: priceId,
          }],
          proration_behavior: 'create_prorations',
        });

        // Immediately update the DB so the frontend sees the new tier
        const newProductId = updatedSub.items.data[0]?.price?.product as string;
        const newTier = tierFromProduct(newProductId);
        const endRaw = updatedSub.current_period_end;
        const periodEnd = typeof endRaw === 'number'
          ? new Date(endRaw * 1000).toISOString()
          : null;

        await supabaseAdmin.from('user_subscriptions').upsert({
          user_id: user.id,
          subscription_tier: newTier,
          stripe_customer_id: customerId,
          stripe_subscription_id: updatedSub.id,
          current_period_end: periodEnd,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' });

        logStep("DB updated immediately after upgrade/downgrade", { userId: user.id, newTier });

        return new Response(JSON.stringify({ updated: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const origin = req.headers.get("origin") || "http://localhost:3000";

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      customer_email: customerId ? undefined : user.email,
      line_items: [{ price: priceId, quantity: 1 }],
      mode: isSubscription ? "subscription" : "payment",
      allow_promotion_codes: true,
      success_url: `${origin}/?checkout=success`,
      cancel_url: `${origin}/pricing?checkout=cancelled`,
    });

    return new Response(JSON.stringify({ url: session.url }), {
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
