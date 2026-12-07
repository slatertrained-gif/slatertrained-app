/* =====================================================================
   09i: Autopilot, the low-ticket plan.
   A client answers the macro calculator plus 7 more questions and gets
   everything set up on its own: targets, a training programme built for
   their kit, days and level, a meal plan that hits their numbers, habits,
   a to-do list, their roadmap and a welcome message. Every 7 days a
   review checks their weigh-ins and nudges calories. Client messages are
   queued for an AI reply in Slater's voice (the server does the replying,
   see server/README.md); injuries and anything serious go to Slater.
   ===================================================================== */

/* ---------- the extra questions (steps 10–16, after the calculator) ---------- */
const AP_STEPS = {
  10: { key: 'kit', title: 'Where you train', sub: 'Your programme is built around the kit you have.', opts: [['gym', 'Full gym', 'Barbells, machines and cables'], ['db', 'Dumbbells at home', 'A pair of dumbbells, a bench or the floor'], ['bw', 'No kit', 'Bodyweight only: home, a hotel room, the yard']] },
  11: { key: 'len', title: 'Session length', sub: 'How long can you train for, start to finish?', opts: [['30', '30 minutes', 'In and out'], ['45', '45 minutes', 'Most lads pick this'], ['60', '60 minutes', 'A proper session']] },
  12: { key: 'exp', title: 'Training experience', sub: 'Be honest. It sets how hard the plan starts.', opts: [['new', 'New or coming back', 'Under 6 months of regular training'], ['some', 'Some experience', '6 months to 2 years'], ['exp', 'Experienced', '2 years or more, you know the main lifts']] },
  13: { key: 'shift', title: 'Your shifts', sub: 'So your habits and meals fit your day.', two: true, opts: [['early', 'Early starts', 'On site before 7am'], ['days', 'Normal days', 'Start between 7 and 9'], ['nights', 'Nights', 'Working through the night'], ['mixed', 'It changes', 'Rota, or all over the place']] },
  14: { key: 'avoid', multi: true, title: 'Foods you won\'t eat', sub: 'Pick any that apply. Your meal plan leaves them out.', opts: [['none', 'I eat everything', 'No restrictions'], ['fish', 'No fish', 'Tuna, salmon'], ['pork', 'No pork', 'Bacon, sausage'], ['dairy', 'No dairy', 'Milk, yoghurt, cheese, whey'], ['veg', 'Vegetarian', 'No meat or fish']] },
  15: { key: 'inj', title: 'Injuries', sub: 'Anything injured, or anything a doctor has told you to avoid?', opts: [['no', 'Nothing', 'Good to go'], ['yes', 'Yes', 'Slater checks your training plan before you start']] },
  16: { key: 'parq', title: 'Health check', sub: 'Has a doctor ever said you have a heart condition, do you get chest pain, dizziness or fainting when you\'re active, or is there any other medical reason you shouldn\'t exercise?', opts: [['no', 'No', 'None of that applies to me'], ['yes', 'Yes, one of those applies', 'Check with your GP before training. Your food and habits start today']] }
};
// Slater's voice, from 18 WhatsApp chats (1,637 of his messages), Dec 2026. Style only: no client details.
const AP_VOICE = "Short WhatsApp-style messages, usually 5 to 20 words. Often 2 or 3 short lines instead of one paragraph. Calls clients 'bro' most of the time, also 'man', 'my man', 'brother', 'mate', 'top man', 'good man'. High energy when they're winning: 'Let's go!', 'Amazing!!', 'Love that', 'That's what I like to hear!!!', 'Proud of ya', 'absolute killer'. Uses '!!' a lot and laughs with 'haha'. Emojis rarely, never more than one: 🐺 📈 👊 👍 🫡. When they slip: no guilt. 'Honestly it's fine, let's focus on what we can control', 'Don't feel bad, keep grinding', 'stepping stones brother'. Practical answers are short and specific (a swap, a number, a one-line why), then often a quick question back: 'How's nutrition been?', 'How you getting on?'. Explains the science in one plain line and laughs at it ('Sounds strange haha'). Keeps pushing the basics: tracking food, steps, weigh-ins, the community. Swears only now and then, and only if the client does. Casual, lower-case starts are fine, but spelt properly.";
const AP_LBL = { 10: 'Kit', 11: 'Time', 12: 'Level', 13: 'Shifts', 14: 'Food', 15: 'Injuries', 16: 'Health' };
const AP_STEP_TARGET = { '1.0': 7000, '1.05': 8000, '1.1': 10000, '1.15': 12000, '1.2': 12000 };

/* ---------- programme generator ---------- */
// Each movement: [full gym, dumbbells at home, no kit]. null = skip that slot for that kit.
const AP_EX = {
  squat: ['Barbell Back Squat', 'Goblet Squat', 'Bodyweight Squat'], quad2: ['Leg Press', 'Bulgarian Split Squat', 'Tempo Bodyweight Squat'],
  hinge: ['Romanian Deadlift', 'Dumbbell Romanian Deadlift', 'Single-Leg Hip Hinge'], glute: ['Barbell Hip Thrust', 'Dumbbell Glute Bridge', 'Single-Leg Glute Bridge'],
  single: ['Bulgarian Split Squat', 'Dumbbell Reverse Lunge', 'Bodyweight Lunge'], hamcurl: ['Lying Leg Curl', 'Dumbbell Leg Curl', 'Single-Leg Slider Curl'],
  calf: ['Standing Calf Raise', 'Single-Leg Dumbbell Calf Raise', 'Single-Leg Calf Raise'],
  hpush: ['Barbell Bench Press', 'Dumbbell Bench Press', 'Press-Up'], ipush: ['Incline Dumbbell Press', 'Incline Dumbbell Press', 'Decline Press-Up'],
  mpush: ['Machine Chest Press', 'Dumbbell Floor Press', 'Diamond Press-Up'], vpush: ['Seated Dumbbell Shoulder Press', 'Seated Dumbbell Shoulder Press', 'Pike Press-Up'],
  hpull: ['Chest-Supported Row', 'Single-Arm Dumbbell Row', 'Inverted Row'], vpull: ['Lat Pulldown', 'Dumbbell Pullover', 'Towel Row'],
  row2: ['Seated Cable Row', 'Two-Arm Bent-Over Dumbbell Row', 'Feet-Elevated Inverted Row'],
  lat: ['Dumbbell Lateral Raise', 'Dumbbell Lateral Raise', null], rear: ['Face Pull', 'Bent-Over Rear Delt Fly', null],
  bi: ['EZ-Bar Curl', 'Dumbbell Curl', 'Towel Bicep Curl'], bi2: ['Hammer Curl', 'Hammer Curl', null], tri: ['Cable Tricep Pushdown', 'Overhead Dumbbell Extension', 'Tricep Dip'],
  core: ['Cable Crunch', 'Dumbbell Dead Bug', 'Dead Bug'], core2: ['Hanging Leg Raise', 'Leg Raise', 'Plank']
};
const AP_COMPOUND = new Set(['squat', 'quad2', 'hinge', 'glute', 'single', 'hpush', 'ipush', 'mpush', 'vpush', 'hpull', 'vpull', 'row2']);
const AP_DAY = {
  FA: ['squat', 'hpush', 'hpull', 'hinge', 'vpush', 'core', 'bi'], FB: ['single', 'vpull', 'ipush', 'glute', 'lat', 'tri', 'core2'], FC: ['quad2', 'row2', 'mpush', 'hamcurl', 'rear', 'bi2', 'calf'],
  UA: ['hpush', 'hpull', 'vpush', 'vpull', 'lat', 'tri', 'bi'], LA: ['squat', 'hinge', 'single', 'hamcurl', 'calf', 'core'],
  UB: ['ipush', 'row2', 'mpush', 'vpull', 'rear', 'bi2', 'tri'], LB: ['quad2', 'glute', 'single', 'hamcurl', 'calf', 'core2'],
  PU: ['hpush', 'ipush', 'vpush', 'lat', 'tri', 'mpush'], PL: ['vpull', 'hpull', 'row2', 'rear', 'bi', 'bi2'], LG: ['squat', 'hinge', 'single', 'hamcurl', 'calf', 'core']
};
const AP_SPLIT = { 2: [['Full Body A', 'FA'], ['Full Body B', 'FB']], 3: [['Full Body A', 'FA'], ['Full Body B', 'FB'], ['Full Body C', 'FC']],
  4: [['Upper A', 'UA'], ['Lower A', 'LA'], ['Upper B', 'UB'], ['Lower B', 'LB']], 5: [['Push', 'PU'], ['Pull', 'PL'], ['Legs', 'LG'], ['Upper', 'UA'], ['Lower', 'LB']] };
