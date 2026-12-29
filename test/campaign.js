// A bot of the given skill plays you in every level. Usage: node test/campaign.js [matches] [skill] [only this id]
const { Sim, Campaign, Bots, TPS, RULES } = require('./load'); const N = +process.argv[2] || 6, skill = process.argv[3] == null ? 2 : +process.argv[3], only = process.argv[4]; let bad = 0;
function play(l) {
  const seats = Campaign.seats(l), s = new Sim(JSON.parse(JSON.stringify(l.map)), seats, { seed: 1 + Math.random() * 1e9, goal: l.goal }), bots = seats.map((q, i) => i === 0 ? new Bots.Bot(0, skill) : q.bot ? new Bots.Bot(i, q.level) : null); let q = [], peak = 0;
  while (s.over < 0 && s.tick < 14 * 60 * TPS) { s.step(q); q = []; for (const b of bots) if (b) q.push(...b.think(s)); peak = Math.max(peak, s.n); if (s.n && !isFinite(s.x[0] + s.y[0])) throw new Error('NaN ' + l.id); }
  return { win: s.over === s.team[0], none: s.over < 0, sec: s.tick / TPS, peak };
}
for (const l of Campaign.LEVELS) {
  if (only && l.id !== only) continue;
  const S = l.map.suns, G = l.map.gates || [], out = [];     // layout checks: nothing overlaps or hangs off the map
  S.forEach((a, i) => { if (a.orb) return; const ra = a.titan ? 62 : a.storm ? 24 : RULES.radius[a.z]; if (a.x < 60 || a.y < 60 || a.x > l.map.w - 60 || a.y > l.map.h - 60) out.push(`sun ${i} near edge`); S.forEach((b, j) => { if (j <= i || b.orb) return; const rb = b.titan ? 62 : b.storm ? 24 : RULES.radius[b.z], d = Math.hypot(a.x - b.x, a.y - b.y); if (d < ra + rb + 62) out.push(`suns ${i},${j} ${Math.round(d)} apart`); }); });
  for (const g of G) for (const e of [0, 2]) S.forEach((a, i) => { if (!a.orb && Math.hypot(a.x - g[e], a.y - g[e + 1]) < RULES.radius[a.z || 4] + 45) out.push(`gate at ${g[e]},${g[e + 1]} touches sun ${i}`); });
  for (const f of l.map.figs) if (f.s.some(i => !S[i] || S[i].storm)) out.push('figure ' + f.n + ' broken'); if (l.goal && l.goal.suns && l.goal.suns.some(i => !S[i])) out.push('goal broken');
  const r = Array.from({ length: N }, () => play(l)), w = r.filter(x => x.win); if (out.length) bad++;
  console.log(`${l.chap} / ${l.name}`.padEnd(34), `won ${w.length}/${N}`, r.some(x => x.none) ? 'unfinished ' + r.filter(x => x.none).length : '', 'avg win', Math.round(w.reduce((a, x) => a + x.sec, 0) / (w.length || 1)) + 's', 'par', l.par, 'peak', Math.max(...r.map(x => x.peak)), out.join('; '));
}
process.exit(bad ? 1 : 0);
