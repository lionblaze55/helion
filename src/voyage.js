/* voyage.js - Migration, the endless mode.
 *
 * Your flock crosses sky after sky. At each stop you choose one of three, win it, and pick a
 * boon that lasts for the rest of the journey. Rivals grow as you go, and every fifth stop is
 * a titan. You carry three lanterns; losing a sky puts one out.
 */
const Voyage = (() => {
  // Each boon can be taken up to `max` times. mod: what one of them adds (or multiplies, for x).
  const BOONS = [
    { id: 'nests', n: 'Warm nests', d: 'Your suns hatch 15% faster', max: 4, x: { rate: 1.15 } },
    { id: 'tail', n: 'Tailwind', d: 'Your flocks fly 15% faster', max: 3, x: { speed: 1.15 } },
    { id: 'thick', n: 'Thick feathers', d: 'One bird in six hatches able to take two hits', max: 4, a: { tough: 1 / 6 } },
    { id: 'thrift', n: 'Thrift', d: 'Upgrades cost 20% less', max: 3, x: { cost: .8 } },
    { id: 'spark', n: 'Bright spark', d: 'Powers charge 35% faster', max: 3, x: { charge: 1.35 } },
    { id: 'lens', n: 'Wide lens', d: 'Flares reach 25% further', max: 3, x: { flare: 1.25 } },
    { id: 'shroud', n: 'Long shroud', d: 'Veils last half as long again', max: 2, x: { veil: 1.5 } },
    { id: 'embers', n: 'Banked embers', d: 'Your suns mend twice as fast', max: 2, x: { mend: 2 } },
    { id: 'thorns', n: 'Sharper thorns', d: 'Wards reach further and hit more birds', max: 3, a: { ward: 1 } },
    { id: 'friends', n: 'Fair-weather friends', d: 'One in twelve birds you beat joins you', max: 3, a: { recruit: 1 / 12 } },
    { id: 'weather', n: 'Weathered', d: 'Storms, reefs and wells spare a third of your birds', max: 2, a: { hardy: 1 / 3 } },
    { id: 'flock', n: 'Bigger flock', d: 'Start every sky with 36 more birds', max: 4, a: { start: 18 } },
    { id: 'dawn', n: 'Early dawn', d: 'Start every sky with one more sun lit', max: 2, a: { suns: 1 } },
    { id: 'tuning', n: 'Quick study', d: 'The first upgrade of every sun costs half', max: 1, a: { early: 1 } },
    { id: 'lantern', n: 'Spare lantern', d: 'Relight one lantern, or carry a fourth', max: 2 },
  ];
  const HAZARDS = {
    calm: 'Open sky', wells: 'A gravity well', storm: 'A storm star', comet: 'Comets', fog: 'Darkness', tides: 'Sleeping suns', reef: 'A reef ring', wheel: 'Turning suns', gates: 'Gates', rivers: 'Currents',
  };
  const SKIES = ['The Quiet Reach', 'Cinder Banks', 'The Long Ford', 'Old Ringed Mother', 'Curtain Sound', 'Lampblack', 'The Pale Moons', 'The Rubble', 'The Great Wheel'];
  /** Small seeded generator, so a journey offers the same skies after a restart. */
  const dice = seed => { let s = seed | 0; const R = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; R.pick = a => a[Math.floor(R() * a.length)]; return R; };

  function fresh() { return { seed: Math.floor(Math.random() * 1e9), stop: 1, lanterns: 3, boons: {}, won: 0, tries: 0, at: 'choose' }; }
  function mods(boons) {
    const m = { ...PLAIN };
    for (const b of BOONS) for (let i = 0; i < (boons[b.id] || 0); i++) { for (const k in b.x || {}) m[k] *= b.x[k]; for (const k in b.a || {}) m[k] += b.a[k]; }
    return m;
  }
  /** The three skies on offer (one, at a titan). tries moves on after a loss, so a hard hand is not dealt twice. */
  function offers(run) {
    const R = dice(run.seed + run.stop * 7919 + run.tries * 104729), out = [], titan = run.stop % 5 === 0, seen = new Set(), skies = SKIES.map((_, i) => i);
    for (let i = 0; out.length < (titan ? 1 : 3) && i < 40; i++) {
      const hazard = R.pick(run.stop < 3 ? ['calm', 'gates', 'rivers', 'wheel', 'comet'] : Object.keys(HAZARDS)); if (seen.has(hazard)) continue; seen.add(hazard);
      const goal = titan ? 'titan' : out.length === 0 ? 'conquest' : R.pick(['conquest', 'conquest', 'dominion', 'survive', 'take']);
      out.push({ hazard, goal, sky: skies.splice(Math.floor(R() * skies.length), 1)[0], seed: Math.floor(R() * 1e9), rivals: goal === 'survive' ? 0 : titan ? 1 : Math.min(3, 1 + Math.floor(R() * (1 + run.stop / 4))), boons: run.stop > 5 && goal !== 'conquest' ? 4 : 3 });
    }
    return out;
  }
  /** How strong rivals are at a stop: first cleverer, then simply faster. */
  function rivals(run, o) {
    const d = run.stop - 1, top = Math.min(3, Math.floor(d / 3.2 + (o.rivals === 1 ? .4 : 0)));
    return Array.from({ length: o.rivals }, (_, i) => ({ bot: true, level: Math.max(0, top - (i ? 1 : 0)), mod: { rate: 1 + Math.max(0, d - 6) * .06, start: Math.min(60, Math.floor(d * 2.2)), tough: Math.min(.5, Math.max(0, d - 14) * .03) } }));
  }

  /** Everything needed to start the match. Same shape as a campaign level's. */
  function sky(run, o) {
    const R = dice(o.seed), n = o.goal === 'survive' ? 2 : Math.max(2, o.rivals + 1), map = Maps.random(n, o.seed, true), cx = map.w / 2, cy = map.h / 2;
    map.name = SKIES[o.sky]; const plain = () => map.suns.filter(s => s.o == null && !s.orb && !s.storm), h = o.hazard, far = p => map.suns.every(s => s.orb || Math.hypot(s.x - p[0], s.y - p[1]) > 95);
    const clearMiddle = r => { map.suns = map.suns.filter(s => s.o != null || Math.hypot(s.x - cx, s.y - cy) > r); };
    const seats = [{ mod: mods(run.boons) }, ...rivals(run, o)]; let goal = null, mode = 'conquest';
    if (h === 'wells') { clearMiddle(120); map.wells = [{ x: cx, y: cy }]; }
    if (h === 'storm') { clearMiddle(120); map.suns.push({ x: cx, y: cy, z: 1, storm: 12 + Math.floor(R() * 7) }); }
    if (h === 'comet') map.comets = [{ x1: cx, y1: -60, x2: cx, y2: map.h + 60, first: 20, every: 64, last: 32, bow: 0 }, { x1: -60, y1: cy, x2: map.w + 60, y2: cy, first: 52, every: 64, last: 34, bow: 0 }];
    if (h === 'fog') map.fog = true;
    if (h === 'tides') { const p = R.pick([24, 32, 40]); plain().forEach((s, i) => { s.tide = { p, o: i % 2 ? p / 2 : 0 }; }); }
    if (h === 'reef') { const r = Math.min(cx, cy) * .62, a = R() * 6.283; map.reefs = [{ x: cx, y: cy, r, loss: .3, gaps: Array.from({ length: n }, (_, i) => [cx + Math.cos(a + i / n * 6.283) * r, cy + Math.sin(a + i / n * 6.283) * r, 58]) }]; }
    if (h === 'wheel') { clearMiddle(300); const k = n * 2; for (let i = 0; i < k; i++) map.suns.push({ x: 0, y: 0, z: 1 + (i & 1), orb: { x: cx, y: cy, r: 205, a: i / k + .25 / n, w: R() < .5 ? .011 : -.011 } }); map.suns.push({ x: cx, y: cy, z: 3 }); }
    if (h === 'gates') { const q = [[cx - 330, cy - 210], [cx + 330, cy + 210], [cx + 330, cy - 210], [cx - 330, cy + 210]]; map.gates = []; for (let i = 0; i < 4; i += 2) if (far(q[i]) && far(q[i + 1])) map.gates.push([...q[i], ...q[i + 1]]); }
    if (h === 'rivers') map.currents = map.suns.filter(s => s.o != null).map(s => ({ x1: s.x + (cx - s.x) * .2, y1: s.y + (cy - s.y) * .2, x2: s.x + (cx - s.x) * .8, y2: s.y + (cy - s.y) * .8, w: 34 }));
    // Figures are drawn afresh, since hazards may have moved suns.
    map.figs = []; if (h === 'wheel') map.figs.push({ n: 'The Wheel', s: map.suns.map((s, i) => s.orb ? i : -1).filter(i => i >= 0) });
    for (let k = 0; k < n; k++) { const at = map.suns.findIndex(s => s.o === k); if (at < 0) continue; const H = map.suns[at], near = map.suns.map((s, i) => [Math.hypot(s.x - H.x, s.y - H.y), i, s]).filter(q => q[2].o == null && !q[2].orb && !q[2].storm).sort((a, b) => a[0] - b[0]).slice(0, 2); if (near.length === 2) map.figs.push({ n: ['Your Nest', 'The Perch', 'The Roost', 'The Aerie'][k], s: [near[0][1], at, near[1][1]] }); }

    if (o.goal === 'dominion') mode = 'dominion';
    if (o.goal === 'survive') {
      map.suns.forEach(s => { if (s.o === 1) delete s.o, delete s.n; }); seats.push({ wild: true });
      const d = run.stop; map.waves = { first: 12, every: Math.max(9, 14 - Math.floor(d / 4)), n: 10 + d * 1.6, add: 4 + d * .5, max: 260, tough: d > 16, from: [[-40, 120], [map.w + 40, map.h - 120], [map.w + 40, 120], [-40, map.h - 120], [cx, -40], [cx, map.h + 40]] }; goal = { k: 'survive', beats: Math.min(200, 130 + d * 4) };
      const w = plain().find(s => Math.hypot(s.x - map.suns[0].x, s.y - map.suns[0].y) < 420); if (w) w.a = ATT.WARD;
    }
    if (o.goal === 'take') { const t = map.suns.findIndex(s => s.o === 1); map.suns[t].l = 2; goal = { k: 'take', suns: [t] }; }
    if (o.goal === 'titan') {
      const t = map.suns.findIndex(s => s.o === 1), s = map.suns[t], tier = Math.floor(run.stop / 5); s.titan = 150 + tier * 80; s.a = [2, 1, 4][tier % 3]; if (tier > 1) { s.pulse = Math.max(12, 20 - tier); s.reach = 380; } if (tier % 3 === 0) s.tide = { p: 40, o: 0 };
      s.n = 60 + tier * 10; s.x += Math.sign(cx - s.x) * 60; const near = plain().sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]; if (near) { near.o = 1; near.n = 20 + tier * 8; near.z = Math.max(2, near.z); } goal = { k: 'take', suns: [t] };
    }
    seats.forEach((s, i) => { s.team = i; });
    return { map, seats, cfg: { mode, goal }, sky: o.sky, par: 0 };
  }
  /** Boons to choose from after a win. */
  function hand(run, n) {
    const R = dice(run.seed + run.stop * 31 + 5), left = BOONS.filter(b => (run.boons[b.id] || 0) < b.max && (b.id !== 'lantern' || run.lanterns < 4)), out = [];
    while (out.length < n && left.length) out.push(left.splice(Math.floor(R() * left.length), 1)[0]);
    return out;
  }
  function take(run, id) { if (id === 'lantern') run.lanterns++; run.boons[id] = (run.boons[id] || 0) + 1; run.stop++; run.tries = 0; run.at = 'choose'; }
  const goalText = o => ({ conquest: o.rivals > 1 ? 'Beat every rival' : 'Beat your rival', dominion: 'Hold the most suns for longest', survive: 'Outlast the wild flocks', take: 'Take your rival\'s first sun', titan: 'Take the titan' }[o.goal]);
  return { BOONS, HAZARDS, SKIES, fresh, mods, offers, sky, hand, take, goalText };
})();