const AP_WD = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 4, 5, 6] };
const apDays = D => Math.min(5, Math.max(2, parseInt(D.training) || 3));

function apProgramme(c, D) {
  const n = apDays(D), k = { gym: 0, db: 1, bw: 2 }[D.kit] ?? 0, per = { 30: 4, 45: 5, 60: 6 }[D.len] || 5, exp = D.exp || 'new';
  const byName = new Map(S.exercises.map(e => [e.name.toLowerCase(), e]));
  const days = AP_SPLIT[n].map(([name, key], i) => {
    const ex = [];
    for (const slot of AP_DAY[key]) {
      if (ex.length >= per) break;
      const nm = AP_EX[slot][k], e = nm && byName.get(nm.toLowerCase()); if (!e || ex.some(x => x.exId === e.id)) continue;
      const comp = AP_COMPOUND.has(slot), plank = /plank/i.test(nm), bw = k === 2;
      const sets = exp === 'new' ? (comp ? 3 : 2) : exp === 'exp' && comp && per >= 6 ? 4 : 3;
      const reps = plank ? '30–45s' : slot.startsWith('core') ? '10–15' : bw ? (comp ? '10–15' : '12–20') : comp ? (exp === 'new' ? '10–12' : exp === 'some' ? '8–10' : '6–8') : '10–15';
      ex.push({ exId: e.id, sets, reps, rpe: exp === 'new' ? 7 : 8, rest: comp ? (bw ? 75 : exp === 'new' ? 90 : 120) : 60, tempo: '', notes: '', ss: '' });
    }
    return { id: uid(), name, weekday: AP_WD[n][i], exercises: ex };
  });
  const kit = { gym: 'gym', db: 'dumbbell', bw: 'no-kit' }[D.kit] || 'gym';
  return { id: uid(), name: `${first(c.name)}'s ${n}-day ${kit} plan`, isTemplate: false, clientId: c.id, weeks: 12, auto: true, days,
    notes: (exp === 'new' ? 'First 2 weeks: leave 2–3 reps in the tank on every set and nail the technique. Watch the demo on anything new. ' : 'Leave 1–2 reps in the tank on most sets. ')
      + 'Each week, add a rep or a small bit of weight to every exercise. When you hit the top of the rep range on every set, go up in weight and start back at the bottom. Missed a day? Do the next session in the list, don\'t try to catch up.' };
}

/* ---------- meal plan generator (UK supermarket foods, values as on the packet) ---------- */
const AP_AVOID = {
  fish: ['Tin of tuna', 'Salmon fillet'], pork: ['Bacon medallions', 'Sausage roll'],
  dairy: ['0% Greek yoghurt', 'Cottage cheese', 'Semi-skimmed milk', 'Cheddar', 'Flat white', 'Protein shake', 'Protein bar'],
  veg: ['Chicken breast', '5% beef mince', '2% turkey mince', 'Tin of tuna', 'Cooked chicken pieces', 'Salmon fillet', 'Bacon medallions', 'Sirloin steak', 'Beef jerky', 'Meal deal sandwich', 'Sausage roll', 'Chicken tikka wrap']
};
const AP_MEALS = {
  Breakfast: [['Oats', '0% Greek yoghurt', 'Banana'], ['Large eggs', 'Wholemeal bread'], ['Oats', 'Protein shake', 'Banana'], ['Bagel', 'Peanut butter', 'Banana'], ['Large eggs', 'Baked beans', 'Wholemeal bread']],
  Lunch: [['Chicken breast', 'Microwave rice pouch', 'Frozen veg', 'Sweet chilli sauce'], ['Tin of tuna', 'Wholemeal wrap', 'Bag of salad', 'Light mayo'], ['Cooked chicken pieces', 'Wholemeal wrap', 'Bag of salad'], ['Large eggs', 'Baked beans', 'Wholemeal bread'], ['Houmous', 'Wholemeal wrap', 'Bag of salad', 'Baked beans']],
  Dinner: [['5% beef mince', 'Potatoes', 'Broccoli'], ['Salmon fillet', 'Sweet potato', 'Frozen veg'], ['2% turkey mince', 'Wholemeal pasta', 'Frozen veg'], ['Chicken breast', 'Potatoes', 'Broccoli'], ['Large eggs', 'Potatoes', 'Baked beans', 'Frozen veg']],
  Snacks: [['Protein shake', 'Apple'], ['Cottage cheese', 'Mixed berries'], ['0% Greek yoghurt', 'Mixed berries'], ['Beef jerky', 'Banana'], ['Rice cakes', 'Peanut butter'], ['Houmous', 'Rice cakes']]
};
const AP_TOPUPS = ['Protein shake', '0% Greek yoghurt', 'Cottage cheese', 'Tin of tuna', 'Cooked chicken pieces', 'Beef jerky', 'Large eggs', 'Baked beans'];
// Like-for-like swaps, used when a meal has a food the client won't eat.
const AP_SWAP = { 'Protein': ['Chicken breast', 'Cooked chicken pieces', '2% turkey mince', '5% beef mince', 'Tin of tuna', 'Large eggs', '0% Greek yoghurt', 'Cottage cheese', 'Protein shake', 'Baked beans'],
  'Carbs': ['Microwave rice pouch', 'Potatoes', 'Sweet potato', 'Wholemeal pasta', 'Wholemeal wrap', 'Wholemeal bread', 'Oats', 'Bagel', 'Rice cakes', 'Granola'],
  'Fruit & veg': ['Frozen veg', 'Broccoli', 'Bag of salad', 'Banana', 'Apple', 'Mixed berries'], 'Extras': ['Cashew nuts', 'Peanut butter', 'Houmous', 'Half an avocado', 'Light mayo', 'Sweet chilli sauce', 'Olive oil'] };
