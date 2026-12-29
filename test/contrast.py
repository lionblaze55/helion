"""Do all six flock colours stand out from every backdrop?

Draws an almost empty map on each of the nine skies and compares the flock colours with what is
behind them, using the WCAG contrast formula. 4.5 is what text needs to be easy to read."""
import asyncio, io, os, sys
import numpy as np
from PIL import Image
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
NEED=4.5
def lum(c): c=np.asarray(c,float); c=np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); return c@np.array([.2126,.7152,.0722])
async def main():
    bad=0
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); g=await b.new_page(viewport={'width':1280,'height':640})
        await g.add_init_script("localStorage.helion=JSON.stringify({quality:'1',name:'T'})"); await g.goto('file://'+ROOT+'/dist/index.html'); await asyncio.sleep(1)
        await g.add_style_tag(content='#hud,#toasts,#ui{display:none!important}'); cols=await g.evaluate('HELION.Gfx.COLORS'); names=await g.evaluate('HELION.Gfx.COLOR_NAMES')
        for k,name in enumerate(await g.evaluate('HELION.Skies.LIST.map(s=>s.name)')):
            await g.evaluate("k=>HELION.begin({role:'solo',me:0,sky:k,speed:1,cfg:{seed:5},slots:[{name:'a',color:0,wing:0,team:0},{name:'b',color:1,wing:0,team:1}],map:{name:'Contrast',w:1600,h:900,still:true,figs:[],suns:[{x:60,y:840,z:1,o:0,n:0},{x:1540,y:60,z:1,o:1,n:0}]}})",k)
            await asyncio.sleep(2.2); shots=[]
            for _ in range(7): shots.append(np.asarray(Image.open(io.BytesIO(await g.screenshot())).convert('RGB'))/255.); await asyncio.sleep(.13)
            im=np.median(shots,axis=0)      # stars twinkle and the sky moves with the beat, so one picture alone is a matter of luck
            (Image.fromarray((im*255).astype('uint8')).save(f'/tmp/c{k}.png') if os.environ.get('SHOTS') else None); field=im[60:580,170:1110]; block=field[:520//8*8,:940//8*8].reshape(65,8,117,8,3).transpose(0,2,1,3,4).reshape(65,117,64,3); block=np.median(block,axis=2); L=lum(block); yy,xx=np.mgrid[0:65,0:117]*8+4
            for i in (0,1): q=await g.evaluate('i=>{const s=HELION.match.sim.suns[i];return HELION.Gfx.toScreen(s.x,s.y)}',i); L[np.hypot(xx+170-q['x'],yy+60-q['y'])<95]=0      # not the two suns themselves
            hi=np.percentile(L,99.5)      # 8 px blocks, about a bird's size. The middle pixel of each, so single stars, which are scattered anew every time, do not count
            c={n:(lum(v)+.05)/(hi+.05) for n,v in zip(names,cols)}; worst=min(c,key=c.get); ok=c[worst]>=NEED; bad+=not ok
            print(f"{'ok  ' if ok else 'FAIL'} {name:14} lowest contrast {c[worst]:.1f} ({worst}), brightest patch {hi*100:.2f}%, average {im.mean():.3f}",flush=True)
        await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
