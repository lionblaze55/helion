"""Plays with a real pointer: drag, multi-drag, loop, stream, ring menu, powers, pause, and the first campaign level."""
import asyncio, os, pathlib, sys, tempfile
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
bad=0
def check(n,c):
    global bad; print(('ok   ' if c else 'FAIL ')+n,flush=True); bad+=0 if c else 1
async def main():
    async with async_playwright() as p:
        for (w,h) in ((800,360),(390,844)):
            b=await p.chromium.launch_persistent_context(tempfile.mkdtemp(),executable_path='/usr/bin/google-chrome',args=ARGS,viewport={'width':w,'height':h})   # a normal profile: private windows drop saved data of local files
            print(f'  {w}x{h}'); g=b.pages[0]; g.on('pageerror',lambda e:check('script error: '+str(e),False)); m=g.mouse
            await g.add_init_script("if(!localStorage.helion)localStorage.helion=JSON.stringify({quality:'.6',name:'T'})"); await g.goto('file://'+ROOT+'/dist/index.html')
            ev=g.evaluate; at=lambda i: ev("i=>{const s=HELION.match.sim.suns[i],p=HELION.Gfx.toScreen(s.x,s.y);return [p.x,p.y]}",i)
            async def drag(path,hold=0):
                await m.move(*path[0]); await m.down()
                for a,b2 in zip(path,path[1:]):
                    for k in range(1,9): await m.move(a[0]+(b2[0]-a[0])*k/8,a[1]+(b2[1]-a[1])*k/8)
                if hold: await asyncio.sleep(hold)
                await m.up(); await asyncio.sleep(.35)
            await g.click('[data-do=campaign]'); check('locked levels are disabled',await g.is_disabled('[data-k="join-dots"]')); await g.click('[data-k="first-light"]'); await g.click('[data-do=level]'); await asyncio.sleep(1)
            check('hint shows',"drag" in (await g.inner_text('#hint')).lower()); on=await ev("()=>HELION.match.sim.suns.every(s=>{const p=HELION.Gfx.toScreen(s.x,s.y);return p.x>s.r*HELION.Gfx.cam.s&&p.x<innerWidth-s.r*HELION.Gfx.cam.s&&p.y>40&&p.y<innerHeight-10})"); check('every sun is on screen',on)
            await drag([await at(0),await at(1)]); check('drag sends the flock',await ev("()=>{const s=HELION.match.sim;let n=0;for(let i=0;i<s.n;i++)if(s.tgt[i]===1&&s.own[i]===0)n++;return n}")>15)
            await ev("()=>{for(let i=0;i<500;i++)HELION.match._hostTick()}"); check('the sun is captured',await ev("HELION.match.sim.suns[1].owner")==0)
            await drag([await at(0),await at(1),await at(3)]); check('drag through two suns sends from both',await ev("()=>{const s=HELION.match.sim,h=new Set();for(let i=0;i<s.n;i++)if(s.tgt[i]===3&&s.own[i]===0)h.add(s.home[i]);return h.size}")==2)
            await drag([await at(0),await at(2)],.8); check('holding makes a stream',await ev("HELION.match.sim.suns[0].stream")==2)
            x,y=await at(0); await m.click(x,y); await asyncio.sleep(.3); check('a tap shows one small button',await g.locator('#ring button').count()<=2 and await g.locator('#ring .mini').count()>=1 and await ev("[...document.querySelectorAll('#ring button')].every(b=>b.offsetWidth<=36)")); await g.click('#ring [data-a=open]'); await asyncio.sleep(.3); check('it opens the four paths, inside the screen',await g.locator('#ring [data-a^=up]').count()==4 and await ev("()=>{const b=[...document.querySelectorAll('#ring button,#ring span')];return b.length>0&&b.every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})}"))
            check('a price shows how far the birds here would go',await ev("()=>{const n=HELION.match.sim.count(0,0);return [...document.querySelectorAll('#ring [data-n]')].every(e=>Math.abs(parseFloat(e.style.getPropertyValue('--p'))-Math.min(100,n/e.dataset.n*100))<6)}"))
            await g.click('#ring [data-a=up3]'); await asyncio.sleep(.3); check('picking one starts the upgrade',await ev("HELION.match.sim.suns[0].job&&HELION.match.sim.suns[0].job.k===3"))
            await ev("()=>{const s=HELION.match.sim;for(let i=0;i<120;i++)s._spawn(0,0)}"); await ev("async()=>{for(let i=0;i<60&&HELION.match.sim.suns[0].job;i++)await new Promise(r=>setTimeout(r,200))}"); check('it is on that path, and bigger',await ev("(()=>{const s=HELION.match.sim.suns[0];return s.att===3&&s.tier===1&&s.level===2})()"))
            await m.click(x,y); await asyncio.sleep(.3); await g.click('#ring [data-a=open]'); await asyncio.sleep(.2); check('the other paths are gone',await g.locator('#ring [data-a^=up]').count()==1 and 'II' in await g.inner_text('#ring [data-a^=up]') and await g.locator('#ring [data-a=up3]').count()==1)
            u=await ev("HELION.match.sim.pl[0].units"); await g.click('#ring [data-a=collapse]'); await asyncio.sleep(.2); check('collapse asks first',await ev("HELION.match.sim.suns[0].fall===0&&HELION.match.sim.suns[0].tier===1")); await g.click('#ring [data-a=sure]'); await asyncio.sleep(1.9); v=await ev("(()=>{const s=HELION.match.sim.suns[0];return [s.att,s.tier,s.level,HELION.match.sim.pl[0].units]})()"); check(f'and then undoes it all ({v}, {u} birds before)',v[:3]==[0,0,1] and v[3]-u<=14)

            HEAD="const s=HELION.match.sim,me=HELION.match.me,has=new Set(HELION.selected);"
            # a quiet board: suns 0 and 1 are ours with 40 birds each, the clock runs only when the test says so
            await ev("()=>{const m=HELION.match,s=m.sim;for(const q of s.suns)q.stream=-1;s.suns[0].job=null;for(let i=0;i<s.n;i++)s.feed[i]=0;for(let i=0;i<1500&&s.count(0,0)<40;i++)m._hostTick()}")
            empty=lambda: ev("()=>{const s=HELION.match.sim;let best=null;for(let x=90;x<innerWidth-90;x+=12)for(let y=80;y<innerHeight-120;y+=12){let d=1e9;for(const q of s.suns){const p=HELION.Gfx.toScreen(q.x,q.y);d=Math.min(d,Math.hypot(p.x-x,p.y-y)-q.r*HELION.Gfx.cam.s)}if(!best||d>best[2])best=[x,y,d]}return best.slice(0,2)}")
            check('the square is the default',await ev("HELION.Save.d.select")=='box'); await ev("HELION.Save.d.select='circle'")
            sky=await empty(); await m.click(*sky); await asyncio.sleep(.15); check('a tap on the empty sky lets go',await ev("HELION.selected.length")==0 and await g.is_hidden('#flock'))
            a=await at(0); c=await at(4); far=await ev("()=>{const s=HELION.match.sim.suns[0];return s.r*HELION.Gfx.cam.s*3.2}")
            # the circle stretches from where the finger lands to where it is now, and takes only what it covers
            d0=(a[0]+far*1.35,a[1]+far*.1); d1=(a[0]-far*.02,a[1]+far*.1)
            await m.move(*d0); await m.down()
            for k in range(1,9): await m.move(d0[0]+(d1[0]-d0[0])*k/8,d0[1]); await asyncio.sleep(.02)
            await asyncio.sleep(.25); await g.screenshot(path=f'/tmp/k_zone{w}.png'); await m.up(); await asyncio.sleep(.2)
            r=await ev("()=>{"+HEAD+"let k=0,all=0;for(let i=0;i<s.n;i++)if(s.own[i]===me&&s.home[i]===0&&s.tgt[i]<0){all++;if(has.has(s.id[i]))k++}return [k,all]}"); check(f'a circle takes some of the birds at a sun ({r[0]} of {r[1]})',0<r[0]<r[1]); check('the count is shown',str(await ev('HELION.selected.length')) in await g.inner_text('#flock') and await ev("()=>{const a=document.querySelector('#flock').getBoundingClientRect(),b=document.querySelector('#score').lastElementChild.getBoundingClientRect(),o=HELION.match.sim.suns.some(q=>{const p=HELION.Gfx.toScreen(q.x,q.y);return p.x>a.left&&p.x<a.right&&p.y>a.top&&p.y<a.bottom});return !o&&(a.right<=b.left||a.top>=b.bottom)}")); await g.screenshot(path=f'/tmp/k_sel{w}.png')
            await m.click(*c); await asyncio.sleep(.35); n=await ev("()=>{const s=HELION.match.sim;let n=0;for(let i=0;i<s.n;i++)if(s.own[i]===0&&s.tgt[i]===4)n++;return n}"); check(f'a tap sends just those ({n})',0<n<r[1]); check('and lets go of them',await ev("HELION.selected.length")==0)
            # catch them on the way, turn them around, then call them home
            async def catch(to):
                await ev("()=>{for(let i=0;i<14;i++)HELION.match._hostTick()}"); f=await ev("()=>{const s=HELION.match.sim,o=[];for(let i=0;i<s.n;i++)if(s.own[i]===0&&s.tgt[i]>=0){const p=HELION.Gfx.toScreen(s.x[i],s.y[i]);o.push([p.x,p.y])}return o}")
                if not f: return 0,0
                cx=sum(q[0] for q in f)/len(f); cy=sum(q[1] for q in f)/len(f); R=max(((q[0]-cx)**2+(q[1]-cy)**2)**.5 for q in f)+26
                import math
                start=None
                for k in range(24):       # a press needs open sky, not one of our suns
                    ax,ay=cx+math.cos(k*.2618)*R,cy+math.sin(k*.2618)*R
                    if 20<ax<w-90 and 60<ay<h-20 and 5<2*cx-ax<w-5 and 5<2*cy-ay<h-5 and await ev("([x,y])=>HELION.match.sim.suns.every(q=>{const p=HELION.Gfx.toScreen(q.x,q.y);return Math.hypot(p.x-x,p.y-y)>q.r*HELION.Gfx.cam.s+22})",[ax,ay]): start=(ax,ay); break
                if not start: return -1,0
                await m.move(*start); await m.down()
                for k in range(1,7): await m.move(start[0]+(cx-start[0])*2*k/6,start[1]+(cy-start[1])*2*k/6)
                await m.up(); await asyncio.sleep(.1); got=await ev("()=>{"+HEAD+"let k=0;for(let i=0;i<s.n;i++)if(s.tgt[i]>=0&&has.has(s.id[i]))k++;return k}"); await g.screenshot(path=f'/tmp/k_fly{w}.png'); await m.click(*(await at(to))); await asyncio.sleep(.35)
                return got,await ev("t=>{const s=HELION.match.sim;let k=0;for(let i=0;i<s.n;i++)if(s.own[i]===0&&s.tgt[i]===t)k++;return k}",to)
            got,went=await catch(3); check(f'birds in flight can be circled ({got})',got>0); check(f'and sent somewhere else at once ({went})',went>0 and await ev("()=>{const s=HELION.match.sim;let k=0;for(let i=0;i<s.n;i++)if(s.own[i]===0&&s.tgt[i]===4)k++;return k}")<n)
            got,went=await catch(0); check(f'or called back to their own sun ({went})',got>0 and went>0)
            # the other two shapes, over the birds of one sun
            ring=lambda o,z:[(o[0]-z,o[1]-z),(o[0]+z,o[1]-z),(o[0]+z,o[1]+z),(o[0]-z,o[1]+z),(o[0]-z,o[1]-z)]; z=await ev("()=>{const s=HELION.match.sim.suns[1];return s.r*HELION.Gfx.cam.s+24}")
            only="()=>{"+HEAD+"let k=0,o=0;for(let i=0;i<s.n;i++)if(has.has(s.id[i])){if(s.tgt[i]<0&&s.home[i]===1)k++;else o++}return k>0&&o<=6}"
            for shape,name in (('free','a loop'),('box','a square')):
                await m.click(*(await empty())); await ev("s=>{HELION.Save.d.select=s}",shape); a=await at(1); await drag(ring(a,z) if shape=='free' else [(a[0]-z,a[1]-z),(a[0]+z,a[1]+z)]); check(name+' picks what it goes around',await ev(only))
            await ev("HELION.Save.d.select='circle'"); await m.click(*(await empty())); await asyncio.sleep(.4)
            a=await at(0); was=await ev("()=>{const s=HELION.match.sim,r=[];for(let i=0;i<s.n;i++)if(s.own[i]===0&&s.home[i]===0&&s.tgt[i]<0)r.push(s.id[i]);return r}"); await m.click(*a); await asyncio.sleep(.15); got=await ev("was=>{"+HEAD+"return was.filter(i=>has.has(i)).length}",was); check(f'a tap on a sun picks the birds around it ({got} of {len(was)})',got>0 and got>=len(was)*.95)      # later arrivals don't count
            await asyncio.sleep(.5); await m.click(*a); await asyncio.sleep(.15); check('a second tap lets go',await ev("HELION.selected.length")==0 and await g.locator('#ring button').count()==0)
            await asyncio.sleep(.5); await m.dblclick(*a); await asyncio.sleep(.2); every="()=>{"+HEAD+"let all=0;for(let i=0;i<s.n;i++)if(s.own[i]===0&&!s.feed[i])all++;return Math.abs(has.size-all)<=12&&all>30}"; check('a double tap picks every bird',await ev(every))
            await g.click('#flock'); check('the count lets go when pressed',await ev("HELION.selected.length")==0)
            t=await b.new_cdp_session(g); P=[{'x':w*.3,'y':h*.45,'id':1},{'x':w*.5,'y':h*.42,'id':2},{'x':w*.7,'y':h*.47,'id':3}]
            for k in (1,2,3): await t.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':P[:k]})
            await t.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); await asyncio.sleep(.2); check('three fingers pick every bird',await ev(every)); await g.keyboard.press('Escape'); check('Esc lets go',await ev("HELION.selected.length")==0)
            await ev("()=>{for(let i=0;i<400;i++)HELION.match._hostTick()}")
            # one glass of charge for all three: parts light up from the bottom as it fills, and go dark when it is drained
            pool=lambda c: ev("c=>{HELION.match.sim.pl[0].charge=c}",c); can=lambda: ev("[...document.querySelectorAll('.pw.can')].map(b=>b.dataset.p).join()"); hint=lambda: ev("document.querySelector('#hint').textContent"); full=lambda: ev("+document.querySelector('.charge').getAttribute('aria-valuenow')")
            level=lambda: ev("()=>{const b=document.querySelector('#powers').getBoundingClientRect();return +getComputedStyle(document.querySelector('.charge')).getPropertyValue('--c')*Math.max(b.width,b.height)}"); top=lambda k: ev("k=>{const b=document.querySelector('#powers').getBoundingClientRect(),q=document.querySelector(`.pw[data-p=${k}]`).getBoundingClientRect();return b.width>b.height?q.right-b.left:b.bottom-q.top}",k)
            await pool(10); await asyncio.sleep(.35); check('with little charge nothing is lit',await can()==''); await g.click('.pw[data-p=flare]'); await asyncio.sleep(.1); t=await hint(); check(f'a power tapped too early says when it is ready ({t})',t.startswith('Flare is ready in ') and await ev("document.querySelectorAll('.pw.on').length")==0)
            ok=True
            for c,want in ((25,''),(31,'gust'),(55,'gust'),(61,'gust,veil'),(85,'gust,veil'),(90,'gust,veil,flare')): await pool(c); await asyncio.sleep(.32); ok&=await can()==want
            check('they light up one after the other as it fills',ok)
            for k,c in (('gust',30),('veil',60),('flare',90)): await pool(c); await ev("HELION.match.paused=true"); await pool(c); await asyncio.sleep(.4); a,z=await level(),await top(k); check(f'{k} is reached exactly at the end of its part ({a:.0f} {z:.0f})',abs(a-z)<3); await ev("HELION.match.paused=false")
            await pool(62); await asyncio.sleep(.35); await g.click('.pw[data-p=gust]'); await asyncio.sleep(.6); n=await full(); check(f'using one drains one step for all ({n})',31<=n<=36 and await can()=='gust'); check('and gust shows how long it blows',await ev("document.querySelector('.pw[data-p=gust]').classList.contains('live')"))
            await ev("HELION.match.sim.pl[0].charge=90"); await asyncio.sleep(.4); q=await g.locator('.pw[data-p=flare]').bounding_box(); await drag([(q['x']+30,q['y']+30),await at(4)]); check('flare can be dragged onto the map',await ev("HELION.match.sim.flares.length+(HELION.match.sim.pl[0].charge<60?1:0)")>0)
            await asyncio.sleep(.3); check('it takes the whole glass',await can()==''); await pool(60); await asyncio.sleep(.35)
            await g.click('.pw[data-p=veil]'); await m.click(*(await at(0))); await asyncio.sleep(.3); check('veil lands on a tapped sun',await ev("HELION.match.sim.suns[0].shield")>0)
            # a power must never hold on to the controls
            lit=lambda: ev("[...document.querySelectorAll('.pw.on')].map(b=>b.dataset.p)"); full=lambda: ev("()=>{HELION.match.sim.pl[0].charge=90}"); shields=lambda: ev("HELION.match.sim.suns.filter(s=>s.shield>0).length"); ev0="()=>{for(const s of HELION.match.sim.suns)s.shield=0}"
            async def zone0(): a=await at(0); z=await ev("()=>{const s=HELION.match.sim.suns[0];return s.r*HELION.Gfx.cam.s+24}"); await ev("HELION.Save.d.select='box'"); await drag([(a[0]-z,a[1]-z),(a[0]+z,a[1]+z)]); return await ev("HELION.selected.length")
            async def button(k): q=await g.locator(f'.pw[data-p={k}]').bounding_box(); return (q['x']+30,q['y']+30)
            await full(); await asyncio.sleep(.3); n=await zone0(); check(f'straight after a veil a drag selects ({n})',n>0 and await lit()==[]); await g.keyboard.press('Escape')
            await ev(ev0); await full(); await asyncio.sleep(.3); sky=await empty(); await drag([await button('veil'),sky]); near=await shields(); await ev(ev0); await full(); await asyncio.sleep(.3)
            check('a veil dropped on open sky is put away',near==0 and await lit()==[]); n=await zone0(); check(f'and the next drag selects ({n})',n>0 and await shields()==0); await g.keyboard.press('Escape')
            await g.click('.pw[data-p=veil]'); check('tapping the button arms it',await lit()==['veil']); n=await zone0(); check(f'a drag while armed still selects ({n})',n>0 and await shields()==0 and await lit()==[])
            await full(); await asyncio.sleep(.3); await g.click('.pw[data-p=veil]'); await m.click(*(await at(0))); await asyncio.sleep(.35); check('a tap places it, and the selection is kept',await shields()==1 and await ev("HELION.selected.length")>0); await g.keyboard.press('Escape')
            await ev(ev0); await full(); await asyncio.sleep(.3); a=await at(0); r0=await ev("HELION.match.sim.suns[0].r*HELION.Gfx.cam.s"); await drag([await button('veil'),(a[0]-r0-38,a[1])]); check('a near miss still finds the sun',await ev("HELION.match.sim.suns[0].shield")>0)
            await full(); await asyncio.sleep(.3); await g.click('.pw[data-p=flare]'); await drag([await at(0),await at(3)]); check('an armed flare does not stop a drag from a sun',await ev("()=>{const s=HELION.match.sim;let n=0;for(let i=0;i<s.n;i++)if(s.own[i]===0&&s.tgt[i]===3)n++;return n}")>0 and await lit()==[] and await ev("HELION.match.sim.pl[0].charge")>50)
            await ev("HELION.Save.d.select='circle'"); await ev(ev0)
            await g.click('#pause'); t=await ev("HELION.match.sim.tick"); await asyncio.sleep(.5); check('pause stops time',await ev("HELION.match.sim.tick")==t); await g.click('[data-do=resume]')
            await ev("()=>{const m=HELION.match;m.setBot(0,3);for(let i=0;i<9000&&m.sim.over<0;i++)m._hostTick()}"); await g.wait_for_selector('.panel h2',timeout=15000); check('win is recorded with medals',await ev("HELION.Save.d.done['first-light']")>0); check('next level is offered',await g.locator('[data-do=level]').first.inner_text()=='Next level'); await g.screenshot(path=f'/tmp/k_res{w}.png'); await g.click('[data-do=campaign]'); await asyncio.sleep(.4); await g.screenshot(path=f'/tmp/k_camp{w}.png')
            wide=lambda: ev("()=>{const s=document.querySelector('.screen');return s.scrollWidth<=s.clientWidth+1}"); check('campaign fits the width',await wide())
            await g.click('[data-k="taller-flames"]'); await asyncio.sleep(.3); check('level page shows the goal',"Beat" in await g.inner_text('.goal')); check('level page fits the width',await wide()); await g.screenshot(path=f'/tmp/k_brief{w}.png'); await g.click('.panel [data-do=campaign]')
            await g.click('.back'); await g.click('[data-do=voyage]'); await g.click('[data-do=vstart]'); check('three skies on offer',await g.locator('[data-do=vgo]').count()==3); check('migration fits the width',await wide()); await g.screenshot(path=f'/tmp/k_voy{w}.png')
            for stop in range(1,7):
                await g.locator('[data-do=vgo]').first.click(); await asyncio.sleep(.4)
                won=await ev("()=>{const m=HELION.match,s=m.sim;for(const q of s.suns)if(q.kind===0&&!q.gone){if(q.owner!==0){q.owner=0;q.level=Math.min(3,q.size);q.titan=0;q.hp=50}}for(let i=0;i<s.n;i++)if(s.own[i])s.hp[i]=0;for(let i=0;i<9000&&s.over<0;i++)m._hostTick();return s.over===0}")
                await g.wait_for_selector('.panel [data-do=voyage]',timeout=15000); await g.click('.panel [data-do=voyage]'); n=await g.locator('[data-do=vboon]').count()
                if stop==1: check('a win brings a choice of boons',won and n>=3); await g.screenshot(path=f'/tmp/k_boon{w}.png')
                await g.locator('[data-do=vboon]').first.click(); await asyncio.sleep(.15)
                if stop==4: check('stop five is a titan',await g.locator('[data-do=vgo]').count()==1 and 'titan' in (await g.inner_text('.card')).lower())
            check('the journey reached stop seven',await ev("HELION.Save.d.run.stop")==7)
            await g.locator('[data-do=vgo]').first.click(); await asyncio.sleep(.5); check('boons are in force',await ev("()=>{const a=HELION.match.sim.mod[0];return Object.entries(a).some(([k,v])=>v!==(['tough','ward','recruit','hardy','start','suns','early'].includes(k)?0:1))}")); await g.click('#pause'); await g.click('[data-do=vquit]'); check('giving up costs a lantern',await ev("HELION.Save.d.run.lanterns")<=3 and await ev("HELION.Save.d.run.tries")==1)
            await g.reload(); await g.click('[data-do=voyage]'); await asyncio.sleep(.5);  check('the journey is saved',"Stop 7" in await g.inner_text('.run'));
            sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent.parent/'vendor')); from licenses import licenses
            await ev("HELION.show('settings')"); await g.click('[data-do=licenses]'); say=await ev("[...document.querySelectorAll('.notes')].map(e=>e.textContent.trim())"); check('every license is in the game, word for word',say==[l['text'] for l in licenses()] and 'Reserved Font Names' in say[1]); await g.click('summary >> nth=1'); check('and opens to read',await g.is_visible('.notes >> nth=1')); await g.click('.back'); check('back leads to Settings',await ev("HELION.screen")=='settings'); await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