const apFood = (n, qty = 1) => { const x = FOODS.find(f => f[0] === n); return { name: x[0], serving: x[1], qty, kcal: x[2], p: x[3], c: x[4], f: x[5], fib: null, sug: null, sat: null, salt: null }; };
const apCat = n => (FOODS.find(f => f[0] === n) || [])[6];

function apFitDay(day, T, allowed) {
  const items = () => MEALS.flatMap(m => day[m]), tot = () => planDayTot(day);
  // 1. Protein first: bigger portions of the main protein, then a top-up snack.
  for (let i = 0; i < 8 && tot().p < T.p - 10; i++) {
    const main = ['Dinner', 'Lunch'].map(m => day[m].find(x => apCat(x.name) === 'Protein' && x.qty < 2)).find(Boolean);
    if (main) { main.qty += 0.5; continue; }
    const extra = AP_TOPUPS.find(n => allowed(n) && !day.Snacks.some(x => x.name === n));
    if (!extra) break; day.Snacks.push(apFood(extra));
  }
  // 2. Calories: move carb portions in half-servings until within 60 kcal.
  for (let i = 0; i < 24; i++) {
    const k = tot().kcal, carbs = items().filter(x => apCat(x.name) === 'Carbs');
    if (k < T.kcal - 60) { const up = carbs.filter(x => x.qty < 3).sort((a, b) => a.qty - b.qty)[0]; if (!up) { const pb = allowed('Peanut butter') ? 'Peanut butter' : 'Olive oil'; const ex = day.Snacks.find(x => x.name === pb); if (ex) ex.qty += 1; else day.Snacks.push(apFood(pb)); continue; } up.qty += 0.5; }
    else if (k > T.kcal + 60) { const dn = carbs.filter(x => x.qty > 0.5).sort((a, b) => b.qty - a.qty)[0]; if (dn) { dn.qty -= 0.5; continue; } const fat = items().find(x => apCat(x.name) === 'Extras' && x.qty > 0.5); if (fat) { fat.qty -= 0.5; continue; } break; }
    else break;
  }
  return day;
}
function apMealPlan(c, D, T) {
  const bad = new Set([...(D.avoid || '').split(',').flatMap(a => AP_AVOID[a] || []), ...((c.auto && c.auto.dislikes) || [])]), allowed = n => !bad.has(n);
  // Meals with nothing to swap come first; otherwise swap the odd food like for like, or drop it.
  const fix = meal => { const out = []; meal.forEach(n => { const x = allowed(n) ? n : (AP_SWAP[apCat(n)] || []).find(o => allowed(o) && !meal.includes(o) && !out.includes(o)); if (x && !out.includes(x)) out.push(x); }); return out; };
  const pick = (m, i) => { const opts = AP_MEALS[m].map(meal => ({ meal: fix(meal), swaps: meal.filter(n => !allowed(n)).length })).filter(o => o.meal.length).sort((a, b) => a.swaps - b.swaps); return ((opts[i] || opts[0] || {}).meal || []).map(n => apFood(n)); };
  const day = i => apFitDay({ Breakfast: pick('Breakfast', i), Lunch: pick('Lunch', i), Dinner: pick('Dinner', i), Snacks: pick('Snacks', i) }, T, allowed);
  const site = day(0), rest = day(1), st = planDayTot(site);
  const notes = [`Built for ${T.kcal} kcal and ${T.p}g protein a day. Two menus: use either on any day, same calories. Everything from Tesco, Sainsbury's, Aldi or Lidl. Swap like for like in the food library and log what you actually eat.`,
    D.shift === 'early' ? 'Early starts: make the breakfast the night before (overnight oats, or boil the eggs) and eat it in the van.' : D.shift === 'nights' ? 'Nights: your "breakfast" is your first meal after you wake up, wherever that lands.' : '',
    st.p < T.p - 20 ? 'Protein runs a bit short with your food choices. Add a top-up from the Protein top-ups list each day.' : ''].filter(Boolean).join(' ');
  return { id: uid(), name: `${first(c.name)}'s plan (${T.kcal} kcal)`, notes, by: 'auto', auto: true, clientId: c.id, ts: Date.now(), days: { site, rest } };
}

/* ---------- habits, to-dos, welcome ---------- */
function apHabits(D, r, steps) {
  const L = [{ label: `Drink ${r.water}L of water` }, { label: `Hit ${r.p}g protein` }, { label: `${steps.toLocaleString('en-GB')} steps` }];
  if (D.sleep !== 'good') L.push(D.shift === 'nights' ? { label: '7 hours sleep after a night shift, phone in another room' } : { label: D.shift === 'early' ? 'In bed by 9:30pm' : 'In bed by 10:30pm', days: [0, 1, 2, 3, 4] });
  if (D.struggle === 'time' || D.struggle === 'structure') L.push({ label: 'Sort tomorrow\'s food tonight', days: [0, 1, 2, 3, 4] });
  if (D.struggle === 'weekends') L.push({ label: 'Log your food at the weekend too', days: [6, 0] });
  if (D.struggle === 'tracking' || D.diet === 'poor') L.push({ label: 'Log every meal in Fuel' });
  if (D.diet === 'poor') L.push({ label: 'No energy drinks before midday', days: [1, 2, 3, 4, 5] });
  return L.slice(0, 6);
}
function apTasks(D, n) {
  const firstDay = AP_WD[n].map(wd => (wd - dow(today()) + 7) % 7 || 7).sort((a, b) => a - b)[0];
  const T = [{ title: 'Take your starting photos: front, side and back', link: 'progress', repeat: 'once', dueIn: 1 }, { title: 'Weigh in first thing, after the toilet', link: 'progress', repeat: 'days', days: [1, 3, 5] },
    { title: 'Progress photos', link: 'progress', repeat: 'days', days: [0] }];
  if (D.parq !== 'yes' && D.inj !== 'yes') T.splice(1, 0, { title: 'Do your first session. Watch the demos first', link: 'train', repeat: 'once', dueIn: firstDay });
  if (['time', 'structure', 'protein'].includes(D.struggle)) T.push({ title: 'Batch cook for the week', link: 'fuel', repeat: 'days', days: [0] });
  return T;
}
const apDayNames = n => AP_WD[n].map(d => DAYN[d]).join(', ');

