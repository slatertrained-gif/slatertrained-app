-- =====================================================================
-- The Tradie Transformation: Autopilot (low-ticket) additions, Dec 2026
-- Run AFTER slatertrained_schema.sql (Phase 1) and slatertrained_schema_v5.sql.
-- Adds: coaching tier and Stripe links on profiles, the AI reply queue on
-- messages, the coach's AI settings, and a job that runs the AI reply
-- function every minute.
-- Paste into Supabase > SQL Editor > New query > Run.
-- Not yet run against a live project: test it on a fresh project first.
-- =====================================================================

-- 1. Who's on which plan, and their Stripe subscription
alter table public.profiles
  add column if not exists tier                   text not null default 'full' check (tier in ('full', 'autopilot')),
  add column if not exists auto                   jsonb,          -- answers, hold, weekly reviews (same shape as the app's c.auto)
  add column if not exists stripe_customer_id     text unique,
  add column if not exists stripe_subscription_id text unique,
  add column if not exists subscription_status    text;           -- Stripe's status: active, trialing, past_due, canceled, unpaid

-- 2. The AI reply queue lives on the client's message
alter table public.messages
  add column if not exists ai_status text check (ai_status in ('queued', 'sent', 'slater', 'covered', 'answered')),
  add column if not exists ai_due    timestamptz,
  add column if not exists ai_reason text;
create index if not exists messages_ai_queue on public.messages (ai_due) where ai_status = 'queued';

-- 3. The coach's AI settings (one row)
create table if not exists public.coach_ai (
  id          int primary key default 1 check (id = 1),
  is_on       boolean not null default true,
  max_minutes int not null default 10 check (max_minutes between 1 and 60),
  quiet_from  time not null default '00:00',
  quiet_to    time not null default '07:00',
  disclose    boolean not null default true,
  voice       text not null default '',          -- the voice profile built from WhatsApp
  examples    jsonb not null default '[]'::jsonb, -- [{"client": "...", "slater": "..."}] real exchanges, used as examples
  updated_at  timestamptz not null default now()
);
insert into public.coach_ai (id, voice) values (1, 'Short WhatsApp-style messages, usually 5 to 20 words. Often 2 or 3 short lines instead of one paragraph. Calls clients ''bro'' most of the time, also ''man'', ''my man'', ''brother'', ''mate'', ''top man'', ''good man''. High energy when they''re winning: ''Let''s go!'', ''Amazing!!'', ''Love that'', ''That''s what I like to hear!!!'', ''Proud of ya'', ''absolute killer''. Uses ''!!'' a lot and laughs with ''haha''. Emojis rarely, never more than one: 🐺 📈 👊 👍 🫡. When they slip: no guilt. ''Honestly it''s fine, let''s focus on what we can control'', ''Don''t feel bad, keep grinding'', ''stepping stones brother''. Practical answers are short and specific (a swap, a number, a one-line why), then often a quick question back: ''How''s nutrition been?'', ''How you getting on?''. Explains the science in one plain line and laughs at it (''Sounds strange haha''). Keeps pushing the basics: tracking food, steps, weigh-ins, the community. Swears only now and then, and only if the client does. Casual, lower-case starts are fine, but spelt properly.') on conflict do nothing;
alter table public.coach_ai enable row level security;
create policy "coach_ai: coach only" on public.coach_ai for all to authenticated using (public.is_coach()) with check (public.is_coach());

-- 4. When an Autopilot client sends a message, queue it (or send it to Slater)
create or replace function public.queue_ai_reply() returns trigger language plpgsql security definer set search_path = public as $$
declare s public.coach_ai; t text; reason text; local_now timestamp; wait int; due timestamptz;
begin
  if new.from_coach then return new; end if;
  if (select tier from public.profiles where id = new.client_id) is distinct from 'autopilot' then return new; end if;
  select * into s from public.coach_ai where id = 1;
  t := lower(new.body);
  reason := case
    when t ~ '\m(injur|pain|hurt|sore|tweak|pulled|strain|sprain|swollen|swelling|physio|torn|tore|dislocat|numb|tingl)' then 'Injury or pain'
    when t ~ '\m(doctor|gp|hospital|a&e|chest pain|dizz|faint|blood pressure|heart condition|medication|meds|diabet|asthma)' then 'Health check'
    when t ~ '\m(suicid|kill myself|self ?-?harm|end it all|want to be here|starv|purg|binge|making myself sick)' then 'Wellbeing'
    when t ~ '\m(refund|cancel|money back|chargeback|complain|unsubscribe|been charged|charged twice)' then 'Billing'
  end;
  if reason is not null then
    new.ai_status := 'slater'; new.ai_reason := reason;
    insert into public.concerns (client_id, topic, urgency, body) values (new.client_id, reason, 'Urgent', 'Message (Autopilot, no AI reply sent): ' || left(new.body, 280));
    return new;
  end if;
  if not coalesce(s.is_on, false) then return new; end if;
  wait := greatest(2, coalesce(s.max_minutes, 10));
  local_now := (now() at time zone 'Europe/London');
  due := now() + make_interval(mins => 2 + floor(random() * (wait - 2))::int);
  -- Quiet hours (UK time): hold it until the end of the quiet window.
  if (s.quiet_from <= s.quiet_to and local_now::time >= s.quiet_from and local_now::time < s.quiet_to)
     or (s.quiet_from > s.quiet_to and (local_now::time >= s.quiet_from or local_now::time < s.quiet_to)) then
    due := ((case when local_now::time < s.quiet_to then local_now::date else local_now::date + 1 end + s.quiet_to)
            + make_interval(mins => 2 + floor(random() * (wait - 2))::int)) at time zone 'Europe/London';
  end if;
  new.ai_status := 'queued'; new.ai_due := due;
  return new;
end; $$;
drop trigger if exists queue_ai_reply on public.messages;
create trigger queue_ai_reply before insert on public.messages for each row execute function public.queue_ai_reply();

-- 5. Run the AI reply function every minute (needs the pg_cron and pg_net extensions:
--    Supabase > Database > Extensions > turn on pg_cron and pg_net first).
--    Replace YOUR-PROJECT-REF and YOUR-CRON-SECRET before running this part.
-- select cron.schedule('ai-replies', '* * * * *', $$
--   select net.http_post(
--     url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/ai-reply',
--     headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'YOUR-CRON-SECRET'),
--     body := '{}'::jsonb);
-- $$);
