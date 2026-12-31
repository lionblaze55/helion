/* maps.js - versus maps and random skies. Campaign levels are in campaign.js.
 *
 * A map is plain JSON, so the host of an online match can send it to everyone:
 *   { name, w, h, suns:[...], figs:[{n,s:[sun numbers]}],
 *     gates:[[x1,y1,x2,y2]], wells:[{x,y}], currents:[{x1,y1,x2,y2,w}],
 *     comets:[{x1,y1,x2,y2,first,every,last,bow}] }   (times in beats)
 * A sun: { x, y, z:size 1-3, o:owner, n:starting birds, l:level, a:path it starts on, u:how many steps of it,
 *          orb:{x,y,r,a,w} to circle a point (a in turns, w in turns/second),
 *          storm:beats between rings, off:beat it starts on, reach:how far they go,
 *          tide:{p,o} awake for half of every p beats, starting o beats in,
 *          titan:health, pulse:beats between a titan's own rings }
 * More, for the campaign and Migration: reefs:[{x1,y1,x2,y2,loss} or {x,y,r,loss}, each with gaps:[[x,y,size]]],
 *   waves:{first,every,n,add,from:[[x,y]],all,last,max}, fog:true, still:true (nothing hatches), sky:backdrop
 */
const Maps = (() => {
  const FIG_NAMES = ['The Heron', 'The Anchor', 'The Lantern', 'The Sickle', 'The Hare', 'The Kite', 'The Bell', 'The Otter', 'The Plough', 'The Thimble', 'The Stag', 'The Oar'];

  // ---- versus maps -----------------------------------------------------------
  // Each player gets the same slice of sky. place(k, t, r) puts a point in
  // player k's slice: t runs -1..1 across it, r is the distance from the middle.
  function slices(n) {
    const w = n === 3 ? 1240 : 1600, h = n === 3 ? 1120 : 900, cx = w / 2, cy = h / 2;
    const rx = n === 3 ? 465 : 690, ry = n === 3 ? 465 : 355;
    const home = n === 2 ? [180, 0] : n === 3 ? [90, 210, 330] : [225, 315, 45, 135], half = 180 / n;
    const place = (k, t, r) => {
      if (n === 4 && k % 2) t = -t;                 // four players: mirrored corners, so stretched maps stay fair
      const a = (home[k] + t * half) * Math.PI / 180, q = n === 4 ? 1.22 : n === 3 ? 1.03 : 1;
      return [Math.round(cx + Math.cos(a) * rx * r * q), Math.round(cy + Math.sin(a) * ry * r * q)];
    };
    return { n, w, h, cx, cy, place };
  }
  // list: [t, r, size, figure tag, extras]. Tag 'h' = the player's own figure, 'm' = one shared by all.
  function build(n, name, list, middle, more) {
    const S = slices(n), suns = [], own = [], shared = [];
    for (let k = 0; k < n; k++) {
      own[k] = [];
      for (const [t, r, z, tag, x] of list) {
        const [px, py] = S.place(k, t, r), i = suns.length;
        suns.push({ x: px, y: py, z, ...(x && x.home ? { o: k, n: 24 } : {}), ...(x && x.a ? { a: x.a } : {}) });
        if (tag === 'h') own[k].push([t, i]); if (tag === 'm') shared.push(i);
      }
    }
    for (const m of middle || []) { if (m.tag) shared.push(suns.length); suns.push({ x: S.cx + (m.x || 0), y: S.cy + (m.y || 0), z: m.z || 1, ...m }); }
    const map = { name, w: S.w, h: S.h, suns, figs: [] };
    own.forEach((s, k) => s.length > 2 && map.figs.push({ n: FIG_NAMES[k], s: s.sort((a, b) => a[0] - b[0]).map(q => q[1]) }));
    // the shared figure is drawn as a loop around the middle
    const ang = i => Math.atan2(suns[i].y - S.cy, suns[i].x - S.cx); shared.sort((a, b) => (suns[a].tag || 0) - (suns[b].tag || 0) || ang(a) - ang(b));
    if (shared.length === 3 && suns[shared[2]].tag) shared.splice(1, 0, shared.pop());      // two players: through the middle, not past it
    if (shared.length > 2) map.figs.push({ n: 'The Crown', s: shared });
    if (more) more(map, S);
    return map;
  }
  const home = { home: true };
  const VERSUS = [
    { id: 'compass', sky: 0, name: 'Compass', note: 'Open sky, one big sun in the middle', make: n => build(n, 'Compass',
      [[0, .98, 3, 'h', home], [-.5, .98, 1, 'h'], [.5, .98, 1, 'h'], [-.42, .55, 2, 'm'], [.4, .56, 2]], [{ z: 3, tag: 1 }]) },
    { id: 'gates', sky: 1, name: 'Two doors', note: 'Gates open a back way in', make: n => build(n, 'Two doors',
      [[0, .98, 3, 'h', home], [-.45, .9, 2, 'h'], [.42, 1, 1, 'h'], [0, .5, 2, 'm']], [{ z: 3, tag: 1 }], (m, S) => {
        const g = (a, b) => m.gates.push([...S.place(...a), ...S.place(...b)]); m.gates = [];
        if (n === 2) { g([0, .72, .82], [1, .72, .82]); g([0, -.72, .82], [1, -.72, .82]); }
        else if (n === 3) for (let k = 0; k < 3; k++) g([k, .62, .72], [(k + 1) % 3, -.12, .72]);
        else { g([0, .3, .72], [2, .3, .72]); g([1, .3, .72], [3, .3, .72]); }
      }) },
    { id: 'well', sky: 2, name: 'The well', note: 'Everything bends around the middle', make: n => build(n, 'The well',
      [[0, 1, 3, 'h', home], [-.5, .95, 1, 'h'], [.5, .95, 1, 'h'], [-.55, .56, 2, 'm'], [.2, .62, 2]], [], (m, S) => { m.wells = [{ x: S.cx, y: S.cy }]; }) },
    { id: 'carousel', sky: 3, name: 'Carousel', note: 'A ring of wandering suns', make: n => build(n, 'Carousel',
      [[0, 1, 3, 'h', home], [-.55, 1, 2, 'h'], [.55, 1, 1, 'h']], [{ z: 3 }], (m, S) => {
        const c = n * 2, r = n === 3 ? 235 : 215, s = [];
        for (let i = 0; i < c; i++) { s.push(m.suns.length); m.suns.push({ x: 0, y: 0, z: 1 + (i & 1), orb: { x: S.cx, y: S.cy, r, a: i / c + .25 / n, w: .011 } }); }
        m.figs.push({ n: 'The Wheel', s });
      }) },
    { id: 'rivers', sky: 2, name: 'Rivers', note: 'Currents hurry flocks to the middle', make: n => build(n, 'Rivers',
      [[0, 1, 3, 'h', home], [-.5, .98, 1, 'h'], [.52, .95, 2, 'h'], [-.5, .5, 1, 'm'], [.5, .5, 1, 'm']], [{ z: 3 }], (m, S) => {
        m.currents = []; for (let k = 0; k < n; k++) { const a = S.place(k, 0, .84), b = S.place(k, 0, .22); m.currents.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], w: 34 }); }
      }) },
    { id: 'storm', sky: 4, name: 'Storm crown', note: 'Cross between the rings, race for the comet', make: n => build(n, 'Storm crown',
      [[0, 1, 3, 'h', home], [-.5, .98, 1, 'h'], [.5, .98, 1, 'h'], [-.45, .56, 2, 'm'], [.45, .56, 2, 'm']], [{ storm: 14 }], (m, S) => {
        m.comets = [{ x1: S.cx, y1: -60, x2: S.cx, y2: S.h + 60, first: 40, every: 90, last: 34, bow: 0 }];
      }) },
    { id: 'atlas', sky: 8, name: 'Grand atlas', note: 'Many suns, a long match', make: n => build(n, 'Grand atlas',
      [[0, 1.05, 3, 'h', home], [-.36, 1.03, 1, 'h'], [.36, 1.03, 1, 'h'], [-.72, .95, 2], [.05, .7, 2], [-.42, .62, 1, 'm'], [.45, .66, 1], [-.1, .36, 2, 'm']], [{ z: 3 }]) },
    { id: 'tides', sky: 6, name: 'Tidal', note: 'Suns take turns to sleep. Strike while they do', make: n => build(n, 'Tidal',
      [[0, 1, 3, 'h', home], [-.5, .98, 2, 'h'], [.5, .98, 1, 'h'], [-.5, .55, 2, 'm'], [.5, .55, 2, 'm']], [{ z: 3 }], (m, S) => {
        m.suns.forEach((s, i) => { if (s.o == null) s.tide = { p: 32, o: i % 5 < 3 ? 0 : 16 }; });
      }) },
    { id: 'reef', sky: 7, name: 'Broken belt', note: 'Rocks take a third of a flock, except through the gaps', make: n => build(n, 'Broken belt',
      [[0, 1.02, 3, 'h', home], [-.52, 1, 1, 'h'], [.52, 1, 1, 'h'], [-.1, .66, 1], [-.6, .4, 2, 'm'], [.6, .4, 2, 'm']], [{ z: 3 }], (m, S) => {
        const r = n === 3 ? 262 : 268, gaps = []; for (let k = 0; k < n; k++) { const h = S.place(k, .52, 1), d = Math.hypot(h[0] - S.cx, h[1] - S.cy); gaps.push([S.cx + (h[0] - S.cx) / d * r, S.cy + (h[1] - S.cy) / d * r, 62]); }
        m.reefs = [{ x: S.cx, y: S.cy, r, loss: .34, gaps }];
      }) },
    { id: 'random', sky: 5, name: 'Random sky', note: 'New every time, the same for every player', make: (n, seed) => random(n, seed) },
  ];

  /** A fair random map: one random slice, repeated for every player. */
  function random(n, seed, bare) {   // bare: suns only, hazards are added by the caller
    let s = (seed | 0) || 1; const R = () => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0; let t = s ^ (s >>> 13); t = Math.imul(t, 0x5bd1e995); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; };
    for (let i = 0; i < 5; i++) R();
    const S = slices(n), list = [[0, 1, 3, 'h', home]], pts = [];
    const add = (t, r) => { const q = []; for (let k = 0; k < n; k++) q.push(S.place(k, t, r)); pts.push(...q); return q; };
    const clear = (t, r, d) => { const q = []; for (let k = 0; k < n; k++) q.push(S.place(k, t, r)); return q.every((a, i) => a[0] > 70 && a[1] > 70 && a[0] < S.w - 70 && a[1] < S.h - 70 && pts.concat(q.filter((_, j) => j !== i)).every(b => Math.hypot(a[0] - b[0], a[1] - b[1]) > d)); };
    add(0, 1); pts.push([S.cx, S.cy]);
    const want = 4 + Math.floor(R() * 3); let mine = 0;
    for (let tries = 0; tries < 400 && list.length <= want; tries++) {
      const t = R() * 2 - 1, r = .32 + R() * .75; if (!clear(t, r, 150)) continue;
      add(t, r); const near = r > .72 && Math.abs(t) < .75 && mine < 2; if (near) mine++;
      list.push([t, r, near ? 1 + (R() < .4 ? 1 : 0) : 1 + Math.floor(R() * 2.3), near ? 'h' : r < .7 ? 'm' : '', null]); if (R() < .12) R();      // keeps the skies of seeds people already know
    }
    const kind = bare ? 3 : Math.floor(R() * 4);
    return build(n, 'Random sky', list, kind === 0 ? [] : kind === 1 ? [{ storm: 13 + Math.floor(R() * 5) }] : [{ z: 3, tag: 1 }], (m, S2) => {
      if (kind === 0) m.wells = [{ x: S2.cx, y: S2.cy }];
      if (bare) return;
      if (R() < .4) m.comets = [{ x1: S2.cx, y1: -60, x2: S2.cx, y2: S2.h + 60, first: 40, every: 100, last: 36, bow: 0 }];
      if (R() < .35 && n !== 3) { const t = .5; m.gates = n === 2 ? [[...S2.place(0, t, .7), ...S2.place(1, t, .7)]] : [[...S2.place(0, t, .7), ...S2.place(2, t, .7)], [...S2.place(1, t, .7), ...S2.place(3, t, .7)]]; m.gates = m.gates.filter(g => pts.every(p => Math.hypot(p[0] - g[0], p[1] - g[1]) > 70 && Math.hypot(p[0] - g[2], p[1] - g[3]) > 70)); }
    });
  }

  /** A versus map's backdrop; random skies get a random one. */
  const skyOf = (id, seed) => id === 'random' ? Math.abs(seed | 0) % 9 : (VERSUS.find(v => v.id === id) || VERSUS[0]).sky;
  return { VERSUS, skyOf, random, slices, build, make: (id, n, seed) => (VERSUS.find(v => v.id === id) || VERSUS[0]).make(n, seed) };
})();