function apBuild(c, D, r) {
  const again = !!(c.auto && c.auto.built), n = apDays(D), T = { kcal: r.kcal, p: r.p, c: r.c, f: r.f }, steps = AP_STEP_TARGET[D.steps] || 10000;
  const hold = D.parq === 'yes' ? 'health' : D.inj === 'yes' ? 'injury' : '';
  c.tier = 'autopilot';
  c.targets.site = { ...T }; c.targets.rest = { ...T }; c.targets.steps = steps;
  c.stats = { ...(c.stats || {}), sex: D.sex, age: D.ageN, height: D.height };
  c.calc = { in: { job: D.job, activity: D.activity, steps: D.steps, goal: D.goal, training: D.training }, res: r, date: today() };
  const day = S.daily.find(x => x.clientId === c.id && x.date === today());
  if (day) { if (!day.weight) day.weight = D.weight; } else S.daily.push({ clientId: c.id, date: today(), weight: D.weight, steps: null, water: 0, sleep: null, habits: [], siteDay: true });
  // Programme: replace an old automatic one if it was never trained.
  const old = c.auto && c.auto.progId; if (old && !S.logs.some(l => l.progId === old)) S.programmes = S.programmes.filter(p => p.id !== old);
  const prog = apProgramme(c, D); S.programmes.push(prog); c.programmeId = hold ? null : prog.id;
  // Meal plan: one per client, rebuilt each time.
  S.mealPlans = S.mealPlans.filter(p => !(p.auto && p.clientId === c.id)); const mp = apMealPlan(c, D, T); S.mealPlans.push(mp); c.mealPlanId = mp.id;
  // Habits and tasks: swap the automatic ones, keep anything Slater added by hand.
  c.habits = (c.habits || []).filter(h => !h.auto);
  apHabits(D, r, steps).forEach(h => { if (!c.habits.some(x => x.label.toLowerCase() === h.label.toLowerCase())) c.habits.push({ id: uid(), label: h.label, days: h.days, auto: true }); });
  S.tasks = S.tasks.filter(t => !(t.auto && t.clientId === c.id && !Object.keys(t.done || {}).length));
  apTasks(D, n).forEach(t => S.tasks.push({ id: uid(), clientId: c.id, title: t.title, note: '', link: t.link, repeat: t.repeat, days: t.days || [], due: t.repeat === 'once' && t.dueIn ? addDays(today(), t.dueIn) : '', done: {}, start: today(), ts: Date.now(), auto: true }));
  if (typeof tplRoadmap === 'function' && !S.pages.some(p => !p.trashed && Array.isArray(p.share) && p.share.length === 1 && p.share[0] === c.id && /roadmap/i.test(p.title))) tplRoadmap(c, null);
  if (hold) S.concerns.push({ id: uid(), clientId: c.id, cat: hold === 'health' ? 'Health check' : 'Injury or pain', urgency: 'today', ts: Date.now(), status: 'open', reply: '', seen: false, auto: true,
    text: hold === 'health' ? 'Autopilot sign-up: answered YES to the health check. Training is on hold until you clear it (Autopilot screen).' : `Autopilot sign-up injury: ${String(D.injText || '').trim()}. Training is on hold until you approve the plan (Autopilot screen).` });
  const name = first(c.name), len = D.len || '45';
  const train = hold === 'health' ? 'Before you start training, check with your GP that you\'re fine to exercise, and tell me when you have. Your food and habits start today.'
    : hold === 'injury' ? `Before you start training I want to check your programme around that ${D.injText ? 'injury' : 'issue'}. I\'ll be in touch about it. Your food and habits start today.`
    : `Your programme is ${n} sessions a week (${apDayNames(n)}), about ${len} minutes each. Watch the demo on anything you haven't done before.`;
  const text = again ? `Your plan's been rebuilt from your new answers. ${T.kcal} calories and ${T.p}g protein a day. ${train}`
    : `Right ${name}, you're all set up. Your targets are ${T.kcal} calories and ${T.p}g protein a day, the same every day. ${train}\n\nYour meal plan, habits and to-do list are all on your Today screen.\n\nYour number one job for the first two weeks: ${MC_PRIORITY(T.p)[D.struggle] || MC_PRIORITY(T.p).consistency}\n\nWeigh in Monday, Wednesday and Friday first thing. Every Monday your weigh-ins get reviewed and your calories adjusted if they need to be.${S.settings.ai && S.settings.ai.disclose ? ' Some replies in here are drafted by my AI assistant, trained on how I coach. Anything about an injury comes straight to me.' : ''}`;
  S.messages.push({ id: uid(), clientId: c.id, from: 'coach', text, ts: Date.now(), read: false, auto: true });
  const dislikes = (c.auto && c.auto.dislikes) || [];
  const keep = ['kit', 'len', 'exp', 'shift', 'avoid', 'inj', 'injText', 'parq', 'goal', 'training', 'diet', 'sleep', 'struggle', 'job', 'activity', 'steps'];
  c.auto = { built: ((c.auto && c.auto.built) || 0) + 1, date: (c.auto && c.auto.date) || today(), rebuilt: today(), in: Object.fromEntries(keep.map(k => [k, D[k] || ''])), hold, dislikes, progId: prog.id, mealPlanId: mp.id, reviews: (c.auto && c.auto.reviews) || [], lastReview: (c.auto && c.auto.lastReview) || today() };
  save();
}

function apRebuildMeals(c) {
  const T = { ...c.targets.site }; S.mealPlans = S.mealPlans.filter(p => !(p.auto && p.clientId === c.id));
  const mp = apMealPlan(c, { ...(c.auto.in || {}) }, T); S.mealPlans.push(mp); c.mealPlanId = mp.id; c.auto.mealPlanId = mp.id; return mp;
}

