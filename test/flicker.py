"""On a fast screen dust, haze and glow are not drawn in every frame. Does the picture stay steady all the same?

Draws a paused match frame by frame and compares the brightness of neighbours: while it stands, while zooming,
when the picture changes size, and around a full menu."""
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']; bad=0
def check(n,c,x=''):
    global bad; print(('ok   ' if c else 'FAIL ')+n,x); bad+=0 if c else 1
JS="""()=>{const H=HELION,G=H.Gfx;H.begin({role:'solo',me:0,map:H.Maps.make('compass',4,5),sky:0,cfg:{seed:3,cap:2500},speed:1,slots:[0,1,2,3].map(i=>({name:'P'+i,color:i,wing:i,team:i,bot:i>0,level:2}))});
 const c=document.querySelector('canvas'),k=document.createElement('canvas');k.width=96;k.height=48;const x=k.getContext('2d',{willReadFrequently:true});let t=performance.now()+500;G.fixQuality(0);G.setPace({hz:120,rung:1});
 const one=()=>{t+=1000/120;__f.f(t);x.drawImage(c,0,0,96,48);const d=x.getImageData(0,0,96,48).data;let s=0;for(let i=0;i<d.length;i+=4)s+=d[i]+d[i+1]+d[i+2];return s/d.length*4/3};
 const jump=(n,each)=>{let last=one(),worst=0;for(let i=0;i<n;i++){each&&each(i);const v=one();worst=Math.max(worst,Math.abs(v-last)/Math.max(1,last));last=v}return +(worst*100).toFixed(1)};
 for(let i=0;i<900;i++)H.match._hostTick();for(let i=0;i<150;i++)one();H.match.paused=true;for(let i=0;i<150;i++)one();const o={light:+one().toFixed(1)};
 o.still=jump(30);o.zoom=jump(40,i=>{if(i<8)G.zoomAt(1.12,300,100)});o.size=jump(12,i=>{if(i===3)G.setPace({rung:3});if(i===7)G.setPace({rung:1})});
 const before=one();H.show('settings');for(let i=0;i<9;i++)one();H.show('');const after=one();o.menu=+(Math.abs(after-before)/before*100).toFixed(1);o.after=jump(6);return o}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); g=await b.new_page(viewport={'width':600,'height':280}); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); await g.goto('file://'+ROOT+'/dist/index.html'); await asyncio.sleep(1.5)
        await g.evaluate("()=>{window.__f={};window.requestAnimationFrame=f=>{window.__f.f=f;return 0}}"); await asyncio.sleep(.6); r=await g.evaluate(JS); print(r)
        check('there is something to see',r['light']>8,r['light'])
        for n,k,most in (('standing still','still',2),('zooming','zoom',9),('changing size','size',4),('back from a menu','menu',4),('and after that','after',2)): check(n+' does not flicker',r[k]<=most,f"{r[k]}%")
        check('no errors',not errs,errs[:2]); await b.close(); sys.exit(1 if bad else 0)
asyncio.run(main())
