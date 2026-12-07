// Supabase Edge Function: ai-reply
// Runs every minute (see server/sql/autopilot.sql). Finds Autopilot client
// messages whose reply is due, writes a reply in Slater's voice with the
// Anthropic API, and posts it in the client's thread. Anything the model
// isn't sure about, or that touches injuries, health, wellbeing or money,
// goes to Slater instead.
//
// Secrets (Supabase > Edge Functions > Secrets):
//   ANTHROPIC_API_KEY   from console.anthropic.com
//   CRON_SECRET         any long random string, also pasted into the cron job
//   AI_MODEL            optional, defaults to claude-sonnet-5-5
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const MODEL = Deno.env.get('AI_MODEL') || 'claude-sonnet-5-5';
// Built from 18 of Slater's WhatsApp chats (Dec 2026). The coach_ai.voice setting overrides it.
const DEFAULT_VOICE = "Short WhatsApp-style messages, usually 5 to 20 words. Often 2 or 3 short lines instead of one paragraph. Calls clients 'bro' most of the time, also 'man', 'my man', 'brother', 'mate', 'top man', 'good man'. High energy when they're winning: 'Let's go!', 'Amazing!!', 'Love that', 'That's what I like to hear!!!', 'Proud of ya', 'absolute killer'. Uses '!!' a lot and laughs with 'haha'. Emojis rarely, never more than one: 🐺 📈 👊 👍 🫡. When they slip: no guilt. 'Honestly it's fine, let's focus on what we can control', 'Don't feel bad, keep grinding', 'stepping stones brother'. Practical answers are short and specific (a swap, a number, a one-line why), then often a quick question back: 'How's nutrition been?', 'How you getting on?'. Explains the science in one plain line and laughs at it ('Sounds strange haha'). Keeps pushing the basics: tracking food, steps, weigh-ins, the community. Swears only now and then, and only if the client does. Casual, lower-case starts are fine, but spelt properly.";
const ESCALATE: [string, RegExp][] = [
  ['Injury or pain', /\b(injur\w*|pain\w*|hurt\w*|sore|tweak\w*|pulled|strain\w*|sprain\w*|swollen|swelling|physio\w*|torn|tore|dislocat\w*|numb\w*|tingl\w*)\b/i],
  ['Health check', /\b(doctor|gp|hospital|a&e|chest pain|dizz\w*|faint\w*|blood pressure|heart condition|medication|meds|diabet\w*|asthma)\b/i],
  ['Wellbeing', /\b(suicid\w*|kill myself|self[- ]?harm\w*|end it all|don'?t want to be here|starv\w*|purg\w*|binge\w*|making myself sick)\b/i],
  ['Billing', /\b(refund\w*|cancel\w*|money back|chargeback|complain\w*|unsubscribe|been charged|charged twice)\b/i],
];

type Msg = { id: string; client_id: string; from_coach: boolean; body: string; auto_id: string | null; created_at: string; ai_status: string | null };

function system(voice: string, examples: { client: string; slater: string }[], who: Record<string, unknown>) {
  return `You are replying to messages in the SlaterTrained coaching app on behalf of Slater, an online fitness coach for UK tradesmen aged 20 to 30. The client is on Autopilot, the low-ticket plan: their training, meal plan, habits and to-do list were built automatically, and their calories are reviewed every Monday from their weigh-ins.

HOW SLATER WRITES
${voice || DEFAULT_VOICE}

${examples.length ? 'REAL EXAMPLES OF SLATER REPLYING (match this style, not the content):\n' + examples.slice(0, 12).map(e => `Client: ${e.client}\nSlater: ${e.slater}`).join('\n\n') : ''}

THIS CLIENT
${JSON.stringify(who)}

RULES
- Reply as Slater, in his voice. Keep it to the length he would: usually 1 to 4 short sentences. Like him, you can send it as 2 or 3 separate WhatsApp-style messages: put a blank line between them.
- Answer from the client's own plan and targets above where you can. UK supermarket foods only (Tesco, Sainsbury's, Aldi, Lidl).
- Never promise results, a number of kg, or a date. Use effort language ("aim for", "stick with it and").
- Never diagnose, never give medical advice, never change their calories or programme yourself (the Monday review does that).
- If they want different foods in their meal plan, tell them to tap Change my meal plan on their meal plan screen: they untick the foods and it rebuilds on the same calories and protein. You can suggest a like-for-like swap for today too.
- Escalate instead of replying if the message mentions an injury, pain, illness, medication, a doctor, mental health, eating problems, money, refunds, cancelling, a complaint, or anything you're not sure Slater would say. Also escalate if they ask to speak to Slater personally.
- Never claim to be a human if asked directly. If asked "is this a bot", say some replies are drafted by Slater's AI assistant and that he reads the thread.

Answer with JSON only: {"escalate": false, "reason": "", "reply": "..."} or {"escalate": true, "reason": "short reason", "reply": ""}`;
}

function convo(rows: Msg[]) {
  const out: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const m of rows) {
    const role = m.from_coach ? 'assistant' : 'user';
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += '\n' + m.body;
    else out.push({ role, content: m.body });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

async function ask(sys: string, messages: { role: string; content: string }[]) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, max_tokens: 500, system: sys, messages }),
  });
  if (!r.ok) throw new Error(`Anthropic ${r.status}: ${await r.text()}`);
  const j = await r.json(), text = (j.content || []).map((b: { text?: string }) => b.text || '').join('');
  const m = text.match(/\{[\s\S]*\}/); if (!m) throw new Error('No JSON in reply');
  return JSON.parse(m[0]) as { escalate: boolean; reason: string; reply: string };
}

