"""Autopilot (low-ticket) end to end: sign-up, the 16-question wizard, the plan it builds,
weekly calorie reviews, and the message rules (injuries to Slater, the rest queued for AI).
Run after building: python3 src/tests/autopilot.py"""
import os, sys, asyncio, json
sys.path.insert(0, os.path.dirname(__file__))
from realfonts import use_real_fonts
from playwright.async_api import async_playwright
APP = 'file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '../../dist/index.html'))
FAILS = []
def check(ok, msg):
    print(('PASS ' if ok else 'FAIL ') + msg)
    if not ok: FAILS.append(msg)

INVITE = "FORMS.invite(document.createElement('form'),{name:'%s',email:'a@b.com',phone:'',trade:TRADES[0].name,plan:S.settings.plans[0].id,billing:'Monthly',goal:'cut',units:'kg',start:today(),tags:'',goalWeight:'',sex:'m',age:'',height:'',weight:'',tpl:'',tier:'autopilot'})"

async def wizard(pg, answers, inj_text=''):
    """Click through all 16 steps like a client would."""
    await pg.click('button[data-go=calc]:has-text("Build my plan")'); await pg.wait_for_timeout(150)
    await pg.fill('input[data-mc=name]', 'Rob'); await pg.fill('input[data-mc=age]', str(answers['age']))
    await pg.fill('input[data-mc=weightRaw]', str(answers['kg']))
    await pg.click('button[data-act=mcUnit][data-v=cm]'); await pg.fill('input[data-mc=cm]', '180')
    await pg.click('button[data-act=mcNext]'); await pg.wait_for_timeout(80)
    for key in ['job', 'activity', 'training', 'steps', 'goal', 'diet', 'sleep', 'struggle', 'kit', 'len', 'exp', 'shift']:
        await pg.click(f'button[data-k={key}][data-v="{answers[key]}"]'); await pg.click('button[data-act=mcNext]'); await pg.wait_for_timeout(60)
    for v in answers['avoid']:
        await pg.click(f'button[data-act=apMulti][data-v={v}]')
    await pg.click('button[data-act=mcNext]'); await pg.wait_for_timeout(60)
    await pg.click(f'button[data-k=inj][data-v={answers["inj"]}]')
    if answers['inj'] == 'yes':
        await pg.click('button[data-act=mcNext]'); await pg.wait_for_timeout(60)
        check(await pg.locator('.mcerr').count() == 1, 'injury text is required')
        await pg.fill('textarea[data-mc=injText]', inj_text)
    await pg.click('button[data-act=mcNext]'); await pg.wait_for_timeout(60)
    await pg.click(f'button[data-k=parq][data-v={answers["parq"]}]')
    await pg.click('button[data-act=mcNext]'); await pg.wait_for_timeout(200)

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        await use_real_fonts(pg)
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.wait_for_timeout(800)
        E = lambda js: pg.evaluate("()=>{" + js + "}")

        # 1. Coach adds an Autopilot client
        await E("ses.role='coach';go('invite')")
        check(await pg.locator('select[name=tier] option[value=autopilot]').count() == 1, 'add-client form has the Autopilot option')
        await E(INVITE % 'Rob Builder')
        c = json.loads(await E("const c=S.clients[S.clients.length-1];return JSON.stringify({tier:c.tier,msgs:S.messages.filter(m=>m.clientId===c.id).map(m=>m.text),sheet:!!document.querySelector('[data-act=packApply]')})"))
        check(c['tier'] == 'autopilot', 'client saved as Autopilot')
        check(len(c['msgs']) == 1 and 'Build my plan' in c['msgs'][0], 'one welcome message pointing at Build my plan')
        await pg.wait_for_timeout(200)
        check(await pg.locator('[data-act=packApply]').count() == 0, 'no starter-pack pop-up for Autopilot clients')

        # 2. Client builds the plan: full gym, 4 days, cut
        await E("ses.role='client';ses.clientId=S.clients[S.clients.length-1].id;go('today')"); await pg.wait_for_timeout(150)
        check(await pg.locator('button:has-text("Build my plan")').count() == 1, 'Today shows the Build my plan card')
        A = dict(age=27, kg=92, job='sparky', activity='1.5', training='4', steps='1.1', goal='cut', diet='average', sleep='average', struggle='time', kit='gym', len='45', exp='some', shift='early', avoid=['none'], inj='no', parq='no')
        await wizard(pg, A)
        check(await pg.locator('h1:has-text("Your plan")').count() + await pg.locator('.eyebrow:has-text("Your plan is ready")').count() >= 1, 'done screen shows')
        r = json.loads(await E("""const c=me(),pr=DB.prog(c.programmeId),mp=S.mealPlans.find(m=>m.id===c.mealPlanId),st=planDayTot(mp.days.site),rs=planDayTot(mp.days.rest),calc=tradieCalc({sex:'m',age:27,weight:92,height:180,job:'sparky',activity:'1.5',steps:'1.1',goal:'cut'});
          return JSON.stringify({t:c.targets,calc:{k:calc.kcal,p:calc.p},days:pr.days.map(d=>[d.name,d.weekday,d.exercises.length,d.exercises.map(e=>DB.ex?DB.ex(e.exId)?.name:e.exId).join('/')]),st,rs,habits:c.habits.filter(h=>h.auto).map(h=>h.label),tasks:S.tasks.filter(t=>t.clientId===c.id&&t.auto).map(t=>t.title),msgs:S.messages.filter(m=>m.clientId===c.id).length,hold:c.auto.hold,
          names:pr.days.flatMap(d=>d.exercises).every(e=>S.exercises.some(x=>x.id===e.exId)),plan:mp.days.site})"""))
        check(r['t']['site']['kcal'] == r['calc']['k'] and r['t']['rest']['kcal'] == r['calc']['k'], f"targets match the website calculator, same every day ({r['t']['site']['kcal']} kcal)")
        check([d[0] for d in r['days']] == ['Upper A', 'Lower A', 'Upper B', 'Lower B'] and [d[1] for d in r['days']] == [1, 2, 4, 5], '4-day upper/lower on Mon, Tue, Thu, Fri')
        check(all(d[2] == 5 for d in r['days']), '45 minutes = 5 exercises per session')
        check(r['names'], 'every exercise exists in the library')
        check(abs(r['st']['kcal'] - r['t']['site']['kcal']) <= 60 and abs(r['rs']['kcal'] - r['t']['site']['kcal']) <= 60, f"meal plan within 60 kcal (menus {r['st']['kcal']} / {r['rs']['kcal']})")
        check(r['st']['p'] >= r['t']['site']['p'] - 15, f"meal plan protein close to target ({r['st']['p']}g vs {r['t']['site']['p']}g)")
        check(len(r['habits']) >= 3 and any('protein' in h for h in r['habits']), 'habits set: ' + ', '.join(r['habits']))
        check(any('first session' in t for t in r['tasks']) and any('Weigh in' in t for t in r['tasks']), 'to-dos set: ' + ' | '.join(r['tasks']))
        check(r['hold'] == '', 'no hold')
        print('   days:', r['days'])
        # Change my meal plan: drop potatoes and peanut butter, same numbers
        await E("go('myplan')"); await pg.wait_for_timeout(120)
        await pg.click('button[data-act=apFoods]'); await pg.wait_for_timeout(120)
        for food in ['Potatoes', 'Peanut butter']:
            if await pg.locator(f'form[data-form=apFoods] input[value="{food}"]').count():
                await pg.click(f'form[data-form=apFoods] label:has(input[value="{food}"])')
        await pg.screenshot(path='/tmp/ap_foods.png')
        await pg.click('form[data-form=apFoods] button[type=submit]'); await pg.wait_for_timeout(150)
        r2 = json.loads(await E("const c=me(),mp=planOf(c);return JSON.stringify({dis:c.auto.dislikes,foods:['site','rest'].flatMap(k=>MEALS.flatMap(m=>mp.days[k][m].map(i=>i.name))),st:planDayTot(mp.days.site),rs:planDayTot(mp.days.rest),t:c.targets.site})"))
        check('Potatoes' in r2['dis'] and 'Potatoes' not in r2['foods'] and 'Peanut butter' not in r2['foods'], 'meal plan rebuilt without potatoes or peanut butter')
        check(abs(r2['st']['kcal'] - r2['t']['kcal']) <= 60 and abs(r2['rs']['kcal'] - r2['t']['kcal']) <= 60 and r2['st']['p'] >= r2['t']['p'] - 15, f"rebuilt plan still on target ({r2['st']['kcal']}/{r2['rs']['kcal']} kcal, {r2['st']['p']}g)")
        await E("go('done')") if False else None
        await E("ses.p={};go('today')"); await pg.wait_for_timeout(100)
        check(await pg.locator('button:has-text("Build my plan")').count() == 0, 'Build card gone once built')

        # 3. Messages: injury goes to Slater, normal question is queued for AI
        n0 = await E("return S.concerns.length")
        await E("go('messages')"); await pg.wait_for_timeout(100)
        for txt in ['My lower back is sore after deadlifts, should I skip them?', 'What can I grab at a petrol station for lunch?']:
            await pg.fill('#msgtext', txt); await pg.press('#msgtext', 'Enter') if False else None
            await pg.click('form[data-form=msg] button[type=submit]'); await pg.wait_for_timeout(100)
        m = json.loads(await E("const c=me();return JSON.stringify(S.messages.filter(m=>m.clientId===c.id&&m.from==='client').map(m=>m.ai))"))
        check(m[0]['status'] == 'slater' and m[0]['reason'] == 'Injury or pain', 'injury message goes to Slater, no AI reply')
        check(m[1]['status'] == 'queued', 'normal question queued for an AI reply')
        check(await E("return S.concerns.length") == n0 + 1, 'injury shows in Needs your attention')
        due = await E("""const t=new Date();t.setHours(2,30,0,0);const d=new Date(apReplyDue(t.getTime()));const u=new Date();u.setHours(14,0,0,0);const m=(apReplyDue(u.getTime())-u.getTime())/6e4;return [d.getHours(),d.getMinutes(),m]""")
        check(due[0] == 7 and due[1] <= 10 and 1 <= due[2] <= 10, f'quiet hours: 2:30am message due {due[0]}:{due[1]:02d}; 2pm message due in {due[2]:.0f} min')

        # 4. Weekly review: scale not moving on a cut, food logged -> calories down 150
        k0 = await E("return me().targets.site.kcal")
        await E("""const c=me();c.auto.lastReview=addDays(today(),-7);S.daily=S.daily.filter(x=>x.clientId!==c.id);
          for(let i=0;i<14;i++){S.daily.push({clientId:c.id,date:addDays(today(),-i),weight:92-(i>=7?0.05:0),steps:null,water:0,sleep:null,habits:[],siteDay:true});}
          for(let i=0;i<6;i++)S.food.push({id:uid(),clientId:c.id,date:addDays(today(),-i),meal:'Lunch',name:'Oats',serving:'60g',qty:1,kcal:225,p:7,c:36,f:4});
          apReview(c);""")
        k1 = await E("return me().targets.site.kcal")
        check(k1 == k0 - 150, f'stalled cut: calories {k0} -> {k1}')
        await E("apReview(me())")
        check(await E("return me().targets.site.kcal") == k1, 'review only runs once a week')
        last = await E("const c=me();return S.messages.filter(m=>m.clientId===c.id).pop().text")
        check('Weekly review' in last and 'down by 150' in last, 'review message: ' + last[:90] + '...')
        r3 = json.loads(await E("const c=me(),mp=planOf(c);return JSON.stringify({k:planDayTot(mp.days.site).kcal,t:c.targets.site.kcal,dis:['site','rest'].flatMap(k=>MEALS.flatMap(m=>mp.days[k][m].map(i=>i.name))).includes('Potatoes')})"))
        check(abs(r3['k'] - r3['t']) <= 60 and not r3['dis'], f"meal plan follows the new calories and keeps the dislikes ({r3['k']} vs {r3['t']})")

        # 4b. Smarter review: 14 days of full food logs at 2,400 kcal and a flat weight = real burn ~2,400.
        #     On a cut the aim is burn - 400 = ~2,000, so calories step down by the 200 cap.
        r4 = json.loads(await E("""const c=me();c.auto.lastReview=addDays(today(),-7);S.daily=S.daily.filter(x=>x.clientId!==c.id);S.food=S.food.filter(f=>f.clientId!==c.id);
          for(let i=0;i<14;i++){S.daily.push({clientId:c.id,date:addDays(today(),-i),weight:90+(i%2?0.2:-0.2),steps:null,water:0,sleep:null,habits:[],siteDay:true});S.food.push({id:uid(),clientId:c.id,date:addDays(today(),-i),meal:'Lunch',name:'Day',serving:'',qty:1,kcal:2400,p:180,c:250,f:70});}
          const k0=c.targets.site.kcal,d=apReview(c);const m=S.messages.filter(x=>x.clientId===c.id).pop().text;return JSON.stringify({k0,k1:c.targets.site.kcal,d,burn:c.auto.burn,m,method:c.auto.reviews.at(-1).method})"""))
        check(r4['method'] == 'burn' and 2350 <= r4['burn'] <= 2450, f"smarter review works out real burn ({r4['burn']} kcal)")
        check(abs(r4['k1'] - (r4['k0'] - 200)) <= 5, f"calories move toward burn - 400, capped at 200 a week ({r4['k0']} -> {r4['k1']})")
        check('real burn' in r4['m'], 'review message: ' + r4['m'][:110] + '...')
        # 4c. Suggested weight: last time hit the top of the range on every set -> go up
        sg = json.loads(await E("""const e={exId:S.exercises.find(x=>x.name==='Barbell Bench Press').id,sets:3,reps:'6-8'};return JSON.stringify([suggestFor(e,[{kg:70,reps:8},{kg:70,reps:8},{kg:70,reps:8}]),suggestFor(e,[{kg:70,reps:8},{kg:70,reps:7},{kg:70,reps:6}]),suggestFor({...e,exId:S.exercises.find(x=>x.name==='Dumbbell Curl').id,reps:'10-12'},[{kg:12,reps:12},{kg:12,reps:12},{kg:12,reps:12}])])"""))
        check(sg[0]['kind'] == 'up' and sg[0]['kg'] == 72.5, 'bench: hit 8,8,8 on 6-8 -> go up to 72.5kg')
        check(sg[1]['kind'] == 'same' and sg[1]['kg'] == 70, 'bench: 8,7,6 -> same weight, beat the reps')
        check(sg[2]['kind'] == 'up' and sg[2]['kg'] == 14, 'dumbbells go up 2kg (12 -> 14)')

        # 5. Second client: no kit, vegetarian and no dairy, 2 days, injury -> training on hold
        await E("ses.role='coach'"); await E(INVITE % 'Sam Veg')
        await E("ses.role='client';ses.clientId=S.clients[S.clients.length-1].id;go('today')"); await pg.wait_for_timeout(150)
        B = dict(age=34, kg=78, job='plumber', activity='1.4', training='2', steps='1.05', goal='bulk', diet='poor', sleep='poor', struggle='weekends', kit='bw', len='30', exp='new', shift='nights', avoid=['veg', 'dairy'], inj='yes', parq='no')
        await wizard(pg, B, 'Left knee clicks and aches on stairs')
        r = json.loads(await E("""const c=me(),pr=DB.prog(c.auto.progId),mp=S.mealPlans.find(m=>m.id===c.mealPlanId),bad=[...AP_AVOID.veg,...AP_AVOID.dairy];
          return JSON.stringify({prog:c.programmeId,days:pr.days.map(d=>[d.name,d.exercises.length,d.exercises.map(e=>S.exercises.find(x=>x.id===e.exId).equip)]),foods:['site','rest'].flatMap(k=>MEALS.flatMap(m=>mp.days[k][m].map(i=>i.name))),bad,st:planDayTot(mp.days.site),t:c.targets.site,hold:c.auto.hold,concern:S.concerns.some(x=>x.clientId===c.id&&/knee/.test(x.text))})"""))
        check(r['prog'] is None and r['hold'] == 'injury', 'injury: training on hold, no programme active yet')
        check(r['concern'], 'injury sign-up flagged to Slater')
        check([d[0] for d in r['days']] == ['Full Body A', 'Full Body B'] and all(d[1] == 4 for d in r['days']), '2 days full body, 30 min = 4 exercises')
        check(all(eq in ('Bodyweight',) for d in r['days'] for eq in d[2]), 'no-kit plan is all bodyweight: ' + str(set(eq for d in r['days'] for eq in d[2])))
        check(not (set(r['foods']) & set(r['bad'])), 'no meat, fish or dairy in the meal plan')
        check(abs(r['st']['kcal'] - r['t']['kcal']) <= 60, f"veg plan within 60 kcal ({r['st']['kcal']} vs {r['t']['kcal']})")
        check(await pg.locator('h3:has-text("checking your training")').count() == 1, 'done screen says Slater is checking')
        # coach approves
        await E("ses.role='coach';go('autopilot')"); await pg.wait_for_timeout(150)
        await pg.screenshot(path='/tmp/ap_coach.png', full_page=True)
        await pg.click('button[data-act=apApprove] >> nth=0'); await pg.wait_for_timeout(100)
        check(await E("const c=S.clients.find(x=>x.name==='Sam Veg');return c.programmeId===c.auto.progId&&!c.auto.hold"), 'coach approves: training switched on')

        # 6. Health check yes -> hold 'health'
        await E(INVITE % 'Dan Check'); await E("ses.role='client';ses.clientId=S.clients[S.clients.length-1].id;go('today')"); await pg.wait_for_timeout(150)
        C = dict(A); C['parq'] = 'yes'; C['training'] = '6'; C['kit'] = 'db'; C['len'] = '60'; C['exp'] = 'exp'
        await wizard(pg, C)
        r = json.loads(await E("const c=me(),pr=DB.prog(c.auto.progId);return JSON.stringify({hold:c.auto.hold,prog:c.programmeId,days:pr.days.map(d=>[d.name,d.exercises.length]),msg:S.messages.filter(m=>m.clientId===c.id).pop().text})"))
        check(r['hold'] == 'health' and r['prog'] is None and 'GP' in r['msg'], 'health check yes: training waits for GP, message says so')
        check([d[0] for d in r['days']] == ['Push', 'Pull', 'Legs', 'Upper', 'Lower'] and all(d[1] == 6 for d in r['days']), '6 days asked = 5-day split, 60 min = 6 exercises')
        await E("go('today')"); await pg.wait_for_timeout(100)
        await pg.screenshot(path='/tmp/ap_today_hold.png')
        check(await pg.locator('.callout:has-text("onboarding form")').count() == 0 and await pg.locator('.callout:has-text("check-in due")').count() == 0, 'Autopilot Today has no onboarding-form or check-in cards')
        await b.close()
    check(not errs, 'no page errors ' + ('' if not errs else str(errs[:3])))
    print('\n%d failed' % len(FAILS)); sys.exit(1 if FAILS else 0)
asyncio.run(main())
