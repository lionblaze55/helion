"""The controls under real touches: powers and commands mixed, fingers overlapping, touches the system cuts off."""
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']; bad=0
def check(n,c):
    global bad; print(('ok   ' if c else 'FAIL ')+n,flush=True); bad+=0 if c else 1
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c=await b.new_context(viewport={'width':840,'height':380},has_touch=True,is_mobile=True,device_scale_factor=1); g=await c.new_page(); g.on('pageerror',lambda e:check('script error: '+str(e),False))
        await g.add_init_script("localStorage.helion=JSON.stringify({quality:'.6',name:'T'})"); await g.goto('file://'+ROOT+'/dist/index.html'); await asyncio.sleep(.8); t=await c.new_cdp_session(g); ev=g.evaluate; F={}
        async def send(kind): await t.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[{'x':x,'y':y,'id':i} for i,(x,y) in F.items()]})
        async def down(i,q): F[i]=q; await send('touchStart')
        async def move(i,q,n=8):
            a=F[i]
            for k in range(1,n+1): F[i]=(a[0]+(q[0]-a[0])*k/n,a[1]+(q[1]-a[1])*k/n); await send('touchMove')
        async def up(i): F.pop(i); await send('touchEnd')
        async def drag(a,z,i=1): await down(i,a); await move(i,z); await asyncio.sleep(.05); await up(i); await asyncio.sleep(.3)
        await ev("()=>HELION.begin({role:'solo',me:0,sky:0,speed:1,cfg:{seed:5},slots:[{name:'a',color:0,wing:0,team:0},{name:'b',color:1,wing:0,team:1}],map:{name:'T',w:1600,h:800,still:true,figs:[],suns:[{x:400,y:300,z:3,o:0,n:50},{x:400,y:600,z:2,o:0,n:30},{x:1200,y:300,z:3,o:1,n:20},{x:900,y:600,z:2}]}})"); await asyncio.sleep(1)
        at=lambda i: ev("i=>{const s=HELION.match.sim.suns[i],p=HELION.Gfx.toScreen(s.x,s.y);return [p.x,p.y]}",i); shield=lambda i: ev("i=>HELION.match.sim.suns[i].shield>0",i); n=lambda: ev("HELION.selected.length"); lit=lambda: ev("document.querySelectorAll('.pw.on').length")
        async def button(k): q=await g.locator(f'.pw[data-p={k}]').bounding_box(); return (q['x']+30,q['y']+30)
        async def fresh(): await ev("()=>{const s=HELION.match.sim;s.pl[0].charge=100;for(const q of s.suns)q.shield=0}"); await asyncio.sleep(.25)
        a=await at(0); z0=(a[0]-55,a[1]-55); z1=(a[0]+50,a[1]+50); await fresh()
        await drag(await button('veil'),a); check('veil dragged onto a sun',await shield(0)); await drag(z0,z1); k=await n(); check(f'the next drag selects ({k})',k>20 and await lit()==0)
        e=await at(3); await drag((e[0],e[1]),(e[0],e[1])); await asyncio.sleep(.2); check('and a tap sends them',await ev("()=>{const s=HELION.match.sim;let k=0;for(let i=0;i<s.n;i++)if(s.tgt[i]===3)k++;return k}")>=k-3)
        await fresh(); v=await button('veil'); a=await at(1); z0=(a[0]-55,a[1]-45); z1=(a[0]+50,a[1]+45)      # the other sun still has its birds
        for _ in range(3): await drag(v,(420,190)); await drag(z0,z1); check('missed veil, then a selection',await n()>0 and await lit()==0 and not await shield(1)); await drag((420,190),(420,190))
        await down(1,v); await up(1); await asyncio.sleep(.1); check('a tapped button waits for a place',await lit()==1); await drag(z0,z1); check('a drag puts it away and selects',await n()>0 and await lit()==0); await drag((420,190),(420,190))
        # one finger still on the button while the other gives an order
        await down(1,v); await move(1,(v[0]-60,v[1])); await down(2,z0); await move(2,z1); await up(2); await up(1); await asyncio.sleep(.3); await drag((420,190),(420,190)); await drag(z0,z1); check('two fingers at once leave nothing stuck',await n()>0 and await lit()==0); await drag((420,190),(420,190))
        await down(1,v); await move(1,(420,190)); F.clear(); await t.send('Input.dispatchTouchEvent',{'type':'touchCancel','touchPoints':[]}); await asyncio.sleep(.2); await drag(z0,z1); check('a cut-off touch leaves nothing stuck',await n()>0 and await lit()==0)
        await down(1,v); await up(1); await asyncio.sleep(8.5); check('an unused power goes away by itself',await lit()==0)
        await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
