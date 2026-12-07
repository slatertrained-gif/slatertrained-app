// Supabase Edge Function: stripe-webhook
// Stripe calls this when someone buys Autopilot on slatertrained.co.uk and
// whenever their subscription changes. It creates their app account (they
// get a sign-in link by email), switches access on, and switches it off if
// they cancel or stop paying.
//
// Secrets (Supabase > Edge Functions > Secrets):
//   STRIPE_SECRET_KEY      Stripe > Developers > API keys (secret key)
//   STRIPE_WEBHOOK_SECRET  Stripe > Developers > Webhooks > this endpoint > Signing secret
//   APP_URL                https://slatertrained-gif.github.io/slatertrained-app/
// Deploy with "Verify JWT" switched OFF (Stripe can't send a Supabase token).
import Stripe from 'npm:stripe@17';
import { createClient } from 'jsr:@supabase/supabase-js@2';

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { httpClient: Stripe.createFetchHttpClient() });
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const ACTIVE = new Set(['active', 'trialing', 'past_due']); // past_due keeps access while Stripe retries the card

async function findOrCreate(email: string, name: string) {
  const { data: found } = await db.from('profiles').select('id').ilike('email', email).maybeSingle();
  if (found) return found.id as string;
  const { data, error } = await db.auth.admin.inviteUserByEmail(email, { redirectTo: Deno.env.get('APP_URL'), data: { full_name: name } });
  if (error) throw error;
  return data.user.id;
}

Deno.serve(async req => {
  const sig = req.headers.get('stripe-signature'), body = await req.text();
  let ev: Stripe.Event;
  try { ev = await stripe.webhooks.constructEventAsync(body, sig!, Deno.env.get('STRIPE_WEBHOOK_SECRET')!, undefined, Stripe.createSubtleCryptoProvider()); }
  catch (e) { return new Response(`Bad signature: ${(e as Error).message}`, { status: 400 }); }

  try {
    if (ev.type === 'checkout.session.completed') {
      const s = ev.data.object as Stripe.Checkout.Session;
      if (s.mode !== 'subscription') return new Response('ignored');
      const email = s.customer_details?.email, name = s.customer_details?.name || '';
      if (!email) throw new Error('No email on checkout');
      const id = await findOrCreate(email, name);
      await db.from('profiles').upsert({ id, email, full_name: name || email.split('@')[0], role: 'client', tier: 'autopilot', status: 'active',
        stripe_customer_id: String(s.customer), stripe_subscription_id: String(s.subscription), subscription_status: 'active', billing: 'Monthly' }, { onConflict: 'id' });
      if (s.amount_total) await db.from('payments').upsert({ client_id: id, amount: s.amount_total / 100, method: 'Stripe', stripe_ref: s.id }, { onConflict: 'stripe_ref' });
      await db.from('messages').insert({ client_id: id, from_coach: true, auto_id: 'welcome', body: `Welcome in, ${(name || 'mate').split(' ')[0]}. First job: tap Build my plan on your Today screen. 16 quick questions and your whole plan is built for you.` });
    }
    if (ev.type === 'customer.subscription.updated' || ev.type === 'customer.subscription.deleted') {
      const sub = ev.data.object as Stripe.Subscription, on = ev.type === 'customer.subscription.updated' && ACTIVE.has(sub.status);
      await db.from('profiles').update({ subscription_status: sub.status, status: on ? 'active' : 'inactive', ...(on ? {} : { deactivated_on: new Date().toISOString().slice(0, 10) }) }).eq('stripe_subscription_id', sub.id);
    }
    if (ev.type === 'invoice.paid') {
      const inv = ev.data.object as Stripe.Invoice;
      const { data: p } = await db.from('profiles').select('id').eq('stripe_customer_id', String(inv.customer)).maybeSingle();
      if (p && inv.amount_paid) await db.from('payments').upsert({ client_id: p.id, amount: inv.amount_paid / 100, method: 'Stripe', stripe_ref: inv.id }, { onConflict: 'stripe_ref' });
    }
  } catch (e) { console.error(ev.type, e); return new Response('error', { status: 500 }); } // Stripe retries on 500
  return new Response('ok');
});
