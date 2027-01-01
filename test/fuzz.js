// Random and broken orders, thrown at every kind of match. Whatever arrives, birds and suns must stay possible, and a copy
// sent to another device must play on exactly the same.   node test/fuzz.js [seed] [seconds]
const L=require('./load'); const {Sim,RULES,BEAT,CROWD,Maps,Files,Campaign,Voyage,Bots,KIND}=L;
let bad=new Map(), runs=0, over=0; const fail=(k,x)=>{ if(!bad.has(k)) bad.set(k,{n:0,x}); bad.get(k).n++; };
const R=(()=>{let s=+process.argv[2]||1;return()=>{s=(s*48271)%2147483647;return s/2147483647}})(), I=n=>Math.floor(R()*n);
const junk=[null,undefined,NaN,-1,1e9,'x',[],{}, [1,2],'AAAA',1.5,[[]]];
let map0='';function check(s,tag){
  const c=new Int32Array(s.cnt.length),u=[0,0,0,0];
  for(let i=0;i<s.n;i++){ if(!isFinite(s.x[i]+s.y[i]+s.vx[i]+s.vy[i])) return fail('nan bird '+tag+' '+map0,[i,s.own[i],s.home[i],s.tgt[i],s.tick,s.x[i],s.vx[i]]); if(!s.hp[i]) fail('dead bird kept '+tag); u[s.own[i]]++; if(s.tgt[i]<0)c[s.home[i]*4+s.own[i]]++; if(s.home[i]<0||s.home[i]>=s.suns.length||s.tgt[i]>=s.suns.length) fail('bad sun number '+tag);
    if(Math.abs(s.x[i])>20000) fail('bird far away '+tag);}
  for(let k=0;k<c.length;k++) if(c[k]!==s.cnt[k]) { fail('count '+tag,[k,c[k],s.cnt[k]]); break; }
  for(const q of s.suns){ if(q.kind!==KIND.SUN) continue; const d=`o${q.owner} l${q.level} z${q.size} a${q.att} t${q.tier} titan${q.titan} need${q.need}`;
    if(q.owner<0&&q.level) fail('unlit with level '+tag,d); if(q.owner>=0&&!q.level) fail('lit without level '+tag,d); if(q.owner>=0&&!(q.hp>0)) fail('lit without health '+tag,d+' hp'+q.hp); if(q.hp>s.hpOf(q)+1e-9&&q.owner>=0) fail('too much health '+tag,d+' hp'+q.hp+'/'+s.hpOf(q));
    if(!(q.need>0)) fail('no need '+tag,d); if(q.tier&&!q.att) fail('tier without path '+tag,d); if(q.att&&!q.tier&&q.owner>=0) fail('path without tier '+tag,d); if(q.tier>3||q.level>4) fail('too high '+tag,d); if(q.owner<0&&(q.job||q.fall)) fail('job on unlit '+tag,d); if(!isFinite(q.acc+q.claim+q.hp)) fail('nan sun '+tag,d); if(q.claim>=q.need) fail('claim not taken '+tag,d);
    if(s.cfg.attune===false&&(q.att||q.tier)) fail('path in plain match '+tag,d); if(q.stream>=0&&q.owner<0) fail('stream from unlit '+tag,d); }
  for(const p of s.pl) if(!(p.charge>=0&&p.charge<=s.full)) fail('charge '+tag,p.charge);
}
function order(s){ const p=I(s.np),S=()=>R()<.05?junk[I(junk.length)]:I(s.suns.length+1)-0; switch(I(11)){
  case 0: case 1: return [p,'go',[S(),S()],S(),R()<.05?junk[I(junk.length)]:R()]; case 2: {const ids=[];for(let i=0;i<s.n;i++)if(R()<.2)ids.push(s.id[i]);return [p,'move',R()<.05?junk[I(junk.length)]:Sim.pack(ids),S()];}
  case 3: return [p,'stream',[S(),S()],R()<.3?-1:S()]; case 4: case 5: return [p,'up',S(),R()<.05?junk[I(junk.length)]:I(6)]; case 6: return [p,'stop',S()]; case 7: return [p,'collapse',S()]; case 8: return [p,'flare',R()<.05?junk[I(junk.length)]:I(1600),I(900)]; case 9: return [p,'veil',S()]; default: return R()<.1?[junk[I(junk.length)],junk[I(junk.length)],junk[I(junk.length)]]:[p,'gust']; } }
function play(map,pl,cfg,tag,ticks,bots){ runs++; let s,t; try{ s=new Sim(JSON.parse(JSON.stringify(map)),pl,cfg); t=null; const B=bots?pl.map((q,i)=>q.wild?null:new Bots.Bot(i,I(4))).filter(Boolean):[];
    for(let k=0;k<ticks;k++){ const o=[]; if(R()<.12) for(let j=0;j<1+I(3);j++) o.push(order(s)); for(const b of B) for(const x of b.think(s)){ if(x.some(v=>typeof v==='number'&&!isFinite(v))) fail('bot order nan '+tag,JSON.stringify(x)); o.push(x); }
      if(R()<.01&&cfg.powers!==false) for(const q of [s,t]) if(q) for(const p of q.pl) p.charge=q.full;
      s.step(o); if(t){ t.step(o); if(t.hash()!==s.hash()){ fail('copy drifts '+tag,s.tick); t=null; } } if(k%40===0) check(s,tag); if(k===Math.floor(ticks/2)){ t=new Sim(JSON.parse(JSON.stringify(map)),pl,cfg); t.load(JSON.parse(JSON.stringify(s.save()))); if(t.hash()!==s.hash()) fail('copy differs '+tag); }
      if(s.over>=0){ over++; for(let j=0;j<60;j++) s.step([order(s)]); check(s,tag+' after'); break; } }
  }catch(e){ fail('THROWS '+tag+': '+e.message,e.stack.split('\n').slice(1,4).join(' | ')); } }
const end=Date.now()+(+process.argv[3]||25)*1000, V=Maps.VERSUS.map(v=>v.id); const lv=Campaign.LEVELS;
while(Date.now()<end){ const n=2+I(3),cfg={seed:1+I(1e9),mode:R()<.3?'dominion':'conquest',figures:R()>.2,powers:R()>.2,gust:R()>.15,veil:R()>.15,flare:R()>.15,attune:R()>.25,cap:R()<.3?1000:5000}, bots=R()<.5; const teams=R()<.3, T=3000;
  const k=I(4); if(k<2){ const id=V[I(V.length)]; map0=id; play(Maps.make(id,n,I(1e6)),Array.from({length:n},(_,i)=>({team:teams?i%2:i})),cfg,'versus',T,bots); }
  else if(k===2){ const l=lv[I(lv.length)]; map0=l.id;play(l.map,Campaign.seats(l),{seed:cfg.seed,mode:'conquest',goal:l.goal},'campaign',T,bots); }
  else { const r=Voyage.fresh(); r.stop=1+I(14); for(const b of Voyage.BOONS) if(R()<.4) r.boons[b.id]=1+I(2); const O=Voyage.offers(r),o=O[I(O.length)],g=Voyage.sky(r,o); play(g.map,g.seats,{...g.cfg,seed:cfg.seed},'voyage '+o.goal,T,bots); } }
console.log(runs,'matches,',over,'decided'); for(const [k,v] of bad) console.log(String(v.n).padStart(6),k,'|',v.x==null?'':v.x); if(!bad.size) console.log('ok   nothing wrong'); process.exit(bad.size?1:0);
