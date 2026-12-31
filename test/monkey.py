"""Taps, drags and types all over the game at random, and says what broke: script errors, odd text, things off the screen.
   python3 test/monkey.py [seed] [seconds]"""
import asyncio,sys,random,pathlib
from playwright.async_api import async_playwright
ROOT=pathlib.Path(__file__).resolve().parent.parent; ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
SAVE="if(!localStorage.helion)localStorage.helion=JSON.stringify({quality:'.6',name:'Josh',done:Object.fromEntries('first-light taller-flames stepping-stones fork three-wings hollow-oak join-dots four-trades weaver'.split(' ').map((k,i)=>[k,7]))})"
seed=int((sys.argv+['1'])[1]); secs=int((sys.argv+['1','90'])[2] if len(sys.argv)>2 else 90); W,H=(844,390) if seed%3 else (390,780); R=random.Random(seed)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',args=ARGS); c=await b.new_context(viewport={'width':W,'height':H},device_scale_factor=1,accept_downloads=True); await c.add_init_script(SAVE); g=await c.new_page(); errs={}; trail=[]
        g.on('pageerror',lambda e:errs.setdefault(str(e)[:200]+' @ '+(e.stack or '').split('\n')[1][:120] if e.stack else str(e),list(trail[-6:]))); g.on('console',lambda m:errs.setdefault('console '+m.text[:200],list(trail[-6:])) if m.type=='error' and 'ERR_' not in m.text else None)
        await g.goto(f'file://{ROOT}/dist/index.html'); await asyncio.sleep(1.5); end=asyncio.get_event_loop().time()+secs; seen={}; n=0
        while asyncio.get_event_loop().time()<end:
            n+=1; st=await g.evaluate("()=>[HELION.screen,!!HELION.match]"); seen[st[0] or 'match']=seen.get(st[0] or 'match',0)+1; r=R.random()
            try:
                if n%14==0 and not st[1] and st[0]!='editor': k=R.choice(['campaign','voyage','workshop','wnew','online','help','home','import','brief','item']); trail.append('show '+k); await g.evaluate("k=>{const L=HELION.Campaign.LEVELS,m=HELION.Save.d.maps;HELION.show(k,k==='brief'?L[Math.floor(Math.random()*L.length)].id:k==='item'&&m[0]?m[0].id:undefined)}",k)
                elif st[0]=='settings' and r<.3: trail.append('esc'); await g.keyboard.press('Escape')
                elif r<.55 or (st[0] and st[0]!='editor' and r<.93):
                    B=await g.evaluate("()=>[...document.querySelectorAll('button:not(:disabled),input,select,.set,.ck')].map(e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,e.dataset.do||e.dataset.e||e.id||e.dataset.a||e.className,r.width]}).filter(q=>q[3]>0&&q[0]>0&&q[1]>0&&q[0]<innerWidth&&q[1]<innerHeight)")
                    B=[q for q in B if q[2] not in('hostroom','hostlan','joinform','updget')]
                    if B: q=R.choice(B); trail.append(f'{st[0]}:{q[2]}'); await g.mouse.click(q[0],q[1])
                elif r<.80:
                    x,y=R.random()*W,R.random()*H; trail.append(f'{st[0]}:drag'); await g.mouse.move(x,y); await g.mouse.down(); 
                    for _ in range(R.randint(1,4)): await g.mouse.move(R.random()*W,R.random()*H,steps=2)
                    if R.random()<.2: await asyncio.sleep(.6)
                    await g.mouse.up()
                elif r<.86: trail.append('scroll'); await g.mouse.wheel(0,R.choice([-300,300,900]))
                elif r<.93: k=R.choice(['Escape','q','w','e',' ','a','Escape','Delete','Control+z','Control+y']); trail.append('key '+k); await g.keyboard.press(k)
                elif r<.95: W2,H2=(H,W) if R.random()<.5 else (W,H); await g.set_viewport_size({'width':W2,'height':H2}); trail.append('resize')
                elif r<.965: trail.append('esc x3'); [await g.keyboard.press('Escape') for _ in range(3)]
                elif r<.98 and st[1]: trail.append('finish'); await g.evaluate("()=>{const s=HELION.match.sim;for(const p of s.pl)p.charge=s.cfg.powers===false?0:90;if(Math.random()<.4)s.over=s.team[Math.floor(Math.random()*s.np)]}")
                elif st[1]: trail.append('run on'); await g.evaluate("()=>{for(let i=0;i<900;i++)HELION.match._hostTick()}")
            except Exception as e: errs.setdefault('PY '+str(e)[:200],list(trail[-4:]))
            # what must always hold
            bad=await g.evaluate("""()=>{const out=[],S=HELION.screen,m=HELION.match; if(!m&&!HELION.demo&&S!=='editor')out.push('no sky running on '+S); const el=document.querySelector('#ui .screen'); if(el){ if(el.scrollWidth>el.clientWidth+1)out.push('too wide: '+S); if(/undefined|NaN|\\[object|null/.test(el.innerText))out.push('odd text on '+S+': '+(el.innerText.match(/.{0,30}(undefined|NaN|\\[object|null).{0,20}/)||[''])[0]); }
              for(const e of document.querySelectorAll('#ui button,#ring button')){const r=e.getBoundingClientRect(); if(r.width&&e.scrollWidth>e.clientWidth+2&&!e.closest('#edtools'))out.push('text spills on '+S+': '+(e.dataset.do||e.dataset.e||e.id)+' '+e.innerText.slice(0,30)); if(r.width&&r.right>innerWidth+1&&!e.closest('#edtools'))out.push('button off screen on '+S+': '+(e.dataset.do||e.dataset.e||e.dataset.a||e.id));}
              if(document.querySelector('#ring .card')){const r=document.querySelector('#ring .card').getBoundingClientRect(); if(r.top<0||r.bottom>innerHeight+1||r.left<0)out.push('card off screen '+[r.top|0,r.bottom|0,innerWidth,innerHeight])}
              return out}""")
            for q in bad: errs.setdefault(q,list(trail[-4:]))
        print('seed',seed,n,'steps',seen); [print('  !!',k,'<-',v) for k,v in errs.items()]; await b.close(); sys.exit(1 if errs else 0)
asyncio.run(main())
