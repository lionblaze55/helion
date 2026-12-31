// Four devices on a bad network: every copy must end up identical, and a broken or late one must recover.
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = ['sim', 'maps', 'campaign', 'voyage', 'bots', 'match'].map(f => fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8')).join('\n');
const { Match, Lobby, Maps, Sim } = vm.runInThisContext('(()=>{' + src + ';return {Match,Lobby,Maps,Sim}})()');
let bad = 0; const check = (n, c) => { console.log((c ? 'ok   ' : 'FAIL ') + n); if (!c) bad++; };
for (const id of Maps.VERSUS.map(v => v.id)) {
  const L = new Lobby({ name: 'H', color: 0, wing: 0 }); L.addPerson('a', { name: 'A' }); L.addPerson('b', { name: 'B' }); L.addBot(3); L.set.map = id;
  const S = L.start(), wire = { a: [], b: [] }, clients = {}; let now = 0;
  const copy = o => JSON.parse(JSON.stringify(o));
  const host = new Match({ role: 'host', me: 0, ...copy(S), link: { send(i, o) { if (wire[i]) wire[i].push([now + 40 + Math.random() * 160, JSON.stringify(o)]); }, all(o) { this.send('a', o); this.send('b', o); } } });
  for (const [k, i] of [['a', 1], ['b', 2]]) clients[k] = new Match({ role: 'client', me: i, ...copy(S), link: { send(o) { if (o.k === 'o') setTimeout(() => 0, 0), host.orderFrom(i, o.o); if (o.k === 'copy?') host.wantCopy.add(k); } } });
  let broke = false;
  for (let f = 0; f < 60 * 150; f++) {
    now += 1000 / 60; host.update(1 / 60);
    for (const k in clients) {
      const c = clients[k]; let q = wire[k]; while (q.length && q[0][0] <= now) c.hear(JSON.parse(q.shift()[1]));
      if (!(k === 'b' && f % 1500 > 1300)) c.update(1 / 60);           // b's phone freezes for 3 s now and then
      if (f % 97 === 0) { const s = c.sim.suns, mine = s.filter(x => x.owner === c.me); if (mine.length) c.order('go', [mine[f % mine.length].i], f % s.length, .7); }
      if (f % 61 === 0) { const s = c.sim, ids = []; for (let i = 0; i < s.n; i++) if (s.own[i] === c.me && s.tgt[i] >= 0 && i % 3) ids.push(s.id[i]); if (ids.length) c.order('move', Sim.pack(ids), f % s.suns.length); }
    }
    if (f === 3000) { const c = clients.a.sim; for (let i = 0; i < c.n; i++) c.x[i] += 5; broke = true; }          // knock one copy out of step on purpose. All birds: a single one may die before the next checksum
  }
  for (const k in clients) { for (let i = 0; i < 400; i++) { now += 50; while (wire[k].length && wire[k][0][0] <= now) clients[k].hear(JSON.parse(wire[k].shift()[1])); clients[k].update(1 / 30); } }
  const h = host.sim, same = k => clients[k].turn === host.turn || clients[k].sim.tick >= h.tick - 3;
  // bring the host to a turn boundary and compare the full state
  for (const k in clients) { const c = clients[k]; while (c.sim.tick < h.tick && c._clientTick()); }
  check(`${id}: a matches host (copies asked ${clients.a.resyncs})`, clients.a.sim.tick === h.tick && clients.a.sim.hash() === h.hash() && clients.a.resyncs >= 1 && clients.a.resyncs < 4);
  check(`${id}: b matches host (copies asked ${clients.b.resyncs})`, clients.b.sim.tick === h.tick && clients.b.sim.hash() === h.hash() && clients.b.resyncs === 0);
}
{ const L = new Lobby({ name: 'H', color: 0, wing: 0 }); check('alone cannot start', !!L.problem()); L.addBot(0); check('1 person + 1 bot can start', !L.problem()); L.addBot(1); L.addBot(2); check('full at 4', L.addBot(1) === -1); const i = L.addPerson('x', { name: 'Zed<b>', color: 0 }); check('friend replaces a bot', i === 3 && L.count() === 4); check('names are cleaned', L.seats[3].name === 'Zedb'); check('colours are unique', new Set(L.seats.map(s => s.color)).size === 4); check('waits for ready', /Zedb/.test(L.problem())); }
process.exit(bad ? 1 : 0);
