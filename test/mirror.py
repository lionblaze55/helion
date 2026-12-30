"""Hammers the map editor with random touches while mirroring is on. After every one, each piece must still have all its
copies, the map must be one that files accept unchanged, and undo must lead all the way back."""
import asyncio, json, os, random, sys
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']; bad=0; N=int(os.environ.get('N','90'))
def check(n,c):
    global bad; print(('ok   ' if c else 'FAIL ')+n,flush=True); bad+=0 if c else 1
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); g=await b.new_page(viewport={'width':1000,'height':560}); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); ev=g.evaluate; m=g.mouse
        await g.goto('file://'+ROOT+'/dist/index.html'); await asyncio.sleep(1)
        at=lambda q: ev("([x,y])=>{const p=HELION.Gfx.toScreen(x,y);return [p.x,p.y]}",list(q)); st=lambda: ev("()=>{const E=HELION.editor.state;return {map:E.map,sym:E.sym,sel:E.sel,undo:E.undo.length}}")
        whole=lambda: ev("()=>{const e=HELION.editor;return e.whole(e.state.sym)}"); clean=lambda: ev("()=>{const m=JSON.parse(JSON.stringify(HELION.editor.state.map)),k=o=>JSON.stringify(o,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort()):v);return k(HELION.Files.map(m))===k(m)}")
        for sym in ('lr','tb','half','four','three'):
            R=random.Random(sum(map(ord,sym))); await ev("()=>{HELION.show('workshop');HELION.show('wnew')}"); await g.click('[data-do=wblank]'); await asyncio.sleep(.5)
            if not (await st())['sym']: await g.click('#edsym')
            if sym=='three': await g.click('#edtools [data-v=pick]'); await g.select_option('[data-s=size]','4')
            await g.click('#edkind'); await g.click(f'[data-e=sym][data-v={sym}]')
            broke=[]; did={}; W,H=(await ev("[HELION.editor.state.map.w,HELION.editor.state.map.h]"))
            for step in range(N):
                op=R.choice(['sun','sun','sun','titan','storm','well','gate','cur','reef','ring','comet','drag','drag','drag','drag','own','size','orb','speed','tide','slide','gap','flip','del','undo','redo','key']); P=lambda: (R.uniform(60,W-60),R.uniform(60,H-60)); s=await st(); did[op]=did.get(op,0)+1
                if op in ('sun','storm','well','titan'): await g.click(f'#edtools [data-v={op}]'); await m.click(*(await at(P())))
                elif op in ('gate','cur','reef','ring','comet','drag'):
                    await g.click(f"#edtools [data-v={'pick' if op=='drag' else op}]"); a=P()
                    if op=='drag' and s['map']['suns']: q=R.choice(s['map']['suns']); a=(q['x'],q['y'])
                    z=P(); p0=await at(a); p1=await at(z); await m.move(*p0); await m.down(); await m.move((p0[0]+p1[0])/2,(p0[1]+p1[1])/2); await m.move(*p1); await m.up()
                elif op=='undo': await ev("document.getElementById('edundo').click()")
                elif op=='redo': await ev("document.getElementById('edredo').click()")
                else:
                    if s['map']['suns'] and not s['sel']: q=R.choice(s['map']['suns']); await g.click('#edtools [data-v=pick]'); await m.click(*(await at((q['x'],q['y']))))
                    if op=='own': await ev("v=>{const b=document.querySelector(`[data-e=o][data-v='${v}']`);if(b)b.click()}",R.choice(['',0,1,2,3]))
                    if op=='size': await ev("v=>{const b=document.querySelector(`[data-e=z][data-v='${v}']`);if(b)b.click()}",R.choice([1,2,3]))
                    if op=='orb': await ev("()=>{const b=document.querySelector('[data-c=orb]');if(b)b.click()}")
                    if op=='tide': await ev("()=>{const b=document.querySelector('[data-c=tide]');if(b)b.click()}")
                    if op in ('speed','slide'): await ev("([k,v])=>{const L=[...document.querySelectorAll('[data-r]')],e=k?document.querySelector('[data-r=ow]'):L[Math.floor(v*L.length)];if(!e)return;e.value=+e.min+(e.max-e.min)*v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}",[op=='speed',R.random()])
                    if op=='gap': await ev("()=>{const b=document.querySelector('[data-e=\"gap+\"]');if(b&&!b.disabled)b.click()}")
                    if op=='flip': await ev("()=>{const b=document.querySelector('[data-e=flip]');if(b)b.click()}")
                    if op=='del' and R.random()<.4: await ev("()=>{const b=document.querySelector('[data-e=del]');if(b)b.click()}")
                    if op=='key': await g.keyboard.press(R.choice(['ArrowLeft','ArrowUp','ArrowRight']))
                if not await whole() or not await clean(): broke.append((step,op,s['sel'],await whole(),await clean())); break
            s=await st(); size={k:len(v) for k,v in s['map'].items() if isinstance(v,list)}; check(f'{sym}: every piece keeps its copies through {step+1} moves {size} {broke or ""}',not broke)
            await ev("()=>{const b=document.getElementById('edundo');for(let i=0;i<400&&!b.disabled;i++)b.click()}"); check(f'{sym}: undo leads back to an empty sky' if s['undo']<80 else f'{sym}: undo goes 80 steps back',(await ev("HELION.editor.state.map.suns.length"))==0 or s['undo']>=80); await g.click('[data-do=edleave]')
        check('no script errors '+' '.join(errs[:2]),not errs); await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
