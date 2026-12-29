// Bots travel: a player-side bot plays whole journeys, taking boons at random. Shows how far each skill gets.
const { Sim, Voyage, Bots, TPS } = require('./load'); const N = +process.argv[2] || 6;
for (const skill of [1, 2, 3]) {
  const far = [], kinds = {}; let secs = 0, games = 0, un = 0;
  for (let j = 0; j < N; j++) {
    const run = Voyage.fresh();
    while (run.lanterns > 0 && run.stop <= 40) {
      const offers = Voyage.offers(run), o = offers[Math.floor(Math.random() * offers.length)], g = Voyage.sky(run, o);
      for (const s of g.map.suns) if (!isFinite(s.orb ? s.orb.x : s.x + s.y)) throw new Error('bad sun ' + JSON.stringify(o));
      const s = new Sim(JSON.parse(JSON.stringify(g.map)), g.seats, { seed: 1 + Math.random() * 1e9, ...g.cfg }), bots = g.seats.map((q, i) => i === 0 ? new Bots.Bot(0, skill) : q.bot ? new Bots.Bot(i, q.level) : null); let q = [];
      while (s.over < 0 && s.tick < 14 * 60 * TPS) { s.step(q); q = []; for (const b of bots) if (b) q.push(...b.think(s)); }
      const win = s.over === 0, k = kinds[o.goal + ' ' + o.hazard] = kinds[o.goal + ' ' + o.hazard] || [0, 0]; k[1]++; secs += s.tick / TPS; games++; if (s.over < 0) un++;
      if (win) { k[0]++; const h = Voyage.hand(run, o.boons); Voyage.take(run, h.length ? h[Math.floor(Math.random() * h.length)].id : 'lantern'); } else { run.lanterns--; run.tries++; }
    }
    far.push(run.stop);
  }
  console.log('skill', skill, 'reached stop', far.sort((a, b) => a - b).join(' '), ' avg match', Math.round(secs / games) + 's', 'unfinished', un, '/', games);
  if (skill === 2) console.log(Object.entries(kinds).map(([k, v]) => k + ' ' + v.join('/')).sort().join('; '));
}
