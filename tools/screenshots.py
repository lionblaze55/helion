#!/usr/bin/env python3
"""Takes the website's screenshots and draws its icon, from the built game (run build.py first).

    pip install playwright pillow
    python3 tools/screenshots.py            # all of them
    python3 tools/screenshots.py hero       # just some
"""
import asyncio, io, pathlib, re, sys
from PIL import Image
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent; OUT = R / 'site/assets/shots'; RES = R / 'android/app/src/main/res/drawable'
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
want = sys.argv[1:]

def icon():
    """The app icon, from the same vector files the app uses."""
    def path(p):
        get = lambda k, other: (re.search(k + r'="([^"]+)"', p) or [0, other])[1]
        return f'<path fill="{get("fillColor", "none")}" stroke="{get("strokeColor", "none")}" stroke-width="{get("strokeWidth", 0)}" stroke-linecap="round" d="{get("pathData", "")}"/>'
    paths = ''.join(path(p) for p in re.findall(r'<path .*?/>', (RES / 'ic_fg.xml').read_text(), re.S))
    stops = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in re.findall(r'offset="([^"]+)" android:color="([^"]+)"', (RES / 'ic_bg.xml').read_text()))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="14 14 80 80" width="512" height="512"><defs><radialGradient id="g" gradientUnits="userSpaceOnUse" cx="50" cy="58" r="62">{stops}</radialGradient></defs><rect width="108" height="108" fill="url(#g)"/>{paths}</svg>'

async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', args=ARGS)
        async def page(w, h, scale):
            for old in b.contexts: await old.close()          # one running game at a time is plenty
            c = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=scale); g = await c.new_page()
            await g.add_init_script("if(!localStorage.helion)localStorage.helion=JSON.stringify({quality:'1',name:'You',glass:9,done:Object.fromEntries('first-light taller-flames stepping-stones fork three-wings hollow-oak join-dots four-trades thorn-hedge long-weave'.split(' ').map((k,i)=>[k,i%3?7:3]))})")
            await g.goto((R / 'dist/index.html').as_uri()); await asyncio.sleep(1.2); return g
        async def keep(g, name, size=(1200, 600)):
            Image.open(io.BytesIO(await g.screenshot())).convert('RGB').resize(size, Image.LANCZOS).save(OUT / f'{name}.webp', quality=84); print(name, (OUT / f'{name}.webp').stat().st_size // 1024, 'KB', flush=True)
        MATCH = """([map,n,sky,beats,seed])=>{const H=HELION,names=['You','Vega','Mira','Rigel'];H.begin({role:'solo',me:0,map:H.Maps.make(map,n,5),sky,cfg:{seed,mode:'conquest',cap:2500},speed:1,slots:names.slice(0,n).map((name,i)=>({name,color:[0,1,2,3][i],wing:[0,2,1,4][i],team:i,bot:i>0,level:3}))});H.match.setBot(0,3);for(let i=0;i<beats*24;i++)H.match._hostTick()}"""
        yes = lambda n: not want or n in want
        if yes('hero') or yes('card'):
            g = await page(1280, 640, 1.5); await g.evaluate(MATCH, ['compass', 4, 0, 150, 21]); await g.add_style_tag(content='#hud,#toasts{display:none!important}'); await asyncio.sleep(5)
            if yes('hero'): await keep(g, 'hero', (1920, 960))
            if yes('card'): await keep(g, 'card', (1280, 640))
        if yes('battle'):
            g = await page(1000, 500, 1.6); await g.evaluate(MATCH, ['reef', 4, 7, 120, 8]); await asyncio.sleep(5.5); await keep(g, 'battle')
        if yes('titan'):
            g = await page(1000, 500, 1.6); await g.evaluate("()=>{const l=HELION.Campaign.LEVELS.find(l=>l.id==='unlit-king');HELION.show('home');const ids=HELION.Save.d.done;for(const q of HELION.Campaign.LEVELS)ids[q.id]=1;HELION.show('campaign')}"); await g.click('[data-k=unlit-king]'); await g.click('[data-do=level]'); await g.evaluate("()=>{HELION.match.setBot(0,3);for(let i=0;i<70*24;i++)HELION.match._hostTick()}"); await asyncio.sleep(5.5); await keep(g, 'titan')
        if yes('campaign'):
            g = await page(1000, 500, 1.6); await g.click('[data-do=campaign]'); await asyncio.sleep(1); await keep(g, 'campaign')
        if yes('migration'):
            g = await page(1000, 500, 1.6); await g.evaluate("()=>{HELION.Save.d.run={seed:4242,stop:4,lanterns:2,boons:{nests:1,tail:1,flock:1},won:3,tries:0,at:'choose'}}"); await g.click('[data-do=voyage]'); await asyncio.sleep(1); await keep(g, 'migration')
        if yes('select'):
            g = await page(1000, 500, 1.6); await g.evaluate("()=>{HELION.Save.d.select='box'}"); await g.evaluate(MATCH, ['compass', 2, 4, 70, 3]); await asyncio.sleep(3)
            await g.evaluate("()=>{const m=HELION.match,s=m.sim,mine=s.suns.filter(q=>q.owner===0),t=s.suns.filter(q=>q.owner!==0).sort((a,b)=>Math.hypot(a.x-800,a.y-450)-Math.hypot(b.x-800,b.y-450))[0];m.order('go',mine.map(q=>q.i),t.i,.6)}"); await asyncio.sleep(1.5)
            q = await g.evaluate("()=>{const s=HELION.match.sim,P=[];for(let i=0;i<s.n;i++)if(s.own[i]===0&&s.tgt[i]>=0){const p=HELION.Gfx.toScreen(s.x[i],s.y[i]);P.push([p.x,p.y])}return [Math.min(...P.map(p=>p[0]))-14,Math.min(...P.map(p=>p[1]))-14,Math.max(...P.map(p=>p[0]))+26,Math.max(...P.map(p=>p[1]))+18]}")
            await g.mouse.move(q[0], q[1]); await g.mouse.down(); await g.mouse.move((q[0] + q[2]) / 2, (q[1] + q[3]) / 2); await g.mouse.move(q[2], q[3]); await asyncio.sleep(.15); await keep(g, 'select')
        if yes('map-editor'):
            g = await page(1000, 500, 1.6); await g.click('[data-do=workshop]'); await g.click('[data-do=wnew]'); await g.click('[data-do=wseats][data-v="4"]'); await g.click('[data-do=wfrom][data-k=reef]'); await asyncio.sleep(1); await g.fill('#edname', 'Broken belt, wider')
            await g.mouse.click(*(await g.evaluate("()=>{const s=HELION.editor.state.map.suns[0],p=HELION.Gfx.toScreen(s.x,s.y);return [p.x,p.y]}"))); await asyncio.sleep(1); await keep(g, 'map-editor')
        if not want or 'icon' in want:
            g = await page(512, 512, 1); await g.set_content(f'<body style="margin:0">{icon()}'); (R / 'site/assets/icon.png').write_bytes(b''); Image.open(io.BytesIO(await g.screenshot())).convert('RGB').resize((192, 192), Image.LANCZOS).save(R / 'site/assets/icon.png')
        await b.close()
asyncio.run(main())
