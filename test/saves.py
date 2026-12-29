"""Progress must survive a reload and a browser killed without warning, after many saves. Takes about two and a half minutes."""
import asyncio,os,tempfile,sys
from playwright.async_api import async_playwright
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
F='file://'+os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/dist/index.html'; SECS=int(sys.argv[1]) if len(sys.argv)>1 else 130
async def run(p,i,how):
    d=tempfile.mkdtemp(); o=dict(executable_path='/usr/bin/google-chrome',args=ARGS,viewport={'width':300,'height':200}); c=await p.chromium.launch_persistent_context(d,**o); g=c.pages[0]
    await g.goto(F); await g.evaluate("window.requestAnimationFrame=()=>0"); await asyncio.sleep(6)
    k=0
    for k in range(SECS): await g.evaluate("k=>{HELION.Save.d.best=k;HELION.Save.put()}",k); await asyncio.sleep(1)
    if how=='reload': await g.reload()
    else:   # the way Android ends an app: no goodbye
        import subprocess; subprocess.run(['pkill','-9','-f',d]); await asyncio.sleep(1)
        c=await p.chromium.launch_persistent_context(d,**o); g=c.pages[0]; await g.goto(F)
    await asyncio.sleep(1.2); b=await g.evaluate("HELION.Save.d.best"); print(how,'last saved',k,'-> found',b,flush=True)
    try: await c.close()
    except Exception: pass
async def main():
    async with async_playwright() as p: await asyncio.gather(*[run(p,i,h) for i,h in enumerate(['reload','reload','killed','killed'])])
asyncio.run(main())