/* ---------- weekly review: nudge calories from the weigh-ins ---------- */
const apAvg = (c, from, to) => { const w = S.daily.filter(x => x.clientId === c.id && x.weight && x.date >= from && x.date <= to).map(x => +x.weight); return w.length >= 3 ? w.reduce((a, b) => a + b, 0) / w.length : null; };
const apGap = (a, b) => Math.round((D(b) - D(a)) / 864e5);
function apReview(c, force) {
  const A = c.auto; if (!A || A.hold || c.status !== 'active') return null;
  const t = today(); if (!force && apGap(A.lastReview || A.date, t) < 7) return null;
  A.lastReview = t;
  const a1 = apAvg(c, addDays(t, -6), t), a0 = apAvg(c, addDays(t, -13), addDays(t, -7)), T = c.targets.site, goal = (c.calc && c.calc.in && c.calc.in.goal) || 'maintain';
  const logged = new Set(S.food.filter(f => f.clientId === c.id && f.date >= addDays(t, -6)).map(f => f.date)).size, kg = x => x.toFixed(1) + 'kg';
  let delta = 0, text;
  if (a1 == null || a0 == null) text = `Weekly review: I need at least 3 weigh-ins a week to see where you're at. Weigh in Monday, Wednesday and Friday first thing and we'll go again next week. Targets stay at ${T.kcal} calories and ${T.p}g protein.`;
  else {
    const pct = (a1 - a0) / a0 * 100;
    if (goal === 'cut') delta = pct > -0.2 ? -150 : pct < -1.2 ? 150 : 0; else if (goal === 'bulk') delta = pct < 0.1 ? 150 : pct > 0.6 ? -150 : 0; else delta = pct < -0.6 ? 100 : pct > 0.6 ? -100 : 0;
    const head = `Weekly review: your average this week was ${kg(a1)}, last week ${kg(a0)}.`;
    if (delta && logged < 4) { text = `${head} Before we change anything, I need your food logged properly. You logged on ${logged} day${logged === 1 ? '' : 's'} this week. Log every day this week and we'll look again next Monday. Targets stay at ${T.kcal} calories.`; delta = 0; }
    else if (!delta) text = `${head} That's right where we want it, so nothing changes. ${T.kcal} calories, ${T.p}g protein. Same again this week.`;
  }
  if (delta) {
    const floor = Math.max(1500, Math.round(((c.calc && c.calc.res && c.calc.res.bmr) || 0) * 1.1)), kcal = Math.max(floor, T.kcal + delta), dk = kcal - T.kcal;
    if (!dk) { text = `Weekly review: your average this week was ${kg(a1)}, last week ${kg(a0)}. Your calories are already as low as I'll take them on this plan, so they stay at ${T.kcal}. Keep your steps up and stick with it.`; delta = 0; }
    else {
      const carbs = Math.max(50, T.c + Math.round(dk / 4)), nt = { ...T, kcal, c: carbs }; c.targets.site = { ...nt }; c.targets.rest = { ...nt }; apRebuildMeals(c);
      const why = goal === 'cut' ? (dk < 0 ? 'The scale\'s not moving enough' : 'You\'re dropping a bit fast, and I want you holding on to muscle') : goal === 'bulk' ? (dk > 0 ? 'You\'re not gaining yet' : 'You\'re gaining faster than we want') : 'Your weight\'s drifting';
      text = `Weekly review: your average this week was ${kg(a1)}, last week ${kg(a0)}. ${why}, so calories go ${dk < 0 ? 'down' : 'up'} by ${Math.abs(dk)} to ${kcal}. That's all from carbs (now ${carbs}g). Protein stays at ${T.p}g. Your meal plan's been updated to match.`;
      delta = dk;
    }
  }
  A.reviews.push({ date: t, a0: a0 && +a0.toFixed(1), a1: a1 && +a1.toFixed(1), delta, kcal: c.targets.site.kcal });
  S.messages.push({ id: uid(), clientId: c.id, from: 'coach', text, ts: Date.now(), read: false, auto: true });
  return delta;
}

