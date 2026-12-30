// Matches with parts of the game switched off: nobody gets them, bots included, and every copy agrees.
const { Sim, Maps, Bots } = require('./load.js'); let bad = 0; const ok = (n, c) => { console.log((c ? 'ok   ' : 'FAIL ') + n); if (!c) bad++; };
function play(cfg, beats = 260) {
  const map = Maps.make('compass', 4, 1), make = () => new Sim(JSON.parse(JSON.stringify(map)), [{}, {}, {}, {}], { seed: 11, ...cfg }), a = make(), b = make(), bots = [0, 1, 2, 3].map(i => new Bots.Bot(i, 3)); let q = []; const seen = new Set(); let twin = true, top = 0;
  for (let t = 0; t < beats * 24 && a.over < 0; t++) { a.step(q); b.step(q); for (const e of a.ev) seen.add(e[0]); q = []; for (const x of bots) q.push(...x.think(a)); if (t % 200 === 0) twin = twin && a.hash() === b.hash(); top = Math.max(top, ...a.pl.map(p => p.charge)); }
  return { seen, twin, top, a };
}
const all = play({}, 600); ok('normally everything happens', all.seen.has('figure') && all.seen.has('attuned') && ['flare', 'veil', 'gust'].some(k => all.seen.has(k)));
const f = play({ figures: false }); ok('no constellations', !f.seen.has('figure') && !f.a.figs.length && f.a.suns.every(s => !s.fig));
const p = play({ powers: false }); ok('no powers', !['flare', 'veil', 'gust', 'aim'].some(k => p.seen.has(k)) && p.top === 0); { const s = new Sim(Maps.make('compass', 2, 1), [{}, {}], { powers: false }); s.step([[0, 'gust'], [0, 'veil', 0], [0, 'flare', 5, 5]]); ok('and orders to use them are ignored', !s.pl[0].gust && !s.suns[0].shield && !s.flares.length); }
const t = play({ attune: false }); ok('no attuning', !t.seen.has('attuned') && t.a.suns.every(s => !s.att)); const r = new Sim(Maps.make('rivers', 2, 1), [{}, {}], { attune: false }); ok('not even on suns the map attunes', r.suns.every(s => !s.att));
const none = play({ figures: false, powers: false, attune: false }); ok('bots still play without any of it', none.a.pl.some(q => q.kills > 50) && none.seen.has('grown')); ok('all copies agree', all.twin && f.twin && p.twin && t.twin && none.twin);
process.exit(bad ? 1 : 0);
