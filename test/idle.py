"""Menus move at the full frame rate, also over a paused match. A pause left alone for a minute rests, and wakes at once."""
import asyncio, io, os, sys
from PIL import Image
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']; bad=0
def check(n,c,x=''):
    global bad; print(('ok   ' if c else 'FAIL ')+n,x); bad+=0 if c else 1
BEGIN="([map,n])=>{const H=HELION;H.begin({role:'solo',me:0,map:H.Maps.make(map,n,5),sky:0,cfg:{seed:3,mode:'conquest',cap:2500},speed:1,slots:Array.from({length:n},(_,i)=>({name:'P'+i,color:i,wing:i,team:i,bot:i>0,level:1}))})}"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); g=await b.new_page(viewport={'width':480,'height':240}); errs=[]; g.on('pageerror',lambda e:errs.append(str(e)))
        await g.add_init_script("window.__n=0;window.__r=0;{const o=WebGL2RenderingContext.prototype.drawElements;WebGL2RenderingContext.prototype.drawElements=function(...a){window.__n++;return o.apply(this,a)};const f=()=>{window.__r++;requestAnimationFrame(f)};requestAnimationFrame(f)}")
        await g.goto('file://'+ROOT+'/dist/index.html'); await asyncio.sleep(1.5)
        async def share(secs=2):
            a=await g.evaluate('[__n,__r]'); await asyncio.sleep(secs); c=await g.evaluate('[__n,__r]'); return (c[0]-a[0]),(c[1]-a[1])
        def light(png): im=Image.open(io.BytesIO(png)).convert('L'); return max(im.crop((20,60,460,200)).getdata())
        await g.evaluate(BEGIN,['compass',2]); await asyncio.sleep(1.5); n,r=await share(); check('a running match draws every frame',n>=r-2,(n,r))
        t0=await g.evaluate('HELION.match.sim.tick'); await g.keyboard.press('Escape'); await asyncio.sleep(1.8); await g.mouse.move(5,5); await asyncio.sleep(1.6); check('Escape pauses',await g.evaluate('HELION.match.paused'))
        n,r=await share(); check('behind the pause menu every frame is drawn',n>=r-2,(n,r)); await g.evaluate("HELION.restAfter=1200"); await asyncio.sleep(1.8)
        n,r=await share(); check('left alone, a paused match rests',n<=6 and r>20,(n,r)); check('and still shows its picture',light(await g.screenshot())>120)
        await g.set_viewport_size({'width':560,'height':260}); await asyncio.sleep(.6); check('resizing while paused redraws it',light(await g.screenshot())>120)
        await asyncio.sleep(1.4); a=await g.evaluate('__n'); await g.mouse.move(80,80); await asyncio.sleep(.5); check('touching the screen wakes it',await g.evaluate('__n')-a>4,await g.evaluate('__n')-a)
        await g.evaluate("HELION.match.paused=false;HELION.show('')") if await g.evaluate("(()=>{try{HELION.show('');return false}catch(e){return false}})()") else await g.evaluate("(document.querySelector('[data-do=resume]')||{click(){}}).click()")
        await g.evaluate("HELION.match.paused=false"); await asyncio.sleep(.6); n,r=await share(); check('and it runs on at full speed afterwards',n>=r-2 and await g.evaluate('HELION.match.sim.tick')>t0,(n,r))
        await g.evaluate("HELION.show('settings')"); await asyncio.sleep(1); t=await g.evaluate('HELION.match.sim.tick'); n,r=await share(); u=await g.evaluate('HELION.match.sim.tick'); check('behind a full menu every frame is drawn',n>=r-2,(n,r)); await g.evaluate("HELION.show('campaign')"); await asyncio.sleep(1); n,r=await share(); check('and behind the campaign',n>=r-2,(n,r))
        check('no errors',not errs,errs[:2]); await b.close(); sys.exit(1 if bad else 0)
asyncio.run(main())
