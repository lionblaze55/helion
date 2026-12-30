"""The map editor with a real pointer, files in and out, and the same files in the browser and in the app.
The app is played by a stand-in for its bridge (window.Native) that behaves like MainActivity.kt."""
import asyncio, json, os, sys, tempfile
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']; OUT=os.environ.get('SHOTS')
APP="""window.__files={};window.Native={load:()=>localStorage.app||'',save:t=>{localStorage.app=t},hz:()=>60,buzz(){},exit(){},lanStart:()=>'{}',scanStart(){},scanStop(){},copy:t=>{window.__clip=t},share:t=>{window.__shared=t},
saveFile:(n,t)=>{window.__files[n]=t;setTimeout(()=>HELION_native('saved','','ok'),20)},openFile:()=>setTimeout(()=>HELION_native('file','x.json',window.__pick),20),updateCheck:m=>{window.__asked=m},updateGet:()=>{window.__got=1}};"""
bad=0
def check(n,c):
    global bad; print(('ok   ' if c else 'FAIL ')+n,flush=True); bad+=0 if c else 1
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch_persistent_context(tempfile.mkdtemp(),executable_path='/usr/bin/google-chrome',args=ARGS,viewport={'width':800,'height':360},accept_downloads=True); g=b.pages[0]; g.on('pageerror',lambda e:check('script error: '+str(e),False)); ev=g.evaluate; m=g.mouse
        await g.add_init_script("if(!localStorage.helion)localStorage.helion=JSON.stringify({quality:'.6',name:'Ada'})"); await g.goto('file://'+ROOT+'/dist/index.html'); await asyncio.sleep(1)
        M=lambda: ev("HELION.editor.state.map"); at=lambda x,y: ev("([x,y])=>{const p=HELION.Gfx.toScreen(x,y);return [p.x,p.y]}",[x,y])
        async def tap(x,y): await m.click(*(await at(x,y))); await asyncio.sleep(.12)
        async def drag(a,c):
            p0=await at(*a); p1=await at(*c); await m.move(*p0); await m.down()
            for k in range(1,9): await m.move(p0[0]+(p1[0]-p0[0])*k/8,p0[1]+(p1[1]-p0[1])*k/8)
            await m.up(); await asyncio.sleep(.12)
        tool=lambda t: g.click(f'#edtools [data-v={t}]'); shot=lambda n: g.screenshot(path=f'{OUT}/{n}.png') if OUT else asyncio.sleep(0)
        async def slide(k,v): await ev("([k,v])=>{const e=document.querySelector(`[data-r='${k}']`);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}",[k,v])
        # --- a new map, from nothing
        await g.click('[data-do=workshop]'); await g.click('[data-do=wnew]'); await g.click('[data-do=wblank]'); await asyncio.sleep(.8); S=lambda: ev("HELION.editor.state.sym"); own=lambda s: [q.get('o') for q in s]; pos=lambda s: sorted((q['x'],q['y']) for q in s)
        check('an empty map cannot be played, and says what to do','first sun' in await g.inner_text('#edmsg') and await g.is_disabled('#edplay')); await g.click('[data-do=edleave]'); check('and leaves nothing behind',await ev("HELION.Save.d.maps.length")==0); await g.click('[data-do=wnew]'); await g.click('[data-do=wblank]'); await asyncio.sleep(.6)
        await tap(200,160); s=(await M())['suns']; check('one tap gives two players a home',pos(s)==[(200,160),(1400,160)] and own(s)==[0,1] and not await g.is_disabled('#edplay'))
        async def mirror(k):
            if not k:
                if await S(): await g.click('#edsym')
            else: await g.click('#edkind'); await g.click(f'[data-e=sym][data-v="{k}"]')
            await asyncio.sleep(.1)
        before=await ev("JSON.stringify(HELION.editor.state.map)"); await mirror(''); await mirror('four'); await mirror('lr'); await mirror('four'); check('turning mirroring on or off changes nothing on the map',await ev("JSON.stringify(HELION.editor.state.map)")==before and await S()=='four')
        await mirror(''); await tool('sun'); await tap(200,740); s=(await M())['suns']; check('with it off, one tap is one sun',len(s)==3 and own(s)==[0,1,None]); await g.click('#edundo'); await mirror('four'); await tap(400,300); s=(await M())['suns']; check('with it on, a tap places the copies, and only of what is new',len(s)==6 and pos(s[2:])==[(400,300),(400,600),(1200,300),(1200,600)] and own(s)==[0,1]+[None]*4); await g.click('#edundo'); check('undo takes them back and leaves mirroring on',len((await M())['suns'])==2 and await S()=='four'); await g.click('#edredo'); await g.click('#edundo')
        # which players: any two to four
        await mirror('');
        for q,o in (((200,740),3),((1400,740),2)): await tool('sun'); await tap(*q); await g.click(f'[data-e=o][data-v="{o}"]')
        await tool('pick'); await tap(1400,160); await g.click('[data-e=o][data-v=""]'); s=(await M())['suns']; check('players 1, 3 and 4 will do',sorted(str(x) for x in own(s))==['0','2','3','None'] and not await g.is_disabled('#edplay') and await g.inner_text('#edmsg')==''); await tap(200,740); await g.click('[data-e=o][data-v=""]'); check('and so will 1 and 3',not await g.is_disabled('#edplay'))
        await g.click('#edas'); await shot('playas'); await g.click('[data-e=as][data-v="2"]'); await g.click('#edplay'); await asyncio.sleep(.6); q=await ev("()=>{const m=HELION.match;return [m.me,m.slots.map(s=>[s.name,s.color,!!s.bot]),m.sim.suns.map(s=>s.owner)]}"); check('you play the colour you chose',q[0]==1 and q[1][1][2] is False and q[1][0][2] is True and q[1][1][1]!=await ev("HELION.Save.d.color") and q[2].count(1)==1); col=q[1][1][1]
        await ev("()=>{const m=HELION.match,s=m.sim;for(let i=0;i<40;i++)m._hostTick()}"); await ev("()=>HELION.match.order('go',[HELION.match.sim.suns.findIndex(s=>s.owner===1)],1,1)"); await ev("()=>{for(let i=0;i<30;i++)HELION.match._hostTick()}"); check('and its birds follow your orders',await ev("()=>{const s=HELION.match.sim;let n=0;for(let i=0;i<s.n;i++)if(s.own[i]===1&&s.tgt[i]===1)n++;return n}")>5); await g.click('#toedit'); await asyncio.sleep(.4); check('the choice is kept',await ev("HELION.editor.state.as")==2)
        for _ in range(8):
            if len((await M())['suns'])==2 and own((await M())['suns'])==[0,1]: break
            await g.click('#edundo')
        # titans
        await tool('titan'); await tap(800,450); t=(await M())['suns'][-1]; check('a titan can be placed',t['titan']==80 and t['need']==80 and t.get('o') is None and 'Birds to light it' in await g.inner_text('#edpanel')); await g.click('[data-e=o][data-v="1"]'); check('held by a player it has more health',(await M())['suns'][-1]['titan']==200); await slide('titan',300); await slide('n',100); await g.click('[data-c=pulse]'); await slide('every',10); await slide('reach',500); await g.click('[data-e=a][data-v="2"]'); await shot('titan'); t=(await M())['suns'][-1]; check('and made your own',(t['titan'],t['o'],t['n'],t['pulse'],t['reach'],t['a'])==(300,1,100,10,500,2))
        await g.click('[data-e=o][data-v="2"]'); check('whoever has a titan needs an ordinary sun too','ordinary sun' in await g.inner_text('#edmsg') and await g.is_disabled('#edplay')); await g.click('[data-e=o][data-v="1"]'); await g.click('#edplay'); await asyncio.sleep(.6); check('it is a titan in the match',await ev("()=>{const t=HELION.match.sim.suns[2];return t.titan===300&&t.size===4&&t.every===10&&t.owner>=0}")); await g.click('#toedit'); await asyncio.sleep(.4); await tap(800,450) if not await ev("!!HELION.editor.state.sel") else None; await g.keyboard.press('Delete'); check('and can be deleted',len((await M())['suns'])==2)
        # back to four homes for what follows
        await mirror('four'); await tool('pick')
        for q in ((200,160),(1400,160)): await tap(*q); await g.keyboard.press('Delete')
        await tool('sun'); await tap(200,160); s=(await M())['suns']; check('four corners, four homes',len(s)==4 and sorted(own(s))==[0,1,2,3])
        await tool('sun'); await tool('sun'); check('the active tool stays on when tapped again',await ev('HELION.editor.state.tool')=='sun'); await tap(800,450); s=(await M())['suns']; check('a sun in the middle is not repeated',len(s)==5 and (s[4]['x'],s[4]['y'])==(800,450)); await tap(520,300); check('ordinary suns are nobody\'s',own((await M())['suns'][5:])==[None]*4); await tap(770,440); check('a tap right beside a sun means that sun',len((await M())['suns'])==9 and (await ev('HELION.editor.state.sel.i'))==4)
        await tool('pick'); await drag((200,160),(240,200)); s=(await M())['suns']; check('dragging one moves its copies',pos(s[:4])==[(240,200),(240,700),(1360,200),(1360,700)])
        await tap(240,200); check('the panel says so','3 mirror copies' in await g.inner_text('#edpanel')); await g.click('[data-e=z][data-v="3"]'); check('and they stay equal',all(q['z']==3 for q in (await M())['suns'][:4])); await g.click('[data-e=o][data-v="2"]'); check('giving one away leaves the others alone',own((await M())['suns'][:4])[1:]==[1,2,3] and (await M())['suns'][0]['o']==2); await g.click('[data-e=o][data-v="0"]')
        await g.click('[data-c=orb]'); s=(await M())['suns'][:4]; check('orbits are mirrored, and run the other way where flipped',sum(q['orb']['w']>0 for q in s)==2 and len({q['orb']['r'] for q in s})==1); await slide('ow',30); check('and keep up with changes',sorted(round(q['orb']['w'],3) for q in (await M())['suns'][:4])==[-.03,-.03,.03,.03]); await g.click('#edundo'); await g.click('#edundo')
        await tool('gate'); await drag((360,120),(700,780)); check('gates are mirrored too',len((await M()).get('gates',[]))==4 and await ev("HELION.editor.state.tool")=='pick'); await g.keyboard.press('Control+z'); check('undo takes them back',not (await M()).get('gates')); await g.click('#edredo'); check('redo brings them back',len((await M())['gates'])==4)
        await mirror('half'); await tool('cur'); await drag((520,450),(700,450)); c=(await M())['currents']; check('a current and its half turn',len(c)==2 and c[1]['x1']==1080 and c[1]['x2']==900)
        await mirror(''); await tool('ring'); await drag((800,450),(800,640)); await g.click('[data-e="gap+"]'); r=(await M())['reefs'][0]; check('a reef ring with a gap on it',abs(r['r']-190)<15 and len(r['gaps'])==1 and abs(((r['gaps'][0][0]-r['x'])**2+(r['gaps'][0][1]-r['y'])**2)**.5-r['r'])<3)
        await mirror('lr'); await tool('fig')
        for q in ((520,300),(240,200)): await tap(*q)
        await shot('join'); await g.click('[data-e=endfig]'); f=(await M())['figs']; check('joined suns are mirrored as well',len(f)==2 and all(len(q['s'])==2 for q in f)); await mirror('')
        await tool('storm'); await tap(800,100); await slide('storm',20); check('sliders set values',(await M())['suns'][-1]['storm']==20)
        await tool('comet'); await drag((100,450),(1500,450)); check('a comet',len((await M())['comets'])==1); n=len((await M())['suns']); await tool('pick'); await tap(520,300); await g.keyboard.press('Delete'); q=await M(); check('deleting a sun mends the constellations',len(q['suns'])==n-1 and len(q['figs'])==1 and max(q['figs'][0]['s'])<n-1)
        await tap(1080,300); await g.keyboard.press('Escape'); check('Esc lets go first, and only then leaves',await ev("HELION.screen==='editor'&&!HELION.editor.state.sel")); await g.click('[data-e=sky][data-v="5"]'); await g.fill('#edname','Crossed <b>wires'); await g.keyboard.press('Tab'); await asyncio.sleep(.7); await shot('editor'); check('nothing is in the way of playing it',not await g.is_disabled('#edplay') and await g.inner_text('#edmsg')=='')
        for word in ('Goal','Rivals','Events','flocks','Darkness'): 
            if word.lower() in (await g.inner_text('.edit')).lower(): check('no trace of '+word,False)
        await g.click('#edplay'); await asyncio.sleep(.8); check('trying it starts a match for four',await ev("HELION.match.sim.np")==4 and await ev("HELION.match.sim.suns.filter(s=>s.owner>=0).length")==4); await ev("()=>{for(let i=0;i<3000&&HELION.match.sim.over<0;i++)HELION.match._hostTick()}"); await asyncio.sleep(.1)
        await (g.click('#toedit') if await g.is_visible('#toedit') else g.click('[data-do=edback]')); await asyncio.sleep(.5); check('one tap leads back to the editor',await ev("HELION.screen")=='editor' and len((await M())['suns'])==n-1)
        left=await S(); await g.click('[data-do=edleave]'); await asyncio.sleep(.3); check('it is in the library',await g.locator('.card').count()==1); await shot('workshop')
        await g.click('[data-do=wnew]'); await g.click('[data-do=wseats][data-v="4"]'); await g.click('[data-do=wfrom][data-k=compass]'); await asyncio.sleep(.5); check('mirroring stays as it was left',await S()==left and (await M())['name']=='My Compass'); await g.click('[data-do=edleave]'); await g.locator('.card').first.click(); await g.click('[data-do=wdel]'); await g.click('[data-do=wdel]')
        # --- out to a file, away, and back in
        await g.click('.card'); await g.click('[data-do=wexport]')
        async with g.expect_download() as d: await g.click('[data-do=xsave]')
        path=os.path.join(tempfile.mkdtemp(),(await d.value).suggested_filename); await (await d.value).save_as(path); text=open(path).read(); check('the file has a sensible name: '+os.path.basename(path),path.endswith('.map.json') and '<' not in text)
        await g.click('[data-do=xdone]'); await g.click('[data-do=wdel]'); await g.click('[data-do=wdel]'); await asyncio.sleep(.2); check('deleting asks first, then deletes',await g.locator('.card').count()==0)
        await g.click('[data-do=import]')
        async with g.expect_file_chooser() as fc: await g.click('[data-do=ifile]')
        await (await fc.value).set_files(path); await g.click('[data-do=iok]'); await asyncio.sleep(.3); again=await ev("HELION.Files.pack('map',HELION.Save.d.maps[0])"); check('importing gives back exactly the same map',again==text)
        await g.click('[data-do=workshop]'); await g.click('[data-do=import]'); await g.fill('#itext','not a map'); await g.click('[data-do=ipaste]'); check('a wrong file is refused in plain words','not a Helion file' in await g.inner_text('#imsg')); await g.click('[data-do=idone]')
        # --- in a lobby
        await g.click('.back'); await g.click('[data-do=custom]'); await g.select_option('#mapsel',label='Crossed bwires'); await asyncio.sleep(.2); check('own maps can be chosen for a match',(await ev("HELION.lobby.set.custom.name"))=='Crossed bwires'); await g.click('[data-do=start]'); await asyncio.sleep(.5); check('and played',await ev("HELION.match.map.name")=='Crossed bwires' and await ev("HELION.match.map.sky")==5); await g.click('#pause'); await g.click('.panel [data-do=home]')
        # --- from the library into a match
        await g.click('[data-do=workshop]'); await g.click('.card'); await g.click('[data-do=wplay]'); check('Play opens a custom match with the map chosen',await ev("HELION.screen")=='lobby' and await ev("HELION.lobby.set.custom.name")=='Crossed bwires' and not await g.is_disabled('[data-do=start]')); n=await g.locator('[data-do=place]').count(); await g.click('[data-do=place][data-v="1"]'); await g.click('[data-do=start]'); await asyncio.sleep(.6); check(f'and you can choose your place on it (of {n})',n>1 and await ev("()=>{const m=HELION.match,s=HELION.Save.d.maps.find(x=>x.name==='Crossed bwires'),h=s.suns.findIndex(q=>q.o===HELION.Files.homes(s)[1]);return m.me===0&&m.sim.suns[h].owner===0}")); await g.click('#pause'); await g.locator('.modal [data-do=home], .modal [data-do=tolobby], .modal [data-do=workshop]').last.click(); await asyncio.sleep(.3); await ev("HELION.show('home')")
        # --- scenarios from 3.0 and 3.1
        old=json.dumps({'helion':'scenario','v':1,'data':{'name':'Old one','by':'Ada','brief':'x','goal':{'k':'take','suns':[1]},'bots':[{'level':1,'team':1}],'script':[{'when':{'k':'beat','n':3},'do':{'k':'win'}}],'map':{'w':1600,'h':900,'suns':[{'x':200,'y':450,'z':2,'o':0,'n':20},{'x':1400,'y':450,'z':3,'o':1,'n':9,'titan':300,'pulse':12}],'figs':[],'fog':True,'still':True,'waves':{'from':[[0,0]],'n':9}}}})
        await g.click('[data-do=workshop]'); await g.click('[data-do=import]'); await g.fill('#itext',old); await g.click('[data-do=ipaste]'); await g.click('[data-do=iok]'); q=await ev("HELION.Save.d.maps[HELION.Save.d.maps.length-1]"); check('a scenario file opens as an ordinary map',q['name']=='Old one' and q['by']=='Ada' and len(q['suns'])==2 and not {'fog','still','waves','goal','script'}&set(q) and q['suns'][1]['titan']==300); await g.click('[data-do=wdel]'); await g.click('[data-do=wdel]')
        # --- everything over to the app, and back
        await ev("()=>{const d=HELION.Save.d;d.done={'first-light':5};d.bonus=3;d.color=3;d.music=.25;d.select='circle';HELION.Save.put();HELION.show('settings')}"); await shot('settings'); await g.click('[data-do=export2]')
        async with g.expect_download() as d: await g.click('[data-do=xsave]')
        path=os.path.join(tempfile.mkdtemp(),'all.json'); await (await d.value).save_as(path); text=open(path).read(); check('a backup leaves out the secret used to rejoin games','token' not in text)
        c=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); a=await c.new_page(viewport={'width':800,'height':360}); a.on('pageerror',lambda e:check('script error in the app: '+str(e),False)); await a.add_init_script(APP); await a.goto('file://'+ROOT+'/dist/index.html'); await asyncio.sleep(1)
        await a.evaluate("t=>{window.__pick=t;HELION.Save.d.done={'fork':1};HELION.show('settings')}",text); check('the app offers updates',await a.locator('[data-do=updcheck]').count()==1); await a.click('[data-do=import]'); await a.click('[data-do=ifile]'); await a.wait_for_selector('[data-do=iok]'); await a.click('[data-do=iok]'); await asyncio.sleep(.2)
        q=await a.evaluate("HELION.Save.d"); check('the app takes in settings, medals and maps',q['color']==3 and q['music']==.25 and q['select']=='circle' and q['done']=={'fork':1,'first-light':5} and len(q['maps'])==1 and 'scenarios' not in q)
        await a.click('[data-do=import]'); await a.click('[data-do=ifile]'); await a.wait_for_selector('[data-do=iok]'); await a.click('[data-do=iok]'); check('importing twice adds nothing twice',await a.evaluate("HELION.Save.d.maps.length")==1)
        await a.click('[data-do=export2]'); await a.click('[data-do=xsave]'); await asyncio.sleep(.2); back=await a.evaluate("Object.values(__files)[0]"); x,y=json.loads(text)['data'],json.loads(back)['data']; check('and its own backup says the same',x['maps']==y['maps'] and 'scenarios' not in x and x['settings']==y['settings'] and 'Saved' in await a.inner_text('#xmsg'))
        await a.click('[data-do=xcopy]'); await asyncio.sleep(.1); check('text copies through the app',(await a.evaluate("window.__clip"))==back)
        # --- the update popup
        await a.evaluate("()=>{HELION.show('home');HELION_native('upd','found',JSON.stringify({version:'9.9.9',notes:'• Better <i>things</i>',size:9e6}))}"); await asyncio.sleep(.2); check('a new version is offered with its notes','9.9.9' in await a.inner_text('.panel') and '<i>' in await a.inner_text('.notes')); await a.click('[data-do=updget]'); await a.evaluate("HELION_native('upd','progress','{\"percent\":40}')"); check('the download shows how far it is',await a.evaluate("window.__got")==1 and '40%' in await a.inner_text('#ustatus'))
        await a.evaluate("HELION_native('upd','error','{}')"); await a.click('[data-do=updnever]'); check('and it can be turned off',await a.evaluate("HELION.Save.d.updates")==False)
        await c.close(); await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
