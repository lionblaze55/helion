// 10,000 birds: how long a tick takes, how big a full copy is, and whether a copy carries on identically.
const { Sim, Maps, Bots, KIND } = require('./load');
const now = () => Number(process.hrtime.bigint()) / 1e6; let bad = 0;
function fill(id) {
  const s = new Sim(Maps.make(id, 4, 3), [{}, {}, {}, {}], { seed: 4 }), cx = s.map.w / 2, cy = s.map.h / 2;
  s.suns.forEach(q => { if (q.kind === KIND.SUN) { q.owner = q.x < cx ? (q.y < cy ? 0 : 3) : (q.y < cy ? 1 : 2); q.level = q.size; q.hp = 60; } });
  for (let p = 0; p < 4; p++) { const m = s.suns.filter(q => q.owner === p); for (let k = 0; k < s.cap; k++) s._spawn(m[k % m.length].i, p); } s._recount(); return s;
}
function run(name, s, n, each) { const t = []; for (let i = 0; i < n; i++) { const q = each ? each(i) : null, a = now(); s.step(q); t.push(now() - a); } t.sort((a, b) => a - b); console.log(name.padEnd(30), 'birds left', String(s.n).padStart(5), ' median', t[n >> 1].toFixed(1), 'ms  95%', t[Math.floor(n * .95)].toFixed(1), 'ms  worst', t[n - 1].toFixed(1), 'ms'); return t[Math.floor(n * .95)]; }
let s = fill('atlas'); console.log('birds', s.n); run('at rest', s, 200);
const from = p => s.suns.filter(q => q.owner === p).map(q => q.i), foe = p => from((p + 1) % 4);
run('everyone attacks a neighbour', s, 400, i => i ? null : [0, 1, 2, 3].map(p => [p, 'go', from(p), foe(p)[0], 1]));
s = fill('atlas'); s.step([0, 1, 2, 3].map(p => [p, 'go', from(p), s.suns.length - 1, 1])); run('all meet in the middle', s, 400);
s = fill('rivers'); for (let i = 0; i < 50; i++) s.step(); const a = JSON.stringify(s.save()); console.log('full copy', Math.round(a.length / 1024), 'KB for', s.n, 'birds');
const c = new Sim(Maps.make('rivers', 4, 3), [{}, {}, {}, {}], { seed: 4 }); c.load(JSON.parse(a)); for (let i = 0; i < 300; i++) { const o = i % 40 ? null : [[i / 40 % 4, 'go', from(i / 40 % 4), i % 5, .6]]; s.step(o); c.step(o); }
const ok = s.hash() === c.hash() && s.n === c.n; console.log((ok ? 'ok   ' : 'FAIL ') + 'the copy is still identical 300 ticks later'); process.exit(ok ? 0 : 1);
