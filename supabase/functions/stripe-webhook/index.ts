import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const logStep = (step: string, details?: any) => {
  const d = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[STRIPE-WEBHOOK] ${step}${d}`);
};

const PRO_PRODUCT = 'prod_U30ZuMlXNvONBx';
const PREMIUM_PRODUCT = 'prod_U30ZLvUgMC5HBn';

function tierFromProduct(productId: string): string {
  if (productId === PRO_PRODUCT) return 'pro';
  if (productId === PREMIUM_PRODUCT) return 'premium';
  return 'free';
}

serve(async (req) => {
  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", { apiVersion: "2025-08-27.basil" });
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  try {
    const body = await req.text();
    const sig = req.headers.get("stripe-signature");
    
    // If STRIPE_WEBHOOK_SECRET is set, verify signature; otherwise accept raw
    const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
    let event: Stripe.Event;
    
    if (webhookSecret && sig) {
      event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
    } else {
      event = JSON.parse(body) as Stripe.Event;
    }

    logStep("Event received", { type: event.type });

    if (
      event.type === 'customer.subscription.created' ||
      event.type === 'customer.subscription.updated' ||
      event.type === 'customer.subscription.deleted'
    ) {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = subscription.customer as string;

      // Look up customer email from Stripe
      const customer = await stripe.customers.retrieve(customerId);
      if (customer.deleted || !('email' in customer) || !customer.email) {
        logStep("Customer deleted or no email", { customerId });
        return new Response(JSON.stringify({ received: true }), { status: 200 });
      }

      const email = customer.email;
      logStep("Customer email", { email, customerId });

      // Find user in Supabase by email
      const { data: users } = await supabase.auth.admin.listUsers();
      const user = users?.users?.find(u => u.email === email);
      if (!user) {
        logStep("No Supabase user found for email", { email });
        return new Response(JSON.stringify({ received: true }), { status: 200 });
      }

      if (event.type === 'customer.subscription.deleted') {
        // Only downgrade if this user has a stripe_customer_id (not manually granted)
        const { data: existingSub } = await supabase
          .from('user_subscriptions')
          .select('stripe_customer_id')
          .eq('user_id', user.id)
          .maybeSingle();

        if (existingSub?.stripe_customer_id) {
          await supabase.from('user_subscriptions').upsert({
            user_id: user.id,
            subscription_tier: 'free',
            stripe_customer_id: customerId,
            stripe_subscription_id: null,
            current_period_end: null,
            updated_at: new Date().toISOString(),
          }, { onConflict: 'user_id' });
          logStep("Subscription deleted, set to free", { userId: user.id });
        } else {
          logStep("Skipping delete for manually granted sub", { userId: user.id });
        }
      } else {
        // Created or updated
        const productId = subscription.items.data[0]?.price?.product as string;
        const tier = tierFromProduct(productId);
        const endRaw = subscription.current_period_end;
        const periodEnd = typeof endRaw === 'number'
          ? new Date(endRaw * 1000).toISOString()
          : null;

        await supabase.from('user_subscriptions').upsert({
          user_id: user.id,
          subscription_tier: tier,
          stripe_customer_id: customerId,
          stripe_subscription_id: subscription.id,
          current_period_end: periodEnd,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' });
        logStep("Subscription upserted", { userId: user.id, tier });
      }
    }

    return new Response(JSON.stringify({ received: true }), { status: 200 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    logStep("ERROR", { message: msg });
    return new Response(JSON.stringify({ error: msg }), { status: 400 });
  }
});
