"""LAN game through the app's own Kotlin server (LanServer.kt), run on this computer.
The host page gets a stand-in for the app's Native bridge; guests are plain browsers opening the address."""
import asyncio, os, subprocess, sys, urllib.request
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-web-security']
BRIDGE="""localStorage.helion=JSON.stringify({name:'Host',quality:'.6'});(()=>{let w,q=[];const put=m=>w&&w.readyState===1?w.send(m):q.push(m);
 window.Native={lanStart(){w=new WebSocket('ws://127.0.0.1:8790/play');w.onopen=()=>q.splice(0).forEach(m=>w.send(m));w.onmessage=e=>{const p=e.data.split('\\u0001');HELION_native(p[0],p[1],p[2]||'')};return JSON.stringify({ok:true,ip:'127.0.0.1'})},lanStop(){w&&w.close()},lanSend(i,t){put('send\\u0001'+i+'\\u0001'+t)},lanKick(i){put('kick\\u0001'+i)},lanInfo(){},scanStart(){setTimeout(()=>HELION_native('found','','{"ip":"192.168.1.23","name":"Sam","players":2}'),200)},scanStop(){},buzz(){},exit(){}}})()"""
bad=0
def check(n,c):
    global bad; print(('ok   ' if c else 'FAIL ')+n,flush=True); bad+=0 if c else 1
async def main():
    env=dict(os.environ,HELION_LAN_SECONDS='150',ANDROID_HOME=os.environ.get('ANDROID_HOME','/opt/sdk'))
    srv=subprocess.Popen([os.environ.get('GRADLE','/opt/gradle/bin/gradle'),'--no-daemon','-q','--offline',':app:testReleaseUnitTest','--rerun'],cwd=ROOT+'/android',env=env)
    for _ in range(150):
        try: urllib.request.build_opener(urllib.request.ProxyHandler({})).open('http://127.0.0.1:8787/',timeout=2).read(); break
        except Exception: await asyncio.sleep(1)
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
        async def page(url,init=''):
            c=await b.new_context(viewport={'width':480,'height':270}); g=await c.new_page(); g.on('pageerror',lambda e:check('script error: '+str(e),False))
            await g.add_init_script(init or "if(!localStorage.helion)localStorage.helion=JSON.stringify({name:'Guest',quality:'.6'})"); await g.goto(url); return g
        async def until(g,js,t=30000):
            try: await g.wait_for_function(js,timeout=t); return True
            except Exception: return False
        h=await page('file://'+ROOT+'/dist/index.html',BRIDGE); await h.click('[data-do=online]'); check('nearby games are listed',await until(h,"/Sam/.test(document.querySelector('#games')?.textContent||'')"))
        await h.click('[data-do=hostlan]'); check('LAN lobby opens and shows the address',await until(h,"/http:..127.0.0.1:8787/.test(document.querySelector('.code')?.textContent||'')"))
        G=[await page('http://127.0.0.1:8787/') for _ in range(2)]; check('browsers that open the address land in the lobby',all([await until(g,"HELION.screen==='lobby'") for g in G]))
        f=await page('file://'+ROOT+'/dist/index.html'); await f.click('[data-do=online]'); await f.fill('#ip','127.0.0.1'); await f.click('#lanform button'); check('typing the address works too',await until(f,"HELION.screen==='lobby'")); G.append(f)
        for g in G: await g.click('[data-do=ready]')
        await until(h,"!document.querySelector('[data-do=start]').disabled"); await h.click('[data-do=start]'); check('match runs on all four',all([await until(g,"HELION.match&&HELION.match.sim.tick>60",40000) for g in G]))
        for i in range(10):
            for g in [h]+G: await g.evaluate("()=>{const m=HELION.match,s=m.sim,a=s.suns.filter(x=>x.owner===m.me),t=s.suns.filter(x=>x.owner!==m.me);if(a.length)m.order('go',a.map(x=>x.i),t[Math.floor(Math.random()*t.length)].i,1)}")
            await asyncio.sleep(.8)
        hook="()=>{const L=window.__h={};const m=HELION.match,o=m.sim.step;m.sim.step=function(c){o.call(this,c);L[this.tick]=this.hash()}}"
        for g in [h]+G: await g.evaluate(hook)
        await asyncio.sleep(5); a=await h.evaluate("__h"); r=[]
        for g in G: c=await g.evaluate("__h"); k=[t for t in c if t in a]; r.append(len(k)>20 and all(a[t]==c[t] for t in k))
        check('all four copies are identical',all(r)); check('a full copy (long message) crosses the server intact',await G[0].evaluate("()=>{const m=HELION.match;m.sim.x[0]+=9;window.__r=m.resyncs;return true}") and await until(G[0],"HELION.match.resyncs>__r&&HELION.match.asked===0",15000))
        await G[1].close(); check('a bot takes over when someone leaves',await until(h,"HELION.match.bots.size===1",15000)); await b.close()
    srv.kill(); subprocess.run(['pkill','-P',str(srv.pid)]); sys.exit(1 if bad else 0)
asyncio.run(main())
