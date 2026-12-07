/* =====================================================================
   09j: v7 "premium" pass (Dec 2026, from the app audit).
   - Today: the workout comes first, then targets, food and to-dos; the
     check-ins, reviews and messages follow as quiet cards.
   - Train: only today's session gets the orange Start button.
   - Session: a suggested weight for every set (progressive overload).
   - Autopilot weekly review: works out each client's real calorie burn
     from 14 days of food logs and weigh-ins (the MacroFactor idea), and
     falls back to the simple weight-change rule when there isn't enough data.
   ===================================================================== */

// Reorder the children of the page's .content without touching what's inside them.
function reorderContent(html, rank) {
  const doc = new DOMParser().parseFromString(html, 'text/html'), box = doc.querySelector('.content'); if (!box) return html;
  const kids = [...box.children], foot = kids.filter(k => k.classList.contains('footer')), rest = kids.filter(k => !foot.includes(k));
  const scored = rest.map((el, i) => ({ el, i, r: rank(el) })).sort((a, b) => a.r - b.r || a.i - b.i);
  scored.forEach(s => box.appendChild(s.el)); foot.forEach(f => box.appendChild(f));
  return doc.body.innerHTML;
}

/* ---------- Today: workout first ---------- */
{ const _vt = VIEWS.client.today; VIEWS.client.today = function () {
  const h = _vt();
  try {
    return reorderContent(h, el => {
      const t = el.textContent || '', cls = el.classList;
      if (cls.contains('hero')) return 0;
      if (el.querySelector('[data-p*="auto"]') || /checking your training|GP says yes/.test(t)) return 1;   // Autopilot: Build my plan / on hold
      if (cls.contains('stripe') && /Today's session|Rest day|Done today/.test(t)) return 2;
      if (cls.contains('hot') && /one-off session/.test(t)) return 3;
      if (/Today's targets/.test(t)) return 4;
      if (el.querySelector('h3') && el.querySelector('h3').textContent.trim() === 'Fuel') return 5;
      if (cls.contains('todocard') || el.querySelector('.todo')) return 6;
      return 7;
    });
  } catch (e) { console.error('today order', e); return h; }
}; }

/* ---------- Train: one orange Start, on today's session ---------- */
{ const _tr = VIEWS.client.train; VIEWS.client.train = function () {
  const h = _tr();
  try {
    const doc = new DOMParser().parseFromString(h, 'text/html'); let changed = false;
    doc.querySelectorAll('.content > .row .btn:not(.ghost), .content .head ~ .row .btn:not(.ghost)').forEach(b => { b.classList.add('ghost'); changed = true; });
    doc.querySelectorAll('.content .card').forEach(card => {
      const isToday = /\btoday\b/i.test((card.querySelector('.small, .tiny, .sub') || {}).textContent || '');
      card.querySelectorAll('button.btn[data-go="session"]').forEach(b => { if (isToday && !b.classList.contains('ghost')) { b.classList.add('pri'); changed = true; } else if (!isToday && !b.classList.contains('ghost')) { b.classList.add('ghost'); changed = true; } });
    });
    return changed ? doc.body.innerHTML : h;
  } catch (e) { return h; }
}; }

/* ---------- Session: suggested weight on every set ---------- */
const SUG_STEP = { Barbell: 2.5, Machine: 2.5, Cable: 2.5, Dumbbells: 2, Kettlebell: 4, Other: 2.5, Bodyweight: 0 };
const repTop = r => { const n = String(r || '').match(/\d+/g); return n ? Math.max(...n.map(Number)) : null; };
function suggestFor(e, prev) {
  const x = DB.ex(e.exId) || {}, top = repTop(e.reps), step = SUG_STEP[x.equip] ?? 2.5;
  if (!prev.length) return { kind: 'new', top };
  const kg = Math.max(...prev.map(s => +s.kg || 0)), hitTop = top && prev.length >= Math.min(e.sets, prev.length) && prev.every(s => +s.reps >= top);
  if (hitTop && kg > 0 && step) return { kind: 'up', kg: Math.round((kg + step) * 2) / 2, reps: String(e.reps).match(/\d+/)[0], last: kg, top };
  if (hitTop && !kg) return { kind: 'reps', top };
  return { kind: 'same', kg, last: kg, reps: prev.map(s => s.reps) };
}
{ const _vs = VIEWS.client.session; VIEWS.client.session = function () {
  const first = !live || live.dayId !== ses.p.dayId || live.short !== !!ses.p.short;
  let h = _vs(); const c = me(), d = c && findDay(c, ses.p.dayId); if (!d || !live) return h;
  const base = live.short ? d.exercises.slice(0, 3).map(e => ({ ...e, sets: Math.max(2, e.sets - 1) })) : d.exercises;
  const key = JSON.stringify(live.swaps || {});
  if (first || !live.sug || live.sugKey !== key) {
    live.sugKey = key;
    live.sug = base.map((e, ei) => { const ex = live.swaps[ei] ? { ...e, exId: live.swaps[ei] } : e, prev = lastSetsFor(c.id, ex.exId), sg = suggestFor(ex, prev);
      for (let s = 0; s < e.sets; s++) { const v = live.sets[ei + '-' + s]; if (!v) continue; v.prev = prev[s] || prev[prev.length - 1] || null;
        if (sg.kind === 'up') v.prev = { kg: sg.kg, reps: +sg.reps }; } return sg; });
    h = _vs();
  }
  try {
    const u = c.units, doc = new DOMParser().parseFromString(h, 'text/html'), cards = [...doc.querySelectorAll('.content section.card')].filter(s => s.querySelector('.setrow'));
    cards.forEach((card, ei) => { const sg = live.sug[ei]; if (!sg) return; const p = doc.createElement('p'); p.className = 'sugline small';
      p.textContent = sg.kind === 'up' ? `Go up to ${kgTo(sg.kg, u)}${u} today. You hit ${sg.top} reps on every set last time.`
        : sg.kind === 'same' ? (sg.kg ? `Same weight as last time, ${kgTo(sg.kg, u)}${u}. Beat ${sg.reps.join(', ')} reps.` : `Beat last time: ${sg.reps.join(', ')} reps.`)
        : sg.kind === 'reps' ? `You hit ${sg.top} reps on every set last time. Slow the reps down or add a pause to make it harder.`
        : `First time on this one. Pick a weight you could do ${sg.top ? sg.top + 2 : 'a couple more'} reps with, and nail the form.`;
      const head = card.querySelector('.row.between'); head && head.after(p); });
    const sub = doc.querySelector('.content .head .sub'); if (sub) sub.textContent = 'Grey numbers are today\'s target. Tick a set and they fill in.';
    return doc.body.innerHTML;
  } catch (e) { console.error('suggest', e); return h; }
}; }

/* ---------- Autopilot: real calorie burn from food logs and weigh-ins ---------- */
const AP_OFFSET = { cut: -400, bulk: 400, recomp: -150, maintain: 0 };
function apBurn(c, t) {
  const from = addDays(t, -13), days = [...Array(14)].map((_, i) => addDays(from, i));
  const kcalByDay = {}; S.food.filter(f => f.clientId === c.id && f.date >= from && f.date <= t).forEach(f => kcalByDay[f.date] = (kcalByDay[f.date] || 0) + f.kcal * (f.qty || 1));
  const logged = days.filter(d => (kcalByDay[d] || 0) >= 1200);   // skip half-logged days
  const w = S.daily.filter(x => x.clientId === c.id && x.weight && x.date >= from && x.date <= t).map(x => ({ x: apGap(from, x.date), y: +x.weight }));
  if (logged.length < 10 || w.length < 6) return null;
  const n = w.length, mx = w.reduce((a, p) => a + p.x, 0) / n, my = w.reduce((a, p) => a + p.y, 0) / n;
  const slope = w.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / (w.reduce((a, p) => a + (p.x - mx) ** 2, 0) || 1);   // kg per day
  const intake = logged.reduce((a, d) => a + kcalByDay[d], 0) / logged.length;
  return { burn: Math.round(intake - slope * 7700), intake: Math.round(intake), perWeek: slope * 7, logged: logged.length };
}
{ const _rv = apReview; apReview = function (c, force) {
  const A = c.auto; if (!A || A.hold || c.status !== 'active') return null;
  const t = today(); if (!force && apGap(A.lastReview || A.date, t) < 7) return null;
  const b = apBurn(c, t); if (!b) return _rv(c, force);
  A.lastReview = t; A.burn = b.burn;
  const T = c.targets.site, goal = (c.calc && c.calc.in && c.calc.in.goal) || 'maintain', aim = b.burn + (AP_OFFSET[goal] ?? 0);
  const floor = Math.max(1500, Math.round(((c.calc && c.calc.res && c.calc.res.bmr) || 0) * 1.1));
  let kcal = Math.abs(aim - T.kcal) < 75 ? T.kcal : T.kcal + Math.max(-200, Math.min(200, aim - T.kcal)); kcal = Math.max(floor, Math.round(kcal / 5) * 5);
  const dk = kcal - T.kcal, wk = (b.perWeek >= 0 ? '+' : '') + b.perWeek.toFixed(1) + 'kg a week';
  let text = `Weekly review: over the last 2 weeks you averaged ${b.intake.toLocaleString('en-GB')} calories and your weight trend is ${wk}. That puts your real burn at about ${b.burn.toLocaleString('en-GB')} a day.`;
  if (dk) { const carbs = Math.max(50, T.c + Math.round(dk / 4)), nt = { ...T, kcal, c: carbs }; c.targets.site = { ...nt }; c.targets.rest = { ...nt }; apRebuildMeals(c);
    text += ` So calories go ${dk < 0 ? 'down' : 'up'} by ${Math.abs(dk)} to ${kcal}, all from carbs (now ${carbs}g). Protein stays at ${T.p}g. Your meal plan's been updated to match.`; }
  else text += ` Your ${T.kcal} calories are right where they need to be, so nothing changes. Same again this week.`;
  A.reviews.push({ date: t, burn: b.burn, delta: dk, kcal: c.targets.site.kcal, method: 'burn' });
  S.messages.push({ id: uid(), clientId: c.id, from: 'coach', text, ts: Date.now(), read: false, auto: true });
  return dk;
}; }
