"""The round buttons at a sun: they keep off other suns, fit the screen, let drags through and tell what a path does."""
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']; bad=0
def check(n,c,x=''):
    global bad; print(('ok   ' if c else 'FAIL ')+n,x); bad+=0 if c else 1
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
        for w,h in ((915,412),(412,800)):
            print(f'-- {w} x {h}'); g=await b.new_page(viewport={'width':w,'height':h},has_touch=True); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); m=g.mouse; ev=g.evaluate
            await g.add_init_script("localStorage.helion=JSON.stringify({quality:'.6',name:'T',glass:9})"); await g.goto('file://'+ROOT+'/dist/index.html'); await asyncio.sleep(1.5)
            at=lambda i: ev("i=>{const s=HELION.match.sim.suns[i],p=HELION.Gfx.toScreen(s.x,s.y);return [p.x,p.y]}",i)
            empty=lambda: ev("()=>{const s=HELION.match.sim;let best=null;for(let x=90;x<innerWidth-90;x+=12)for(let y=80;y<innerHeight-120;y+=12){let d=1e9;for(const q of s.suns){const p=HELION.Gfx.toScreen(q.x,q.y);d=Math.min(d,Math.hypot(p.x-x,p.y-y)-q.r*HELION.Gfx.cam.s)}if(!best||d>best[2])best=[x,y,d]}return best.slice(0,2)}")
            # the small button keeps off other suns, the choices stay on the screen
            NEW="([id,n])=>{HELION.begin({role:'solo',me:0,map:HELION.Maps.make(id,n,5),sky:0,cfg:{seed:3},speed:1,slots:Array.from({length:n},(_,i)=>({name:'P'+i,color:i,wing:0,team:i,bot:i>0,level:1}))});const m=HELION.match;m.bots.clear();m.paused=true;for(const q of m.sim.suns)if(!q.storm&&!q.titan&&q.kind===0){q.owner=0;q.size=3}return m.sim.suns.map((q,i)=>q.owner===0?i:-1).filter(i=>i>=0)}"
            for mid,n in (('compass',4),('reef',4),('well',2)):
                ids=await ev(NEW,[mid,n]); await asyncio.sleep(.9); over=[]; off=[]; seen=0
                for i in ids:
                    await m.click(*(await empty())); await asyncio.sleep(.34); a=await at(i)
                    if not await ev("([x,y])=>document.elementFromPoint(x,y).id==='sky'",a): continue
                    seen+=1
                    await m.click(*a); await asyncio.sleep(.22)
                    if await g.locator('#ring .mini').count()<1: over.append((i,'none')); continue
                    over+=await ev("i=>{const b=document.querySelector('#ring .mini').getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,G=HELION.Gfx;return HELION.match.sim.suns.flatMap((q,k)=>{if(k===i||q.gone)return [];const p=G.toScreen(q.x,q.y);return Math.hypot(p.x-x,p.y-y)<q.r*G.cam.s+b.width/2-3?[[i,k]]:[]})}",i)
                    await g.click('#ring .mini'); await asyncio.sleep(.22); off+=await ev("i=>[...document.querySelectorAll('#ring button,#ring span')].some(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight})?[i]:[]",i)
                check(f'{mid}: the small button is never on another sun',not over and seen>=len(ids)*.8,(f'{seen} of {len(ids)} suns',over[:4])); check(f'{mid}: the choices fit the screen',not off,off[:6])
            await ev(NEW,['compass',2]); await asyncio.sleep(.9); await ev("()=>{const s=HELION.match.sim;HELION.match.paused=false;for(let i=0;i<30;i++)s._spawn(0,0)}"); await m.click(*(await at(0))); await asyncio.sleep(.3); q=await g.locator('#ring .mini').bounding_box(); q=(q['x']+q['width']/2,q['y']+q['height']/2)
            await m.move(*q); await m.down(); z=await at(0); await m.move(z[0]+90,z[1]+70,steps=8); await m.up(); await asyncio.sleep(.2); check('a drag that begins on the button selects birds',await ev("HELION.match.sim.suns[0].job===null&&document.querySelectorAll('#ring button').length===0") and await ev("HELION.selected.length>0||!document.getElementById('flock').hidden"))
            await m.click(*(await empty())); await m.click(*(await at(0))); await asyncio.sleep(.3); await g.click('#ring .mini'); await asyncio.sleep(.3); q=await g.locator('#ring [data-a=up2]').bounding_box(); await m.move(q['x']+20,q['y']+20); await m.down(); await asyncio.sleep(.7); t=await g.inner_text('#hint'); await m.up(); await asyncio.sleep(.2)
            check('holding a path tells about it and picks nothing','Ward' in t and await ev("HELION.match.sim.suns[0].job===null"),t); await m.click(q['x']+20,q['y']+20); await asyncio.sleep(.3); check('a tap picks it',await ev("!!HELION.match.sim.suns[0].job&&HELION.match.sim.suns[0].job.k===2"))
            await ev("()=>{HELION.match.sim.pl[0].charge=90}"); await asyncio.sleep(.6); f=await ev("()=>getComputedStyle(document.querySelector('.charge'),'::after').clipPath"); check('a full glass has a gold rim all the way round',f.replace('0px','').replace('0%','').replace('calc( * 1)','').strip() in ('inset()','inset( )','inset(  )') or f in ('inset(0px)','inset(0% 0px 0px)','inset(0px 0% 0px 0px)'),f)
            # the same with a finger: the button it began on is gone while it is still down
            await ev(NEW,['compass',2]); await asyncio.sleep(.9); await ev("()=>{const s=HELION.match.sim;HELION.match.paused=false;for(let i=0;i<30;i++)s._spawn(0,0)}"); t=await g.context.new_cdp_session(g); T=lambda k,*q: t.send('Input.dispatchTouchEvent',{'type':k,'touchPoints':[{'x':x,'y':y} for x,y in q]})
            z=await at(0); await T('touchStart',z); await T('touchEnd'); await asyncio.sleep(.4); q=await g.locator('#ring .mini').bounding_box(); q=(q['x']+q['width']/2,q['y']+q['height']/2); to=await at(1)
            await T('touchStart',q)
            for k in range(1,9): await T('touchMove',(q[0]+(z[0]+80-q[0])*k/8,q[1]+(z[1]+70-q[1])*k/8)); await asyncio.sleep(.03)
            mid=await ev("document.querySelectorAll('#ring button').length"); await T('touchEnd'); await asyncio.sleep(.3); check('so does a finger',mid==0 and await ev("!document.getElementById('flock').hidden&&HELION.match.sim.suns[0].job===null"))
            await T('touchStart',to); await T('touchEnd'); await asyncio.sleep(.3); check('and those birds go where the next tap says',await ev("()=>{const s=HELION.match.sim;let n=0;for(let i=0;i<s.n;i++)if(s.own[i]===0&&s.tgt[i]===1)n++;return n}")>0)
            check('no errors',not errs,errs[:2]); await g.close()
        await b.close(); sys.exit(1 if bad else 0)
asyncio.run(main())
