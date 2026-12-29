"""Plays with a real pointer: drag, multi-drag, loop, stream, ring menu, powers, pause, and the first campaign level."""
import asyncio, os, sys, tempfile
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
            x,y=await at(0); await m.click(x,y); await asyncio.sleep(.3); check('tap opens the ring, inside the screen',await ev("()=>{const b=[...document.querySelectorAll('#ring button,#ring span')];return b.length>0&&b.every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})}"))
            await g.click('#ring [data-a=grow]'); await asyncio.sleep(.3); check('grow starts',await ev("!!HELION.match.sim.suns[0].job")); 
            a=await at(1); c=await at(2); z=26; loop=[(a[0]-z,a[1]-z),(a[0]+z,a[1]-z),(a[0]+z,a[1]+z),(a[0]-z,a[1]+z),(a[0]-z,a[1]-z)]; await drag(loop); await m.click(*(await at(3))); await asyncio.sleep(.3); check('loop selects, then a tap sends',await ev("()=>{const s=HELION.match.sim;for(let i=0;i<s.n;i++)if(s.home[i]===1&&s.tgt[i]===3)return true;return s.count(1,0)===0}"))
            await ev("HELION.Save.d.select='box'"); p0=await at(0); p1=await at(1); p2=await at(2); await m.click(w/2,h*.2); await asyncio.sleep(.1)
            x0=min(p0[0],p1[0],p2[0])-34; y0=min(p0[1],p1[1],p2[1])-34; x1=max(p0[0],p1[0],p2[0])+34; y1=max(p0[1],p1[1],p2[1])+34; await ev("()=>{const s=HELION.match.sim;s.suns[2].owner=0;s.suns[2].level=1;s.suns[2].hp=30}"); await drag([(x0,y0),(x1,y1)]); check('a square selects every sun it covers',sorted(await ev("HELION.selected"))==[0,1,2])
            await m.click(w/2,h*.2); await drag([(p1[0]-30,p1[1]-30),(p1[0]+30,p1[1]+30)]); check('and only those',await ev("HELION.selected")==[1]); await m.click(w/2,h*.2); await ev("HELION.Save.d.select='free'")
            await ev("HELION.match.sim.pl[0].charge=100"); await asyncio.sleep(.4); q=await g.locator('.pw[data-p=flare]').bounding_box(); await drag([(q['x']+30,q['y']+30),await at(4)]); check('flare can be dragged onto the map',await ev("HELION.match.sim.flares.length+(HELION.match.sim.pl[0].charge<60?1:0)")>0)
            await g.click('.pw[data-p=veil]'); await m.click(*(await at(0))); await asyncio.sleep(.3); check('veil lands on a tapped sun',await ev("HELION.match.sim.suns[0].shield")>0)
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
            await g.reload(); await g.click('[data-do=voyage]'); await asyncio.sleep(.5);  check('the journey is saved',"Stop 7" in await g.inner_text('.run')); await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
