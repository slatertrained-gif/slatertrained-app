# The server bits for Autopilot

The app itself is finished for Autopilot. These files are the parts that have to run on a server, because a phone can't take payments or answer messages while it's in someone's pocket. Nothing here is switched on yet.

| File | What it does |
| --- | --- |
| `sql/autopilot.sql` | Adds the Autopilot tier, Stripe links, the AI reply queue and your AI settings to the database. Injuries, health, wellbeing and billing messages go straight to you as an urgent concern. Everything else gets a reply time inside your limit, and nothing goes out between midnight and 7am (UK time). |
| `functions/ai-reply` | Every minute, picks up messages that are due, writes a reply in your voice with Claude, and posts it in the thread. If it isn't sure, or the message touches anything on the "come to me" list, it sends it to you instead. If you've already replied yourself, it does nothing. |
| `functions/stripe-webhook` | When someone buys Autopilot, creates their app account and emails them a sign-in link. Switches access off if they cancel or stop paying. Records each payment. |

## What Slater needs to set up (about an hour, once)

1. **Supabase**: create a free account and a project. Run the Phase 1 schema, then `slatertrained_schema_v5.sql`, then `sql/autopilot.sql`. Turn on the `pg_cron` and `pg_net` extensions.
2. **Anthropic**: create an account at console.anthropic.com, add a card, and create an API key. Replies cost roughly under 1p each.
3. **Stripe**: create the Autopilot product with a monthly price. Make a Payment Link for it and put it on a slatertrained.co.uk page as a Buy button. In Stripe Billing settings, switch on the emails for upcoming renewals and failed payments.
4. **Send Claude**: the Supabase Project URL and the anon key only. Add the secret keys yourself in Supabase under Edge Functions → Secrets. **Never paste the service role key, the Stripe secret key or the Anthropic key into a chat.**

## Before going live

- Check the column names against the Phase 1 schema. `profiles.email`, `full_name`, `role` and the `targets` table are assumed.
- Run a Stripe test-mode purchase end to end.
- Send 20 or so test messages, including injury and refund ones, and read every AI reply before switching it on for real clients.
