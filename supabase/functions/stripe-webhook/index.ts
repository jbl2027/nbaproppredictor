import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PRO_PRODUCT = 'prod_U30ZuMlXNvONBx';
const PREMIUM_PRODUCT = 'prod_U30ZLvUgMC5HBn';

function tierFromProductId(productId: string | null): string {
  if (productId === PRO_PRODUCT) return 'pro';
  if (productId === PREMIUM_PRODUCT) return 'premium';
  return 'free';
}

const logStep = (step: string, details?: any) => {
  const d = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[STRIPE-WEBHOOK] ${step}${d}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!stripeKey || !webhookSecret) {
    logStep("ERROR", { message: "Missing STRIPE_SECRET_KEY or STRIPE_WEBHOOK_SECRET" });
    return new Response(JSON.stringify({ error: "Server misconfigured" }), { status: 500 });
  }

  const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
  const body = await req.text();
  const signature = req.headers.get("stripe-signature");

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, signature!, webhookSecret);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logStep("Signature verification failed", { message: msg });
    return new Response(JSON.stringify({ error: "Invalid signature" }), { status: 400 });
  }

  logStep("Event received", { type: event.type, id: event.id });

  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  const relevantEvents = [
    'customer.subscription.created',
    'customer.subscription.updated',
    'customer.subscription.deleted',
  ];

  if (!relevantEvents.includes(event.type)) {
    logStep("Ignoring event", { type: event.type });
    return new Response(JSON.stringify({ received: true }), { status: 200 });
  }

  try {
    const subscription = event.data.object as Stripe.Subscription;
    const customerId = subscription.customer as string;

    // Get customer email to find user
    const customer = await stripe.customers.retrieve(customerId);
    if (customer.deleted) {
      logStep("Customer deleted, skipping");
      return new Response(JSON.stringify({ received: true }), { status: 200 });
    }

    const email = (customer as Stripe.Customer).email;
    if (!email) {
      logStep("No email on customer", { customerId });
      return new Response(JSON.stringify({ received: true }), { status: 200 });
    }

    // Find user by email
    const { data: users, error: usersError } = await supabaseClient.auth.admin.listUsers();
    if (usersError) throw new Error(`List users error: ${usersError.message}`);
    const user = users.users.find(u => u.email === email);
    if (!user) {
      logStep("No matching user found", { email });
      return new Response(JSON.stringify({ received: true }), { status: 200 });
    }

    logStep("Matched user", { email, userId: user.id });

    if (event.type === 'customer.subscription.deleted') {
      // Downgrade to free
      await supabaseClient.from('user_subscriptions').upsert({
        user_id: user.id,
        stripe_customer_id: customerId,
        stripe_subscription_id: null,
        subscription_tier: 'free',
        current_period_end: null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });
      logStep("Subscription deleted, set to free", { userId: user.id });
    } else {
      // Created or updated
      const productId = subscription.items.data[0]?.price?.product as string;
      const tier = tierFromProductId(productId);
      const endRaw = subscription.current_period_end;
      const periodEnd = typeof endRaw === 'number'
        ? new Date(endRaw * 1000).toISOString()
        : typeof endRaw === 'string'
          ? new Date(endRaw).toISOString()
          : null;

      await supabaseClient.from('user_subscriptions').upsert({
        user_id: user.id,
        stripe_customer_id: customerId,
        stripe_subscription_id: subscription.id,
        subscription_tier: tier,
        current_period_end: periodEnd,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });
      logStep("Upserted subscription", { userId: user.id, tier, periodEnd });
    }

    return new Response(JSON.stringify({ received: true }), { status: 200 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    logStep("ERROR processing event", { message: msg });
    return new Response(JSON.stringify({ error: msg }), { status: 500 });
  }
});
