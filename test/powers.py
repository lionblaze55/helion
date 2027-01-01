"""Powers switched off one by one in a custom match: the switches, what is remembered, and the bar in the match."""
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']; bad=0; SHOTS=sys.argv[1] if len(sys.argv)>1 else ''
def check(n,c,x=''):
    global bad; print(('ok   ' if c else 'FAIL ')+n,x); bad+=0 if c else 1
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
        for w,h in ((915,412),(412,800)):
            print(f'-- {w} x {h}'); g=await b.new_page(viewport={'width':w,'height':h},has_touch=True); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); ev=g.evaluate
            await g.goto('file://'+ROOT+'/dist/index.html'); await ev("localStorage.helion=JSON.stringify({quality:'.6',name:'T',taught:31,sky:{map:'compass',bots:[1,null,null],mode:'conquest',powers:false}})"); await g.reload(); await asyncio.sleep(1.5)
            await g.click('[data-do=custom]'); on=lambda: ev("['gust','veil','flare'].filter(k=>document.getElementById('part-'+k).checked).join()")
            check('powers switched off in an older version stay off',await on()==''); [await g.check('#part-'+k) for k in ('gust','veil','flare')]
            if SHOTS: await g.locator('#part-flare').scroll_into_view_if_needed(); await asyncio.sleep(.5); await g.screenshot(path=f'{SHOTS}/custom-{w}.png')
            for off,names,steps in ((['flare'],'Gust,Veil',2),(['gust'],'Veil,Flare',3),(['veil','flare'],'Gust',1),(['gust','veil'],'Flare',3),(['gust','veil','flare'],'',0),([],'Gust,Veil,Flare',3)):
                for k in ('gust','veil','flare'): await g.set_checked('#part-'+k,k not in off)
                await g.click('[data-do=start]'); await asyncio.sleep(.5); full=steps*30
                got=await ev("[...document.querySelectorAll('#powers button b')].map(e=>e.textContent).join()"); q=await g.locator('#powers').bounding_box() if steps else None
                check(f'without {off or "nothing"}: the bar has {names or "nothing"}',got==names and await ev("HELION.match.sim.full")==full and (max(q['width'],q['height'])==steps*64 if steps else await ev("document.getElementById('powers').hidden")))
                for k,key in (('gust','q'),('veil','w'),('flare','e')):
                    await ev("HELION.match.sim.pl[0].charge=HELION.match.sim.full"); await g.keyboard.press(key); await asyncio.sleep(.25); used=await ev("HELION.match.sim.pl[0].charge<HELION.match.sim.full-9")
                    if k=='gust' and used==(k in off) : check('Gust works only when it is on',False,(off,used))
                    if k!='gust': armed=await ev("k=>{const b=document.querySelector(`#powers [data-p=${k}]`);return !!b&&b.classList.contains('on')}",k); check(f'{k} arms only when it is on',armed==(k not in off)) if armed!=(k not in off) else None; await g.keyboard.press('Escape') if armed else None
                if steps: await ev("HELION.match.sim.pl[0].charge=HELION.match.sim.full*.8"); await asyncio.sleep(.4)
                if SHOTS and steps: await g.screenshot(path=f'{SHOTS}/bar-{w}-{"-".join(off) or "all"}.png')
                await ev("document.getElementById('pause').click()"); await asyncio.sleep(.3); await g.click('[data-do=quit],[data-do=leave],[data-do=home]'); await asyncio.sleep(.5)
                if await g.locator('[data-do=custom]').count(): await g.click('[data-do=custom]'); await asyncio.sleep(.3)
                check('the choice is remembered',await on()==','.join(k for k in ('gust','veil','flare') if k not in off))
            check('no errors',not errs,errs[:2]); await g.close()
        await b.close()
asyncio.run(main()); sys.exit(1 if bad else 0)
