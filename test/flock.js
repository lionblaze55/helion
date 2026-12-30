// Orders for exact birds: any group, circling or in flight, can be sent and turned around, and every copy agrees.
const { Sim, Maps } = require('./load.js'); let bad = 0; const ok = (n, c) => { console.log((c ? 'ok   ' : 'FAIL ') + n); if (!c) bad++; };
const trip = ids => { const s = Sim.unpack(Sim.pack(ids)); return s && s.size === new Set(ids).size && ids.every(i => s.has(i)); };
ok('lists of birds survive packing', trip([1]) && trip([5, 3, 900, 31, 32, 33, 1024, 2000000000]) && trip(Array.from({ length: 5000 }, (_, i) => i * 3 + 7)));
ok('a full flock is a short message: ' + Sim.pack(Array.from({ length: 5000 }, (_, i) => i * 4 + 9000)).length + ' letters', Sim.pack(Array.from({ length: 5000 }, (_, i) => i * 4 + 9000)).length < 8000);
ok('nonsense is refused', [null, '', 5, '!!', [], 'g'.repeat(9), 'A'.repeat(20001)].every(x => Sim.unpack(x) === null));
const map = { name: 'x', w: 1600, h: 900, suns: [{ x: 200, y: 450, z: 3, o: 0, n: 30 }, { x: 800, y: 150, z: 2 }, { x: 800, y: 750, z: 2 }, { x: 1400, y: 450, z: 3, o: 1, n: 5 }], figs: [], still: true };
const make = (m = map) => new Sim(JSON.parse(JSON.stringify(m)), [{}, {}], { seed: 4 }), run = (s, n) => { for (let i = 0; i < n; i++) s.step(); }, at = (s, p, t) => { let c = 0; for (let i = 0; i < s.n; i++) if (s.own[i] === p && s.tgt[i] === t) c++; return c; }, ids = (s, f) => { const o = []; for (let i = 0; i < s.n; i++) if (f(i)) o.push(s.id[i]); return o; };
const s = make(); run(s, 60); const some = ids(s, i => s.own[i] === 0 && s.y[i] < 450), n = some.length; s.step([[0, 'move', Sim.pack(some), 1]]);
ok(`only the ones picked go (${n} of 60)`, n > 10 && n < 50 && at(s, 0, 1) === n && s.count(0, 0) === 60 - n);
run(s, 60); const front = ids(s, i => s.tgt[i] === 1 && s.x[i] > 400), k = front.length; s.step([[0, 'move', Sim.pack(front), 2]]); ok(`a part of a flock in flight turns around (${k} of ${n})`, k > 0 && at(s, 0, 2) === k && at(s, 0, 1) === n - k);
const all = ids(s, i => s.own[i] === 0 && s.tgt[i] >= 0); s.step([[0, 'move', Sim.pack(all), 0]]); run(s, 400); ok('and all of them can be called home', s.count(0, 0) === 60 && s.suns[1].claim === 0);
const theirs = ids(s, i => s.own[i] === 1); s.step([[0, 'move', Sim.pack(theirs), 0]]); ok('nobody can move a rival\'s birds', at(s, 1, 0) === 0);
{ const q = make({ ...map, suns: [{ x: 200, y: 450, z: 3, o: 0, n: 30 }, { x: 800, y: 450, z: 3, o: 0, n: 20, titan: 150 }, { x: 1400, y: 450, z: 1, o: 1, n: 5 }] }); q.step([[0, 'move', Sim.pack(ids(q, i => q.own[i] === 0)), 2]]); ok('a titan\'s guard stays', q.count(1, 0) === 40 && at(q, 0, 2) === 60); }
{ const q = make(); run(q, 90); q.step([[0, 'up', 0, 1]]); const feed = ids(q, i => q.feed[i]); q.step([[0, 'move', Sim.pack(feed), 1]]); ok('birds paying for a sun are left to it', feed.length > 0 && at(q, 0, 1) === 0); }
// four copies, one of them fed from a full copy halfway, all given the same wild orders
{ const M = Maps.make('gates', 4, 2), mk = () => new Sim(JSON.parse(JSON.stringify(M)), [{}, {}, {}, {}], { seed: 9 }), a = mk(), b = mk(); let c = mk(), same = true, sent = 0;
  for (let t = 0; t < 6000; t++) { let o = null; if (t % 17 === 0) { const p = t / 17 % 4 | 0, x = 200 + t * 37 % 1200, y = 100 + t * 53 % 700, g = ids(a, i => a.own[i] === p && Math.hypot(a.x[i] - x, a.y[i] - y) < 320); if (g.length) { o = [[p, 'move', Sim.pack(g), t * 7 % a.suns.length]]; sent++; } } a.step(o); b.step(o); if (t === 3000) { c = mk(); c.load(JSON.parse(JSON.stringify(a.save()))); } else if (t > 3000) c.step(o); if (t % 100 === 0) same = same && a.hash() === b.hash() && (t < 3000 || a.hash() === c.hash()); }
  ok(`copies stay identical through ${sent} such orders`, same && sent > 60); }
process.exit(bad ? 1 : 0);
