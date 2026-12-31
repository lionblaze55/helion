"""Does the game settle on a steady frame rate? Feeds the pacing code the frame times of imaginary phones."""
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
bad=0
def check(n,c,x):
    global bad; print(('ok   ' if c else 'FAIL ')+n,x); bad+=0 if c else 1
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); g=await b.new_page(viewport={'width':400,'height':200}); await g.goto('file://'+ROOT+'/dist/index.html'); await asyncio.sleep(1.5); await g.evaluate("window.requestAnimationFrame=()=>0"); await asyncio.sleep(.3)
        # ms = drawing time at full detail; every rung costs about its share of the pixels, glow is a third
        sim="""([screen,says,ms,secs])=>{const G=HELION.Gfx,cost=[1,.74,.55,.41,.24,.16];G.fixQuality(0);G.setPace({hz:says,only60:false,rung:1});let t=0,seed=1,changes=0,last=G.rung;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,v=1000/screen;const tail=[];
          while(t<secs*1000){const c=ms*cost[G.rung]*(.93+rnd()*.14),n=Math.max(G.every,Math.ceil(c/v-.02)),dt=n*v;t+=dt;if(t>secs*750)tail.push(dt);G.pace(dt/1000);if(G.rung!==last){changes++;last=G.rung}}
          const avg=tail.reduce((a,b)=>a+b,0)/tail.length,odd=tail.filter(d=>Math.abs(d-avg)>avg*.2).length/tail.length;return {fps:Math.round(1000/avg),rung:G.rung,uneven:Math.round(odd*100),changes,hz:Math.round(G.hz)}}"""
        for n,a,ok in (('fast phone, 120 Hz',(120,120,6,60),lambda r:r['fps']>=118 and r['rung']<=1),('middling phone, 120 Hz',(120,120,17,60),lambda r:r['fps']>=114),('slow phone, 120 Hz',(120,120,30,60),lambda r:r['fps']>=114),
            ('very slow phone, 120 Hz: an even 60 or 40',(120,120,75,60),lambda r:r['uneven']<=6 and r['fps']>=40),('60 Hz screen that claims 120',(60,120,9,60),lambda r:r['fps']>=58 and r['rung']<=1 and r['hz']==60),('120 Hz screen that looked like 60',(120,60,6,60),lambda r:r['fps']>=118 and r['hz']==120),('144 Hz monitor',(144,144,4,60),lambda r:r['fps']>=141 and r['rung']==0),('90 Hz phone',(90,90,16,60),lambda r:r['fps']>=86)):
            r=await g.evaluate(sim,list(a)); check(n,ok(r),r)
        # A phone over time. busy: extra ms per frame between two moments; screen: its rate, which the system may lower; ask: can the game look that rate up?
        life="""([ms,secs,o])=>{const G=HELION.Gfx,cost=[1,.74,.55,.41,.24,.16],rate=t=>o.slow&&t>o.slow[0]*1000&&t<o.slow[1]*1000?60:120;let t=0,seed=1,low=1;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
          G.fixQuality(0);G.setPace({hz:120,only60:!!o.only60,rung:1,ask:o.ask?()=>rate(t):()=>0});let k=0,worst=0;const tail=[];
          while(t<secs*1000){const v=1000/rate(t),jam=o.busy&&t>o.busy[0]*1000&&t<o.busy[1]*1000?o.busy[2]:0,hitch=o.hitch&&++k%o.hitch===0?70:0,c=ms*cost[G.rung]*(.93+rnd()*.14)+jam*(.8+rnd()*.4)+hitch,n=Math.max(G.every,Math.ceil(c/v-.02)),dt=n*v;t+=dt;worst=Math.max(worst,G.rung);if(t>secs*900)tail.push(dt);G.pace(dt/1000)}
          tail.sort((a,b)=>a-b);return {fps:Math.round(1000/tail[tail.length>>1]),rung:G.rung,worst,every:G.every,hz:Math.round(G.hz)}}"""
        for n,a,ok in (('a hitch now and then changes nothing',(6,60,{'hitch':40}),lambda r:r['fps']==120 and r['worst']<=1),
            ('hitches while a match loads do not lower the picture',(6,3,{'busy':[0,.3,60]}),lambda r:r['worst']<=1),
            ('back to 120 after a rough patch',(6,300,{'busy':[10,30,22]}),lambda r:r['fps']==120 and r['every']==1),
            ('the same when the game can look up the rate',(6,300,{'busy':[10,30,22],'ask':1}),lambda r:r['fps']==120 and r['every']==1),
            ('held at 60 by the phone: the picture stays sharp',(6,60,{'slow':[0,99],'ask':1}),lambda r:r['fps']==60 and r['worst']<=1 and r['every']==1),
            ('and 120 again once the phone lets go',(6,90,{'slow':[10,50],'ask':1}),lambda r:r['fps']==120 and r['worst']<=1),
            ('also if that takes a lighter picture',(12,120,{'slow':[0,50],'ask':1}),lambda r:r['fps']==120),
            ('60 chosen in Settings on a phone held at 60 is 60, not 30',(6,60,{'slow':[0,99],'ask':1,'only60':1}),lambda r:r['fps']==60),
            ('60 chosen in Settings on a 120 Hz screen',(6,60,{'ask':1,'only60':1}),lambda r:r['fps']==60 and r['every']==2)):
            r=await g.evaluate(life,list(a)); check(n,ok(r),r)
        await b.close(); sys.exit(1 if bad else 0)
asyncio.run(main())
