// Plays bot matches: checks nothing breaks, matches end, and sides are even.
const { Sim, Maps, Bots, BEAT, TPS } = require('./load');
function play(map, levels, cfg = {}, max = 15 * 60 * TPS) {
  const sim = new Sim(JSON.parse(JSON.stringify(map)), levels.map((_, i) => ({ team: cfg.teams ? cfg.teams[i] : i })), { seed: 1 + Math.random() * 1e9, ...cfg });
  const bots = levels.map((l, i) => new Bots.Bot(i, l)); let q = [], peak = 0, slow = 0;
  while (sim.over < 0 && sim.tick < max) {
    const t = process.hrtime.bigint(); sim.step(q); slow = Math.max(slow, Number(process.hrtime.bigint() - t) / 1e6);
    q = []; for (const b of bots) q.push(...b.think(sim)); peak = Math.max(peak, sim.n);
    if (sim.n && !isFinite(sim.x[0])) throw new Error('NaN');
  }
  return { win: sim.over, sec: Math.round(sim.tick / TPS), peak, slow, sim };
}
module.exports = { play };
if (require.main === module) {
  const what = '', N = +process.argv[2] || 8;
  if (what !== 'campaign') for (const v of Maps.VERSUS) for (const n of [2, 3, 4]) {
    const wins = Array(n).fill(0); let sec = 0, none = 0, peak = 0;
    for (let i = 0; i < N; i++) { const r = play(v.make(n, i * 77 + 5), Array(n).fill(2)); if (r.win < 0) none++; else wins[r.win]++; sec += r.sec; peak = Math.max(peak, r.peak); }
    console.log(v.name.padEnd(14), n + 'p', 'wins', wins.join('/'), 'unfinished', none, 'avg', Math.round(sec / N) + 's', 'peak', peak);
  }
}