Deno.serve(async req => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return new Response('no', { status: 401 });
  const { data: s } = await db.from('coach_ai').select('*').eq('id', 1).single();
  if (!s?.is_on) return new Response('off');
  const { data: due } = await db.from('messages').select('*').eq('ai_status', 'queued').lte('ai_due', new Date().toISOString()).order('created_at').limit(25);
  const byClient = new Map<string, Msg[]>(); for (const m of (due || []) as Msg[]) byClient.set(m.client_id, [...(byClient.get(m.client_id) || []), m]);
  let sent = 0;
  for (const [cid, queued] of byClient) {
    const ids = queued.map(m => m.id), last = queued[queued.length - 1];
    try {
      const { data: hist } = await db.from('messages').select('*').eq('client_id', cid).order('created_at', { ascending: false }).limit(20);
      const rows = ((hist || []) as Msg[]).reverse();
      // Slater already replied himself after these came in: nothing to do.
      if (rows.some(m => m.from_coach && !m.auto_id && m.created_at > queued[0].created_at)) { await db.from('messages').update({ ai_status: 'answered' }).in('id', ids); continue; }
      const hit = ESCALATE.find(([, re]) => queued.some(m => re.test(m.body)));
      const { data: p } = await db.from('profiles').select('full_name, trade, goal, auto, tier, status').eq('id', cid).single();
      if (!p || p.tier !== 'autopilot' || p.status !== 'active') { await db.from('messages').update({ ai_status: 'answered' }).in('id', ids); continue; }
      const { data: t } = await db.from('targets').select('*').eq('client_id', cid).maybeSingle();
      const who = { first_name: String(p.full_name || '').split(' ')[0], trade: p.trade, goal: p.goal, targets: t, plan: p.auto };
      const out = hit ? { escalate: true, reason: hit[0], reply: '' } : await ask(system(s.voice, s.examples || [], who), convo(rows));
      if (out.escalate || !out.reply?.trim()) {
        await db.from('messages').update({ ai_status: 'slater', ai_reason: out.reason || 'Not sure' }).in('id', ids);
        await db.from('concerns').insert({ client_id: cid, topic: out.reason || 'Needs Slater', urgency: 'Urgent', body: 'Message (Autopilot, no AI reply sent): ' + last.body.slice(0, 280) });
        continue;
      }
      // Slater sends short bursts, so blank lines become separate messages (at most 3), a few seconds apart.
      const parts = out.reply.trim().split(/\n\s*\n/).map(x => x.trim()).filter(Boolean), bursts = parts.length > 3 ? [...parts.slice(0, 2), parts.slice(2).join('\n')] : parts;
      for (let i = 0; i < bursts.length; i++) await db.from('messages').insert({ client_id: cid, from_coach: true, body: bursts[i], auto_id: 'ai', read: false, created_at: new Date(Date.now() + i * 4000).toISOString() });
      await db.from('messages').update({ ai_status: 'sent' }).eq('id', last.id);
      if (ids.length > 1) await db.from('messages').update({ ai_status: 'covered' }).in('id', ids.slice(0, -1));
      sent++;
    } catch (e) {
      // Leave it queued; it will be tried again next minute. After 30 minutes, hand it to Slater.
      if (Date.now() - new Date(queued[0].created_at).getTime() > 30 * 6e4) {
        await db.from('messages').update({ ai_status: 'slater', ai_reason: 'AI reply failed' }).in('id', ids);
        await db.from('concerns').insert({ client_id: cid, topic: 'Needs Slater', urgency: 'Urgent', body: 'AI reply failed, please reply: ' + last.body.slice(0, 280) });
      }
      console.error(cid, e);
    }
  }
  return new Response(JSON.stringify({ sent }), { headers: { 'content-type': 'application/json' } });
});
