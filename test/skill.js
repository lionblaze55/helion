// Higher bot skill should win more often on even maps.
const { Maps } = require('./load'), { play } = require('./balance');
const N = +process.argv[2] || 12;
for (const [a, b] of [[1, 0], [2, 1], [3, 2], [2,0]]) {
  let w = 0, l = 0, d = 0, sec = 0;
  for (let i = 0; i < N; i++) { const m = Maps.VERSUS[i % 8].make(2, i + 3), swap = i & 1; const r = play(m, swap ? [b, a] : [a, b]); sec += r.sec; if (r.win < 0) d++; else if ((r.win === 0) !== !!swap) w++; else l++; }
  console.log(`skill ${a} vs ${b}: ${w} won, ${l} lost, ${d} unfinished, avg ${Math.round(sec / N)}s`);
}