/* ---------- messages: AI reply queue, injuries and serious things to Slater ---------- */
const AP_ESCALATE = [
  ['Injury or pain', /\b(injur\w*|pain\w*|hurt\w*|sore|tweak\w*|pulled|strain\w*|sprain\w*|swollen|swelling|physio\w*|torn|tore|dislocat\w*|numb\w*|tingl\w*)\b/i],
  ['Health check', /\b(doctor|gp|hospital|a&e|chest pain|dizz\w*|faint\w*|blood pressure|heart condition|medication|meds|diabet\w*|asthma)\b/i],
  ['Wellbeing', /\b(suicid\w*|kill myself|self[- ]?harm\w*|end it all|don'?t want to be here|starv\w*|purg\w*|binge\w*|making myself sick)\b/i],
  ['Billing', /\b(refund\w*|cancel\w*|money back|chargeback|complain\w*|unsubscribe|been charged|charged twice)\b/i]
];
const apMins = hm => { const [h, m] = String(hm || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
function apReplyDue(ts) {
  const ai = S.settings.ai, d = new Date(ts), now = d.getHours() * 60 + d.getMinutes(), from = apMins(ai.quietFrom), to = apMins(ai.quietTo);
  const quiet = from <= to ? now >= from && now < to : now >= from || now < to, wait = Math.max(1, Math.min(+ai.maxMin || 10, 60));
  if (!quiet) return ts + (2 + Math.floor(Math.random() * Math.max(1, wait - 2))) * 6e4;
  const nd = new Date(d); nd.setHours(Math.floor(to / 60), to % 60 + 2 + Math.floor(Math.random() * Math.max(1, wait - 2)), 0, 0); if (nd.getTime() <= ts) nd.setDate(nd.getDate() + 1); return nd.getTime();
}
function apOnClientMessage(m) {
  const c = DB.client(m.clientId); if (!c || c.tier !== 'autopilot' || !S.settings.ai) return;
  const hit = AP_ESCALATE.find(([, re]) => re.test(m.text));
  if (hit) {
    m.ai = { status: 'slater', reason: hit[0] };
    S.concerns.push({ id: uid(), clientId: c.id, cat: hit[0], urgency: 'today', text: `Message (Autopilot, no AI reply sent): "${m.text.slice(0, 280)}"`, ts: Date.now(), status: 'open', reply: '', seen: false, auto: true });
    if (hit[0] === 'Wellbeing') S.messages.push({ id: uid(), clientId: c.id, from: 'coach', text: `Thanks for telling me, ${first(c.name)}. This has come straight to me and I'll reply myself as soon as I can. If you're struggling right now, you can call Samaritans free on 116 123, any time, day or night. If you're in danger, call 999.`, ts: Date.now() + 1, read: false, auto: true });
  } else if (S.settings.ai.on) m.ai = { status: 'queued', due: apReplyDue(m.ts) };
}
{ const _msg = FORMS.msg; FORMS.msg = (f, d) => { const n = S.messages.length; _msg(f, d); const m = S.messages[S.messages.length - 1]; if (S.messages.length > n && m.from === 'client') { apOnClientMessage(m); save(); } }; }

/* ---------- the wizard: calculator steps 1–9, then 10–16 here, then the plan ---------- */
{ const _vc = viewCalc5; viewCalc5 = function () {
  if (ses.p.auto && (ses.p.fresh || !MC || !MC.auto)) { mcStart(ses.p.cid); MC.auto = true; delete ses.p.fresh; }
  else if (!ses.p.auto && MC && MC.auto) { mcStart(ses.p.cid); }
  if (!MC || !MC.auto) return _vc();
  const coach = ses.role === 'coach', c = MC.cid ? DB.client(MC.cid) : null;
  if (MC.step <= 9) return _vc().replace('<h1>Tradie Macro Calculator</h1>', '<h1>Build your plan</h1>').replace('Get my results →', 'Next →').replace('9 questions. Your personalised calorie and macro targets — built around your trade, your body, and your goal.', 'Part 1 of 2: your numbers. 16 quick questions in total, then your whole plan is built for you.');
  if (MC.step >= 17) return apDone(c, coach);
  const s = MC.step, st = AP_STEPS[s], D = MC.D, sel = st.multi ? String(D[st.key] || '').split(',').filter(Boolean) : [D[st.key]];
  const dots = `<div class="mcbar" aria-label="Part 2, step ${s - 9} of 7">${Object.entries(AP_LBL).map(([k, l]) => `<div class="mcdot ${+k < s ? 'done' : +k === s ? 'on' : ''}"><b>${k - 9}</b><span>${l}</span></div>`).join('')}</div>`;
  const body = `<div class="mchd"><h2>${esc(st.title)}</h2><p>${esc(st.sub)}</p></div><div class="mcopts ${st.two ? 'two' : ''}">${st.opts.map(([v, l, sub]) => `<button class="mcopt ${sel.includes(v) ? 'sel' : ''}" data-act="${st.multi ? 'apMulti' : 'mcPick'}" data-k="${st.key}" data-v="${v}" aria-pressed="${sel.includes(v)}"><b>${esc(l)}</b><span>${esc(sub)}</span></button>`).join('')}</div>
    ${s === 15 && D.inj === 'yes' ? `<label class="f" style="margin-top:14px">What is it, and what makes it worse?<textarea class="in" data-mc="injText" rows="3" placeholder="e.g. Lower back aches after long days. Squats make it worse.">${esc(D.injText || '')}</textarea></label>` : ''}`;
  return shell('Build your plan', coach ? 'Coach HQ' : 'Tools', `${pageHead(c && coach ? 'For ' + c.name : 'Autopilot · SlaterTrained', 'Build your plan', 'Part 2 of 2: your training, food and health.')}
    ${dots}<section class="card mccard">${body}${MC.err ? `<div class="mcerr">${esc(MC.err)}</div>` : ''}
    <div class="row mcnav"><button class="btn ghost" data-act="mcBack">← Back</button><button class="btn grow" data-act="mcNext">${s === 16 ? 'Build my plan →' : 'Next →'}</button></div></section>`, { back: true, nav: coach ? 'clients' : 'today' });
}; }
{ const _n = ACTS.mcNext; ACTS.mcNext = el => {
  if (!MC || !MC.auto || MC.step < 9) return _n(el);
  if (MC.step === 9) { _n(el); if (MC.step === 10) { MC.err = ''; stay({}); } return; }
  const s = MC.step, st = AP_STEPS[s], D = MC.D;
  if (!D[st.key]) { MC.err = st.multi ? 'Pick at least one to continue.' : 'Pick an option to continue.'; return stay({}); }
  if (s === 15 && D.inj === 'yes' && String(D.injText || '').trim().length < 3) { MC.err = 'Tell us what the injury is so Slater can check your plan.'; return stay({}); }
  MC.err = '';
  if (s === 16) { const c = MC.cid ? DB.client(MC.cid) : me(); if (!c) { MC.err = 'No client to build this for.'; return stay({}); } MC.cid = c.id; apBuild(c, D, MC.res); }
  MC.step = s + 1; stay({}); window.scrollTo(0, 0);
}; }
function apDone(c, coach) {
  const A = c.auto, T = c.targets.site, pr = DB.prog(A.progId), mp = S.mealPlans.find(m => m.id === A.mealPlanId), hb = c.habits.filter(h => h.auto), tk = S.tasks.filter(t => t.auto && t.clientId === c.id);
  const row = (ic, t, s, go, p) => `<button class="li tap" data-go="${go}" ${p ? `data-p="${P(p)}"` : ''} style="width:100%;text-align:left"><span style="color:var(--orange);width:24px;display:flex">${IC[ic]}</span><span class="grow"><b>${t}</b><span class="tiny" style="display:block">${s}</span></span>${IC.fwd}</button>`;
  return shell('Your plan', coach ? 'Coach HQ' : 'Tools', `
    <section class="card hero mcres"><div class="eyebrow">${coach ? esc(first(c.name)) + '\'s plan is ready' : 'Your plan is ready'}</div>
      <div class="row nowrap" style="align-items:baseline;gap:8px"><b class="mccal num">${T.kcal.toLocaleString('en-GB')}</b><span class="sub">kcal / day</span></div>
      <div class="tiles three">${[['Protein', T.p], ['Carbs', T.c], ['Fat', T.f]].map(([l, v]) => `<div class="tile"><span class="big num">${v}</span><span class="lbl">${l} (g)</span></div>`).join('')}</div></section>
    ${A.hold ? `<section class="card stripe"><h3>${A.hold === 'health' ? 'Check with your GP first' : 'Slater\'s checking your training'}</h3><p class="small">${A.hold === 'health' ? 'Because of your health check answer, training stays switched off until you\'ve checked with your GP and Slater turns it on. Food and habits start today.' : 'Because you mentioned an injury, Slater checks your programme before you start. Food and habits start today.'}</p></section>` : ''}
    <section class="card"><div class="list">
      ${coach ? row('train', pr ? esc(pr.name) : 'Programme', pr ? `${pr.days.length} days: ${pr.days.map(d => esc(d.name)).join(', ')}` : '', 'programme', pr && { id: pr.id, _back: 'autopilot' }) : row('train', A.hold ? 'Training (on hold)' : 'Your training', pr ? `${pr.days.length} sessions a week: ${pr.days.map(d => DAYN[d.weekday]).join(', ')}` : '', 'train')}
      ${row('fuel', 'Your meal plan', mp ? `${planDayTot(mp.days.site).kcal} kcal · ${planDayTot(mp.days.site).p}g protein` : '', coach ? 'mealplan' : 'myplan', coach && mp ? { id: mp.id } : null)}
      ${row('tick', `${hb.length} daily habits`, hb.map(h => esc(h.label)).slice(0, 3).join(' · ') + (hb.length > 3 ? '…' : ''), coach ? 'client' : 'today', coach ? { id: c.id } : null)}
      ${row('clip', `${tk.length} things on your to-do list`, tk.slice(0, 2).map(t => esc(t.title)).join(' · '), coach ? 'client' : 'today', coach ? { id: c.id } : null)}
    </div></section>
    <button class="btn block" data-go="${coach ? 'autopilot' : 'today'}">${coach ? 'Back to Autopilot' : 'Go to my Today screen →'}</button>`, { back: true, nav: coach ? 'clients' : 'today' });
}

/* ---------- client: change my meal plan (self-serve, no coach needed) ---------- */
{ const _mp = viewMyPlan; viewMyPlan = function () { const h = _mp(), c = me(), p = c && planOf(c);
  if (!c || c.tier !== 'autopilot' || !c.auto || !p || !p.auto) return h;
  const btn = `<button class="btn ghost" data-act="apFoods">${IC.edit} Change my meal plan</button>`, at = h.indexOf('<button class="btn" data-go="grocery"');
  return at < 0 ? h : h.slice(0, at) + btn + h.slice(at); }; }
SHEETS.apFoods = () => { const c = me(), p = planOf(c), dis = c.auto.dislikes || [];
  const names = [...new Set([...['site', 'rest'].flatMap(k => MEALS.flatMap(m => (p.days[k][m] || []).map(i => i.name))), ...dis])].sort();
  openSheet(`${sheetHead('Your meal plan', 'Change my meal plan')}<form class="stack-sm" data-form="apFoods"><p class="small sub">Untick anything you don't want and we'll rebuild your plan on the same calories and protein. Tick it again to bring it back.</p>
    <div class="row" style="gap:6px">${names.map((n, i) => `<label class="segopt dayopt"><input type="checkbox" name="f${i}" value="${esc(n)}" ${dis.includes(n) ? '' : 'checked'}><span>${esc(n)}</span></label>`).join('')}</div>
    <button class="btn block" type="submit">${IC.bolt} Rebuild my plan</button></form>`); };
ACTS.apFoods = () => SHEETS.apFoods();
FORMS.apFoods = (f) => { const c = me(), p = planOf(c), boxes = [...f.querySelectorAll('input[type=checkbox]')];
  const off = boxes.filter(b => !b.checked).map(b => b.value), on = boxes.filter(b => b.checked).map(b => b.value);
  c.auto.dislikes = [...new Set([...(c.auto.dislikes || []).filter(n => !on.includes(n)), ...off])];
  const mp = apRebuildMeals(c); save(); closeSheet(); stay({});
  const t = planDayTot(mp.days.site); toast(`New plan: ${t.kcal} kcal, ${t.p}g protein`); };

/* ---------- client: Today screen card ---------- */
{ const _vt = VIEWS.client.today; VIEWS.client.today = function () {
  let h = _vt(); const c = me(); if (!c || c.tier !== 'autopilot') return h;
  // Autopilot has no onboarding form, call or coach-read check-in: the wizard and weigh-ins do that job.
  h = h.replace(/<div class="callout"><b>(Fill in your onboarding form|Watch before your onboarding call|Monday check-in due)<\/b>[\s\S]*?<\/div>/g, '');
  const card = !c.auto ? `<section class="card hero stripe"><div class="eyebrow">Start here</div><h2>Build your plan</h2><p class="small">16 quick questions about you, your trade and your kit. Then your training, meal plan, habits and to-do list are all built for you. Takes about 3 minutes.</p><button class="btn block" data-go="calc" data-p="${P({ auto: 1, fresh: 1, _back: 'today' })}">${IC.bolt} Build my plan</button></section>`
    : c.auto.hold ? `<section class="card stripe"><h3>${c.auto.hold === 'health' ? 'Training starts once your GP says yes' : 'Slater\'s checking your training'}</h3><p class="small sub">${c.auto.hold === 'health' ? 'Message Slater when you\'ve checked with your GP. Your food and habits are live now.' : 'He\'s looking at your programme around your injury. Your food and habits are live now.'}</p></section>` : '';
  if (!card) return h; const i = h.indexOf('</section>'); return i < 0 ? card + h : h.slice(0, i + 10) + card + h.slice(i + 10);
}; }

/* ---------- coach: Autopilot screen ---------- */
function viewAutopilot() {
  const ai = S.settings.ai, cl = S.clients.filter(c => c.tier === 'autopilot' && c.status === 'active'), held = cl.filter(c => c.auto && c.auto.hold), todo = cl.filter(c => !c.auto);
  const q = S.messages.filter(m => m.ai && m.ai.status === 'queued' && DB.client(m.clientId)), sl = S.messages.filter(m => m.ai && m.ai.status === 'slater' && !S.messages.some(r => r.clientId === m.clientId && r.from === 'coach' && !r.auto && r.ts > m.ts) && DB.client(m.clientId));
  const t = d => new Date(d).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  const last = c => { const r = c.auto && c.auto.reviews[c.auto.reviews.length - 1]; return r ? `Review ${fmt(r.date)}: ${r.delta ? (r.delta > 0 ? '+' : '') + r.delta + ' kcal' : 'no change'}` : 'First review ' + fmt(addDays((c.auto && c.auto.date) || today(), 7)); };
  return shell('Autopilot', 'Coach HQ', `${pageHead('Low-ticket', 'Autopilot', 'Clients on the self-serve plan. Their plan builds itself, calories get reviewed every week, and messages are answered for you. You only step in for injuries and anything serious.')}
    <div class="tiles">${[['Clients', cl.length], ['Need you', held.length + sl.length], ['AI replies waiting', q.length], ['Not built yet', todo.length]].map(([l, v]) => `<div class="tile"><span class="big num">${v}</span><span class="lbl">${l}</span></div>`).join('')}</div>
    ${held.length || sl.length ? `<section class="card stripe"><h3>Needs you</h3><div class="list">
      ${held.map(c => `<div class="li apli"><span class="grow"><b>${esc(c.name)}</b><span class="tiny" style="display:block">${c.auto.hold === 'health' ? 'Said yes to the health check. Clear them once their GP says yes.' : 'Injury: ' + esc(c.auto.in.injText || '')}</span></span><div class="row" style="gap:6px"><button class="btn ghost sm" data-go="programme" data-p="${P({ id: c.auto.progId, _back: 'autopilot' })}">Programme</button><button class="btn sm pri" data-act="apApprove" data-id="${c.id}">${IC.tick} Start training</button></div></div>`).join('')}
      ${sl.map(m => `<div class="li apli"><span class="grow"><b>${esc(DB.client(m.clientId).name)}</b> <span class="pill">${esc(m.ai.reason)}</span><span class="tiny" style="display:block">“${esc(m.text.slice(0, 140))}”</span></span><button class="btn sm pri" data-go="thread" data-p="${P({ id: m.clientId, _back: 'autopilot' })}">Reply</button></div>`).join('')}</div></section>` : ''}
    <section class="card"><h3>Clients</h3>${cl.length ? `<div class="list">${cl.map(c => `<div class="li apli"><span class="grow"><b>${esc(c.name)}</b><span class="tiny" style="display:block">${c.auto ? `${c.targets.site.kcal} kcal · ${c.targets.site.p}g protein · ${esc(last(c))}` : 'Hasn\'t built their plan yet'}</span></span><div class="row" style="gap:6px">${c.auto && !c.auto.hold ? `<button class="btn ghost sm" data-act="apReviewNow" data-id="${c.id}">Review now</button>` : ''}<button class="btn ghost sm" data-go="calc" data-p="${P({ cid: c.id, auto: 1, fresh: 1, _back: 'autopilot' })}">${c.auto ? 'Rebuild' : 'Build'}</button><button class="btn ghost sm" data-go="client" data-p="${P({ id: c.id, _back: 'autopilot' })}">Open</button></div></div>`).join('')}</div>`
      : `<p class="small sub">No Autopilot clients yet. Add a client and pick <b>Autopilot (low-ticket)</b> under Coaching.</p><button class="btn ghost" data-go="invite">${IC.plus} Add a client</button>`}</section>
    ${q.length ? `<section class="card"><h3>AI replies waiting</h3><div class="list">${q.map(m => `<div class="li apli"><span class="grow"><b>${esc(DB.client(m.clientId).name)}</b><span class="tiny" style="display:block">“${esc(m.text.slice(0, 120))}” · due ${t(m.ai.due)}</span></span><button class="btn ghost sm" data-go="thread" data-p="${P({ id: m.clientId, _back: 'autopilot' })}">Reply yourself</button></div>`).join('')}</div><p class="tiny">These send on their own once the server's switched on. Until then, reply yourself.</p></section>` : ''}
    <section class="card"><h3>AI replies</h3><p class="small sub">Replies in your voice to Autopilot clients, within ${+ai.maxMin || 10} minutes, except between ${esc(ai.quietFrom)} and ${esc(ai.quietTo)}. Injuries, health, wellbeing and billing always come to you instead.</p>
      <div class="stack-sm"><label class="check ${ai.on ? 'on' : ''}"><input type="checkbox" ${bind('settings', '', 'ai.on')} data-r ${ai.on ? 'checked' : ''} hidden><span class="box">${ai.on ? IC.tick : ''}</span><span class="grow"><b>AI replies on</b></span></label>
      <label class="check ${ai.disclose ? 'on' : ''}"><input type="checkbox" ${bind('settings', '', 'ai.disclose')} data-r ${ai.disclose ? 'checked' : ''} hidden><span class="box">${ai.disclose ? IC.tick : ''}</span><span class="grow"><b>Tell new clients replies can be AI-assisted</b><span class="tiny" style="display:block">One line in their welcome message. UK consumer guidance (CMA, March 2026) says to be upfront when customers might think they're talking to a person.</span></span></label></div>
      <div class="fields"><label class="f">Reply within (minutes)<input class="in num" type="number" min="1" max="60" ${bind('settings', '', 'ai.maxMin')} data-t="num" value="${+ai.maxMin || 10}"></label><label class="f">Quiet from<input class="in" type="time" ${bind('settings', '', 'ai.quietFrom')} value="${esc(ai.quietFrom)}"></label><label class="f">Quiet until<input class="in" type="time" ${bind('settings', '', 'ai.quietTo')} value="${esc(ai.quietTo)}"></label></div>
      <label class="f">How you talk (voice profile)<textarea class="in" rows="6" ${bind('settings', '', 'ai.voice')} placeholder="Built from your WhatsApp chats. Short, direct, British. Calls clients mate or by name…">${esc(ai.voice || '')}</textarea></label>
      <p class="tiny">Built from 18 of your WhatsApp chats. Change anything that doesn't sound like you. The replying itself runs on the server (Supabase and the Anthropic API), which gets switched on before launch.</p></section>`, { nav: 'autopilot' });
}
Object.assign(ACTS, {
  apMulti: el => { const k = el.dataset.k, v = el.dataset.v; let s = String(MC.D[k] || '').split(',').filter(Boolean);
    s = v === 'none' ? ['none'] : s.includes(v) ? s.filter(x => x !== v) : s.filter(x => x !== 'none').concat(v); MC.D[k] = s.join(','); MC.err = ''; const y = window.scrollY; stay({}); window.scrollTo(0, y); },
  apApprove: el => { const c = DB.client(el.dataset.id); if (!c || !c.auto) return; c.programmeId = c.auto.progId; const was = c.auto.hold; c.auto.hold = ''; c.auto.lastReview = today();
    S.concerns.filter(x => x.clientId === c.id && x.auto && x.status === 'open' && /Autopilot sign-up/.test(x.text)).forEach(x => x.status = 'resolved');
    S.tasks.push({ id: uid(), clientId: c.id, title: 'Do your first session. Watch the demos first', note: '', link: 'train', repeat: 'once', days: [], due: addDays(today(), 1), done: {}, start: today(), ts: Date.now(), auto: true });
    S.messages.push({ id: uid(), clientId: c.id, from: 'coach', text: `${was === 'health' ? 'Thanks for checking with your GP' : 'I\'ve been through your programme'}, ${first(c.name)}. Training's switched on, it's on your Train screen now. Start steady, watch the demos, and if anything hurts, stop and message me.`, ts: Date.now(), read: false, auto: true });
    save(); toast(`${first(c.name)}'s training is on`); stay({}); },
  apReviewNow: el => { const c = DB.client(el.dataset.id); if (!c) return; const d = apReview(c, true); save(); toast(d == null ? 'Nothing to review' : d ? `Calories ${d > 0 ? 'up' : 'down'} ${Math.abs(d)}` : 'Reviewed: no change'); stay({}); }
});

/* ---------- coach: add-client form and client overview ---------- */
{ const _vi = viewInvite; viewInvite = function () { const h = _vi(); return h.replace('<label class="f">Length<select', '<label class="f">Coaching<select class="in" name="tier"><option value="full">Full coaching</option><option value="autopilot">Autopilot (low-ticket)</option></select></label><label class="f">Length<select'); }; VIEWS.coach.invite = viewInvite; }
{ const _inv = FORMS.invite; FORMS.invite = (f, d) => { const auto = d.tier === 'autopilot', packs = S.packs; if (auto) S.packs = []; try { _inv(f, d); } finally { S.packs = packs; }
  const c = S.clients[S.clients.length - 1]; if (c) { c.tier = auto ? 'autopilot' : 'full'; if (auto) { S.messages = S.messages.filter(m => !(m.clientId === c.id && m.from === 'coach')); S.messages.push({ id: uid(), clientId: c.id, from: 'coach', text: `Welcome in, ${first(c.name)}. First job: tap Build my plan on your Today screen. 16 quick questions and your whole plan is built for you.`, ts: Date.now(), read: false, auto: true }); } save(); } }; }
{ const _co = clientOverview; clientOverview = function (c, ...a) { const h = _co(c, ...a); if (c.tier !== 'autopilot') return h;
  const A = c.auto, card = `<section class="card stripe"><div class="row between"><h3>Autopilot</h3><button class="btn ghost sm" data-go="autopilot">${IC.auto} Autopilot</button></div><p class="small sub">${!A ? 'Hasn\'t built their plan yet.' : A.hold ? `Training on hold (${A.hold === 'health' ? 'health check' : 'injury: ' + esc(A.in.injText || '')}).` : `Built ${fmt(A.date)}. ${A.reviews.length} weekly review${A.reviews.length === 1 ? '' : 's'} so far.`}</p>
    <div class="row" style="gap:6px">${A && A.hold ? `<button class="btn sm pri" data-act="apApprove" data-id="${c.id}">${IC.tick} Start training</button>` : ''}<button class="btn ghost sm" data-go="calc" data-p="${P({ cid: c.id, auto: 1, fresh: 1, _back: 'client', _backP: { id: c.id } })}">${A ? 'Rebuild plan' : 'Build plan'}</button></div></section>`;
  return card + h; }; }

function migrate5i() {
  S.settings.ai = Object.assign({ on: true, maxMin: 10, quietFrom: '00:00', quietTo: '07:00', disclose: true, voice: '' }, S.settings.ai || {});
  if (!S.settings.ai.voice) S.settings.ai.voice = AP_VOICE;
  S.clients.forEach(c => { if (!c.tier) c.tier = 'full'; });
  S.clients.forEach(c => { try { apReview(c); } catch (e) { console.error('review', e); } });
}
