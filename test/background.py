"""Out of sight the game must let the phone sleep: no sound, no search for games, no clock, and no room that was forgotten."""
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']; bad=0
def check(n,c,x=''):
    global bad; print(('ok   ' if c else 'FAIL ')+n,x); bad+=0 if c else 1
STUB="""window.__log=[];window.__clocks=0;{const say=k=>(...a)=>{__log.push([k,...a])};window.Native={hz:()=>60,rate:()=>60,load:()=>'',save(){},buzz(){},updateCheck(){},copy(){},share(){},
 stayOn:say('stayOn'),inRoom:say('inRoom'),scanStart:say('scanStart'),scanStop:say('scanStop'),lanStart:()=>JSON.stringify({ok:true,ip:'192.168.1.5'}),lanStop:say('lanStop'),lanSend(){},lanKick(){},lanInfo(){}};
 const W=Worker;window.Worker=function(...a){const w=new W(...a),t=w.terminate.bind(w);__clocks++;w.terminate=()=>{__clocks--;t()};return w};
 let away=false;Object.defineProperty(document,'hidden',{get:()=>away});window.__away=v=>{away=v;document.dispatchEvent(new Event('visibilitychange'))}}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); g=await b.new_page(viewport={'width':600,'height':300}); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); ev=g.evaluate
        await g.add_init_script(STUB); await g.goto('file://'+ROOT+'/dist/index.html'); await asyncio.sleep(1.5); await g.mouse.click(5,5); await ev("HELION.Snd.wake()"); await asyncio.sleep(.6)
        sound=lambda: ev("HELION.Snd._ac().state"); log=lambda k: ev("k=>__log.filter(x=>x[0]===k).map(x=>x[1])",k)
        check('sound runs while the game is seen',await sound()=='running'); await ev("__away(true)"); await asyncio.sleep(.5); check('and sleeps when it is not',await sound()=='suspended')
        await ev("HELION_resume()"); await ev("HELION.Snd.setVol(.5,.5)"); await asyncio.sleep(.4); check('a resume behind the lock screen does not wake it',await sound()=='suspended')
        await ev("HELION.Snd._ac().resume()"); await asyncio.sleep(.6); check('even if something else starts it, it goes back to sleep',await sound()=='suspended'); await ev("__away(false)"); await asyncio.sleep(.5); check('it comes back with the game',await sound()=='running')
        await ev("HELION.show('online')"); await asyncio.sleep(.4); a,c=len(await log('scanStart')),len(await log('scanStop')); check('the online screen looks for games',a==1 and c==0,(a,c)); await ev("__away(true)"); await asyncio.sleep(.3); a,c=len(await log('scanStart')),len(await log('scanStop')); check('not when out of sight',a==1 and c==1,(a,c))
        await ev("__away(false)"); await asyncio.sleep(.3); a=len(await log('scanStart')); check('and again when seen',a==2,a); await ev("HELION.show('home')"); await asyncio.sleep(.2); check('leaving that screen ends it',len(await log('scanStop'))==2)
        await ev("__away(true)"); await asyncio.sleep(.3); check('without a room there is no clock',await ev('__clocks')==0); await ev("__away(false)")
        await ev("HELION.show('online')"); await asyncio.sleep(.3); await g.click('[data-do=hostlan]'); await asyncio.sleep(1); check('the app is told about the room',(await log('inRoom'))[-1:]==[True] and await ev("HELION.screen")=='lobby',await log('inRoom')); check('and keeps the screen on',(await log('stayOn'))[-1:]==[True])
        await ev("HELION.awayMax=2500"); await ev("__away(true)"); await asyncio.sleep(1.2); check('a room goes on for a while',await ev("__clocks===1&&!!HELION.room")); await asyncio.sleep(2.4)
        check('then it is closed',await ev("!HELION.room&&__clocks===0") and (await log('inRoom'))[-1]==False and len(await log('lanStop'))>=1,(await log('inRoom'),await log('lanStop'))); await ev("__away(false)"); await asyncio.sleep(.4); check('and says why','five minutes' in await g.inner_text('#ui'))
        check('no errors',not errs,errs[:2]); await b.close(); sys.exit(1 if bad else 0)
asyncio.run(main())
