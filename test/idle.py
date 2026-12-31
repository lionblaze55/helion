"""Drawing is what uses power. A match is drawn in every frame, menus in use too, and nothing where nobody would see it.

Also: the screen is only kept on during a match, silence turns the sound system off, and there is no clock unless a room needs it."""
import asyncio, io, os, sys
from PIL import Image
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']; bad=0
def check(n,c,x=''):
    global bad; print(('ok   ' if c else 'FAIL ')+n,x); bad+=0 if c else 1
BEGIN="([map,n])=>{const H=HELION;H.begin({role:'solo',me:0,map:H.Maps.make(map,n,5),sky:0,cfg:{seed:3,mode:'conquest',cap:2500},speed:1,slots:Array.from({length:n},(_,i)=>({name:'P'+i,color:i,wing:i,team:i,bot:i>0,level:1}))})}"
COUNT="window.__n=0;window.__r=0;{const o=WebGL2RenderingContext.prototype.drawElements;WebGL2RenderingContext.prototype.drawElements=function(...a){window.__n++;return o.apply(this,a)};const f=()=>{window.__r++;requestAnimationFrame(f)};requestAnimationFrame(f)};window.__on=null;window.__w=0;const W=Worker;window.Worker=function(...a){window.__w++;return new W(...a)};window.Native={hz:()=>60,rate:()=>60,stayOn:v=>{window.__on=v},load:()=>'',save(){},buzz(){},updateCheck(){}}"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); g=await b.new_page(viewport={'width':480,'height':240}); errs=[]; g.on('pageerror',lambda e:errs.append(str(e)))
        await g.add_init_script(COUNT)
        await g.goto('file://'+ROOT+'/dist/index.html'); await asyncio.sleep(1.5)
        async def share(secs=2):
            a=await g.evaluate('[__n,__r]'); await asyncio.sleep(secs); c=await g.evaluate('[__n,__r]'); return (c[0]-a[0]),(c[1]-a[1])
        def light(png): im=Image.open(io.BytesIO(png)).convert('L'); return max(im.crop((20,60,460,200)).getdata())
        await g.evaluate(BEGIN,['compass',2]); await asyncio.sleep(1.5); n,r=await share(); check('a running match draws every frame',n>=r-2,(n,r))
        t0=await g.evaluate('HELION.match.sim.tick'); await g.keyboard.press('Escape'); await asyncio.sleep(1.8); await g.mouse.move(5,5); await asyncio.sleep(1.6); check('Escape pauses',await g.evaluate('HELION.match.paused'))
        n,r=await share(); check('behind the pause menu every frame is drawn',n>=r-2,(n,r)); await g.evaluate("HELION.idleAfter=400"); await asyncio.sleep(1.8)
        n,r=await share(3); check('left alone, a paused match rests',n<=6 and r>20,(n,r)); check('and still shows its picture',light(await g.screenshot())>120)
        await g.set_viewport_size({'width':560,'height':260}); await asyncio.sleep(.6); check('resizing while paused redraws it',light(await g.screenshot())>120)
        await asyncio.sleep(1.4); a=await g.evaluate('__n'); await g.mouse.move(80,80); await asyncio.sleep(.5); check('touching the screen wakes it',await g.evaluate('__n')-a>4,await g.evaluate('__n')-a)
        await g.evaluate("HELION.match.paused=false;HELION.show('')") if await g.evaluate("(()=>{try{HELION.show('');return false}catch(e){return false}})()") else await g.evaluate("(document.querySelector('[data-do=resume]')||{click(){}}).click()")
        await g.evaluate("HELION.match.paused=false"); await asyncio.sleep(.6); n,r=await share(); check('and it runs on at full speed afterwards',n>=r-2 and await g.evaluate('HELION.match.sim.tick')>t0,(n,r))
        await g.evaluate("HELION.idleAfter=5000"); on=lambda: g.evaluate('__on'); check('the screen is kept on in a match',await on()==True)
        await g.keyboard.press('Escape'); await asyncio.sleep(.6)
        if not await g.evaluate('HELION.match.paused'): await g.keyboard.press('Escape'); await asyncio.sleep(.6)
        check('not in a paused one',await on()==False)
        await g.evaluate("HELION.show('settings')"); await asyncio.sleep(1.2); n,r=await share(3); check('behind a full menu the sky stands still',n<=8 and r>60,(n,r))
        g2=await b.new_page(viewport={'width':480,'height':240}); await g2.add_init_script(COUNT); await g2.goto('file://'+ROOT+'/dist/index.html'); await asyncio.sleep(1.5); g=g2; await g.mouse.move(9,9)
        n,r=await share(); check('the home screen is drawn in every frame while in use',n>=r-2,(n,r)); check('and lets the phone turn its screen off',await on()!=True)
        await g.evaluate("HELION.show('campaign')"); await asyncio.sleep(1.2); n,r=await share(3); check('behind the campaign the sky stands still',n<=8,(n,r)); await g.evaluate("HELION.show('home')"); await asyncio.sleep(.5); n,r=await share(); check('and moves again at home',n>=r-2,(n,r))
        await g.mouse.click(5,5); await g.evaluate("HELION.Snd.wake()"); await asyncio.sleep(.5); a=await g.evaluate("HELION.Snd._ac().state"); await g.evaluate("HELION.Snd.setVol(0,0)"); await asyncio.sleep(.5); c=await g.evaluate("HELION.Snd._ac().state"); await g.evaluate("HELION.Snd.wake()"); await asyncio.sleep(.3); d=await g.evaluate("HELION.Snd._ac().state"); await g.evaluate("HELION.Snd.setVol(.5,.5)"); await asyncio.sleep(.5); e=await g.evaluate("HELION.Snd._ac().state"); check('silence turns the sound system off, volume turns it on',(a,c,d,e)==('running','suspended','suspended','running'),(a,c,d,e))
        check('no clock runs in the background without a room',await g.evaluate('__w')==0)
        check('no errors',not errs,errs[:2]); await b.close(); sys.exit(1 if bad else 0)
asyncio.run(main())
