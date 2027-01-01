"""Four real browsers play one match by room code, through a local PeerJS server.
Needs: pip install playwright, npm i peer (path in PEER_DIR), Chrome."""
import asyncio, os, subprocess, sys
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PEER=os.environ.get('PEER_DIR','/tmp/npmt')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-features=WebRtcHideLocalIpsWithMdns']
bad=0
def check(n,c):
    global bad; print(('ok   ' if c else 'FAIL ')+n); bad+=0 if c else 1
async def main():
    srv=subprocess.Popen(['node','-e',"require('peer').PeerServer({port:9411,host:'127.0.0.1',path:'/'});require('http').createServer((q,r)=>{r.setHeader('content-type','text/html');r.end(require('fs').readFileSync('%s/dist/index.html'))}).listen(9412,'127.0.0.1')"%ROOT],cwd=PEER)
    await asyncio.sleep(1.5)
    try:
        async with async_playwright() as p:
            b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
            async def player(name,url='http://127.0.0.1:9412/'):
                c=await b.new_context(viewport={'width':480,'height':270}); pg=await c.new_page(); pg.on('pageerror',lambda e:check(name+' script error: '+str(e),False))
                await pg.add_init_script("window.HELION_PEER={host:'127.0.0.1',port:9411,path:'/',secure:false,config:{iceServers:[]}};if(!localStorage.helion)localStorage.helion=JSON.stringify({name:'%s',quality:'.6',token:'tok-%s'})"%(name,name)); await pg.goto(url); return pg
            async def until(pg,js,t=30000):
                try: await pg.wait_for_function(js,timeout=t); return True
                except Exception: return False
            h=await player('Ada'); await h.click('[data-do=online]'); await h.click('[data-do=hostroom]'); check('room opens',await until(h,"HELION.screen==='lobby'")); code=(await h.inner_text('.code')).strip(); print('     code',code)
            await h.click('[data-do=addbot]'); await h.click('[data-do=addbot]'); await h.click('[data-do=addbot]'); await h.select_option('[data-ch=botlevel] >> nth=0','3'); check('host sets a bot to Master',await h.evaluate("HELION.lobby.seats[1].level")==3)
            g1=await player('Ben'); await g1.click('[data-do=online]'); await g1.fill('#code',code.lower()); await g1.click('#joinform button'); check('second player joins by code',await until(g1,"HELION.screen==='lobby'"))
            g2=await player('Cleo','http://127.0.0.1:9412/#'+code); check('third player joins by link',await until(g2,"HELION.screen==='lobby'"))
            g3=await player('Dov','http://127.0.0.1:9412/#'+code); check('fourth player joins, all bots made way',await until(g3,"HELION.screen==='lobby'") and await h.evaluate("HELION.lobby.seats.filter(s=>s&&!s.bot).length")==4)
            g4=await player('Eve','http://127.0.0.1:9412/#'+code); check('fifth player is told it is full',await until(g4,"/full/.test(document.querySelector('#msg')?.textContent||'')")); await g4.close()
            await h.evaluate("()=>{const m=HELION.Files.map({...HELION.Maps.make('rivers',4,3),name:'Ada\\'s rivers',by:'Ada',sky:6});HELION.Save.d.maps.push({...m,id:'adamap1'});HELION.lobby.set.mode='conquest'}"); await h.select_option('[data-ch=mode]','dominion'); await h.select_option('[data-ch=mode]','conquest'); await h.select_option('#mapsel','my:adamap1'); [await h.uncheck('#part-'+k) for k in ('gust','veil','flare')]; check('guests see the host\'s own map and what is switched off',await until(g1,"document.querySelector('.opts')?.innerText.includes('Ada\\'s rivers')&&document.querySelector('.opts').innerText.includes('no powers')")); await g1.click('[data-do=keepmap]'); check('and can keep a copy',await g1.evaluate("HELION.Save.d.maps[0]?.name")=="Ada's rivers"); await g1.click('[data-do=ready]'); await g2.click('[data-do=ready]'); await asyncio.sleep(.5); check('start waits for everyone',await h.is_disabled('[data-do=start]')); await g3.click('[data-do=ready]'); await until(h,"!document.querySelector('[data-do=start]').disabled"); await h.click('[data-do=start]')
            G=[g1,g2,g3]; ok=[await until(g,"HELION.match&&HELION.match.sim.tick>90",40000) for g in G]; check('match runs on all four',all(ok)); check('on the host\'s map, without powers',await g2.evaluate("HELION.match.map.name==='Ada\\'s rivers'&&HELION.match.sim.full===0&&document.getElementById('powers').hidden"))
            async def play(pg): await pg.evaluate("""()=>{const m=HELION.match,s=m.sim,mine=s.suns.filter(x=>x.owner===m.me);const t=s.suns.filter(x=>x.owner!==m.me&&!x.gone);if(mine.length&&t.length)m.order('go',mine.map(x=>x.i),t[Math.floor(Math.random()*t.length)].i,1)}"""); await asyncio.sleep(.25)
            async def turn(pg): return await pg.evaluate("""()=>{const m=HELION.match,s=m.sim,ids=[];for(let i=0;i<s.n;i++)if(s.own[i]===m.me&&s.tgt[i]>=0&&i%2)ids.push(s.id[i]);const t=s.suns.filter(x=>!x.gone&&x.kind===0);if(ids.length)m.order('move',HELION.pack(ids),t[Math.floor(Math.random()*t.length)].i);return ids.length}""")   # half of what is flying changes its mind
            turned=[0,0,0,0]
            for _ in range(16):
                for g in [h]+G: await play(g)
                for k,g in enumerate([h]+G): turned[k]+=await turn(g)
                await asyncio.sleep(1)
            check(f'all four turned flocks around in flight {turned}',all(turned))
            async def same(pgs):  # compare checksums at the same tick
                await h.evaluate("()=>{const L=window.__h={};const m=HELION.match,o=m.sim.step;m.sim.step=function(c){o.call(this,c);L[this.tick]=this.hash()}}")
                for g in pgs: await g.evaluate("()=>{const L=window.__h={};const m=HELION.match,o=m.sim.step;m.sim.step=function(c){o.call(this,c);L[this.tick]=this.hash()}}")
                await asyncio.sleep(5); a=await h.evaluate("__h"); r=[]
                for g in pgs:
                    c=await g.evaluate("__h"); k=[t for t in c if t in a]; r.append(len(k)>20 and all(a[t]==c[t] for t in k))
                return r
            check('all four copies are identical',all(await same(G))); check('orders from guests arrive',await h.evaluate("HELION.match.sim.pl.slice(1).every(p=>p.lost>0||p.suns>1)")); check('no resync was needed',await g1.evaluate("HELION.match.resyncs")==0)
            t=await h.evaluate("HELION.match.sim.tick"); lag=t-await g1.evaluate("HELION.match.sim.tick"); print('     guest is',lag,'ticks behind the host')
            await h.screenshot(path='/tmp/mp_host.png'); await g2.screenshot(path='/tmp/mp_g2.png')
            # g2 drops out for good, g1 loses the connection and comes back by itself
            await g2.close(); check('a bot takes over for a player who leaves',await until(h,"HELION.match.bots.size===1",20000))
            await g1.evaluate("HELION.room.onclose()"); check('a dropped player gets back in',await until(h,"HELION.lobby.seats[1]&&!HELION.lobby.seats[1].away&&HELION.match.bots.size>=1",25000) and await until(g1,"HELION.room&&HELION.match.role==='client'&&HELION.match.sim.tick>300",20000)); await asyncio.sleep(3)
            check('and their copy is identical again',all(await same([g1])))
            await h.evaluate("HELION.lobby&&document.querySelector('#pause').click()"); await h.click('[data-do=leave]'); check('host leaves: guests play on with bots',await until(g3,"HELION.match&&HELION.match.role==='solo'",15000)); k=await g3.evaluate("HELION.match.sim.tick"); await asyncio.sleep(1.5); check('and their match keeps running',await g3.evaluate("HELION.match.sim.tick")>k)
            await b.close()
    finally: srv.kill()
    sys.exit(1 if bad else 0)
asyncio.run(main())
