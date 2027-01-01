"""Plays the whole tutorial knowing nothing: it only copies what the hand shows, and presses the buttons of the coach.

Also: doing something else gets a word of advice, a lesson never gets stuck, and nobody is offered it twice."""
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']; OUT=os.environ.get('SHOTS'); bad=0
def check(n,c,x=''):
    global bad; print(('ok   ' if c else 'FAIL ')+n,x,flush=True); bad+=0 if c else 1
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
        for w,h,sel in ((915,412,'box'),(412,860,'circle')):
            print(f'-- {w} x {h}, {sel}'); g=await b.new_page(viewport={'width':w,'height':h}); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); m=g.mouse; ev=g.evaluate
            await g.add_init_script("if(!localStorage.helion)localStorage.helion=JSON.stringify({quality:'.6',name:'T',color:1,select:'%s'})"%sel); await g.goto('file://'+ROOT+'/dist/index.html'); await asyncio.sleep(1.5)
            check('a new player sees it first',await ev("document.querySelector('.home .menu button').dataset.do")=='teach'); await g.click('.home [data-do=teach]'); await asyncio.sleep(.5)
            st=lambda: ev("()=>{const T=HELION.Tutorial;return T.on?[T.lesson,T.step]:null}"); seen=[]; stuck=None; t0=asyncio.get_event_loop().time(); shot=set(); hands=0; off=[]
            # first a tap where a drag is wanted: it has to say something
            s0=await ev("()=>HELION.Tutorial.gesture().P[0]"); await m.click(s0['x'],s0['y']); await asyncio.sleep(1.1); check('a wrong move gets advice','keep your finger down' in await g.inner_text('#coach') and await g.locator('#coach.no').count()==1); check('upgrades stay away for now',await g.locator('#ring button').count()==0)
            await asyncio.sleep(1.4); check('the hand comes back to show it',await g.is_visible('#hand'))
            last=None; lastT=t0
            while True:
                now=asyncio.get_event_loop().time(); s=await st()
                if s is None: break
                if s!=last:
                    last=s; lastT=now; seen.append(tuple(s))
                    o=await ev("()=>{const r=document.querySelector('#coach').getBoundingClientRect(),G=HELION.Gfx;return HELION.match.sim.suns.filter(q=>{const p=G.toScreen(q.x,q.y),d=q.r*G.cam.s;return p.y-d<r.bottom&&p.x+d>r.left&&p.x-d<r.right||p.x-d<0||p.x+d>innerWidth||p.y+d>innerHeight}).length+(r.left<0||r.right>innerWidth?10:0)}")
                    if o: off.append((s,o))
                    if OUT: await m.move(5,h-5); await asyncio.sleep(1.45); await g.screenshot(path=f'{OUT}/tut_{w}_{s[0]}{s[1]}.png'); lastT=asyncio.get_event_loop().time()
                if now-lastT>75: stuck=(s,await g.inner_text('#coach')); break
                if await g.locator('#coach [data-coach=next]').count(): await asyncio.sleep(.2); await g.click('#coach [data-coach=next]'); await asyncio.sleep(.5); continue
                if s==[2,2] and await g.locator('#ring [data-a=up1]').count(): k=2 if w>h else 3; await g.click(f'#ring [data-a=up{k}]'); await asyncio.sleep(.5); continue
                a=await ev("()=>HELION.Tutorial.gesture()")
                if s==[4,2] and a is None: await asyncio.sleep(.5); continue
                if a is None: await asyncio.sleep(.2); continue
                hands+=1; P=[(q['x'],q['y']) for q in a['P']]; await m.move(*P[0])
                if a['k'] in ('tap','twice'):
                    await m.down(); await m.up()
                    if a['k']=='twice': await asyncio.sleep(.09); await m.down(); await m.up()
                else:
                    await m.down()
                    for c,d in zip(P,P[1:]):
                        for k in range(1,11): await m.move(c[0]+(d[0]-c[0])*k/10,c[1]+(d[1]-c[1])*k/10); await asyncio.sleep(.012)
                    if a.get('hold'): await asyncio.sleep(.8)
                    await m.up()
                await asyncio.sleep(.35)
            secs=round(asyncio.get_event_loop().time()-t0); n=await ev("HELION.Tutorial.LESSONS.map(l=>l.steps.length)"); want=[(i,j) for i,k in enumerate(n) for j in range(k)]
            check('copying the hand gets through all of it',stuck is None and all(x in seen for x in want),(f'{len(set(seen))} of {len(want)} steps, {hands} gestures, {secs} s',stuck)); check('nothing sits under the coach or off the screen',not off,off[:5])
            check('it ends with a way on',await ev("HELION.screen")=='taught'); check('every lesson is ticked off',await ev("HELION.Save.d.taught")==31); 
            if OUT: await g.screenshot(path=f'{OUT}/tut_{w}_end.png')
            await g.click('[data-do=home]'); await asyncio.sleep(.3); check('home no longer starts with it',await ev("document.querySelector('.home .menu button').dataset.do")=='campaign'); await g.click('.home [data-do=lessons]'); await asyncio.sleep(.4); check('every lesson can be played again',await g.locator('.lessons [data-do=teach]').count()==5 and await g.locator('.lessons .done').count()==5)
            if OUT: await g.screenshot(path=f'{OUT}/tut_{w}_list.png')
            await g.click('.lessons [data-v="2"]'); await asyncio.sleep(.6); await g.click('#pause'); await asyncio.sleep(.3); check('pausing offers what fits',await g.locator('[data-do=skiplesson]').count()==1 and await g.is_hidden('#hand')); await g.click('[data-do=resume]'); await asyncio.sleep(.3); await g.click('#coach [data-coach=skip]'); await asyncio.sleep(.5); check('a lesson can be skipped',await st()==[3,0])
            await g.click('#pause'); await asyncio.sleep(.2); await g.click('.panel [data-do=lessons]'); await asyncio.sleep(.4); await g.click('.back'); await asyncio.sleep(.2); await g.click('[data-do=campaign]'); await g.click('[data-k="first-light"]'); await g.click('[data-do=level]'); await asyncio.sleep(.8); check('nothing of it is left in a real match',await g.is_hidden('#coach') and await g.is_hidden('#hand') and await g.is_visible('#score') and await ev("!HELION.Tutorial.on"))
            check('no errors',not errs,errs[:2]); await g.close()
        g=await b.new_page(viewport={'width':915,'height':412}); await g.goto('file://'+ROOT+'/dist/index.html'); await asyncio.sleep(1.2); await g.click('[data-do=teach]'); await asyncio.sleep(.4)
        for _ in range(5): await g.click('#coach [data-coach=skip]'); await asyncio.sleep(.35)
        check('skipping everything leads to the list, and is remembered',await g.evaluate("HELION.screen")=='lessons' and await g.evaluate("!HELION.Save.d.taught&&HELION.Save.d.untaught===true")); await b.close(); sys.exit(1 if bad else 0)
asyncio.run(main())
