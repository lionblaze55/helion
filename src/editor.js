/* editor.js - the map editor.
 *
 * It works on plain map data (see maps.js) and draws it with the game's own renderer, so what you see
 * is what you play.
 *
 *   E.map    the map, always kept valid enough to save
 *   items    everything on the map is addressed as { t: type, i: index, h: handle }, where the handle
 *            is an end, a centre, a gap... getP() and setP() read and move any of them
 *   mirror   nothing links an item to its copies. twin() says what the copy of an item looks like, and
 *            whatever on the map looks like that is its copy. After any change to an item its copies
 *            are written anew from it, so they cannot drift apart. Only who owns a sun is its own.
 *            This happens while mirroring is on. Turning it on or off changes nothing on the map.
 */
const Editor = (() => {
  let E = null;
  const TOOLS = [['pick', 'pointer', 'Select'], ['sun', 'sun', 'Sun'], ['titan', 'titan', 'Titan'], ['fig', 'figure', 'Join'], ['gate', 'gate', 'Gate'], ['cur', 'gust', 'Current'], ['well', 'well', 'Well'], ['storm', 'bolt', 'Storm'], ['comet', 'comet', 'Comet'], ['reef', 'reef', 'Reef'], ['ring', 'ringreef', 'Reef ring']];
  const KEY = { sun: 'suns', well: 'wells', gate: 'gates', cur: 'currents', reef: 'reefs', comet: 'comets', fig: 'figs' }, ALL = ['sun', 'well', 'gate', 'cur', 'reef', 'comet'];
  const WORD = { sun: ['sun', 'suns'], well: ['well', 'wells'], gate: ['gate', 'gates'], cur: ['current', 'currents'], reef: ['reef', 'reefs'], comet: ['comet', 'comets'], fig: ['constellation', 'constellations'] };
  const SYMS = [['lr', 'Left and right', 'The two sides match', [[5, 12], [19, 12]]], ['tb', 'Top and bottom', 'The two halves match', [[12, 5], [12, 19]]], ['half', 'Half turn', 'Opposite corners match', [[5, 7], [19, 17]]], ['four', 'Four corners', 'For four players', [[5, 6], [19, 6], [5, 18], [19, 18]]], ['three', 'Three ways', 'For three players', [[12, 4], [5, 17], [19, 17]]]];
  const SIZES = [[1200, 675, 'Small'], [1600, 900, 'Normal'], [2000, 1125, 'Large'], [2600, 1460, 'Huge'], [1240, 1120, 'Square']];
  const HOW = {
    sun: ['Suns', 'Tap the sky to place one. Drag one to move it.'], titan: ['Titans', 'Tap the sky to place one. A huge sun whose birds guard it and never leave. Whoever beats it gets a large sun.'], storm: ['Storm stars', 'Tap the sky to place one. It throws out rings that burn birds in flight.'], well: ['Gravity wells', 'Tap the sky to place one. Wells pull flocks in, and swallow birds that touch the middle.'],
    gate: ['Gates', 'Drag from one end to the other. Birds that enter one end come out of the other.'], cur: ['Currents', 'Drag the way it should flow. It hurries birds along, and slows those going the other way.'], comet: ['Comets', 'Drag along the path it should fly. Whoever catches it gets birds and charge.'],
    reef: ['Reefs', 'Drag from one end to the other. Part of every flock that crosses is lost.'], ring: ['Reef rings', 'Drag outwards from the middle.'],
  };
  const FIGS = ['The Heron', 'The Anchor', 'The Lantern', 'The Sickle', 'The Hare', 'The Kite', 'The Bell', 'The Otter', 'The Plough', 'The Stag'];
  const clone = o => JSON.parse(JSON.stringify(o)), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], R = p => [Math.round(p[0]), Math.round(p[1])];
  const clock = b => { const s = Math.round(b * BEAT / TPS); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const SEG = { gate: 1, cur: 1, reef: 1, comet: 1 };

  // ---- reaching things ---------------------------------------------------------
  const arr = t => E.map[KEY[t]] || [], list = t => E.map[KEY[t]] = E.map[KEY[t]] || [];
  const rad = s => s.storm ? 24 : RULES.radius[s.titan ? 4 : s.z];
  const sunPos = s => s.orb ? [s.orb.x + dcos(s.orb.a) * s.orb.r, s.orb.y + dsin(s.orb.a) * s.orb.r] : [s.x, s.y];
  const ends = (t, o) => t === 'gate' ? [[o[0], o[1]], [o[2], o[3]]] : [[o.x1, o.y1], [o.x2, o.y2]];
  const isGap = h => String(h)[0] === 'g';
  function getP(q) {
    const o = arr(q.t)[q.i]; if (q.t === 'sun') return q.h === 'c' ? [o.orb.x, o.orb.y] : sunPos(o); if (q.t === 'well') return [o.x, o.y];
    if (q.t === 'reef') { if (isGap(q.h)) return o.gaps[+q.h.slice(1)].slice(0, 2); if (o.r) return q.h === 'r' ? [o.x + o.r, o.y] : [o.x, o.y]; }
    const e = ends(q.t, o); return q.h === 'm' ? mid(e[0], e[1]) : e[q.h ? 1 : 0];
  }
  function setP(q, x, y) {
    x = Math.round(x); y = Math.round(y); const o = arr(q.t)[q.i], [px, py] = getP(q), dx = Math.round(x - px), dy = Math.round(y - py);
    if (q.t === 'sun') { if (q.h === 'c') { o.orb.x = x; o.orb.y = y; } else if (o.orb) { const cx = o.orb.x, cy = o.orb.y; o.orb.r = Math.round(Math.max(20, Math.hypot(x - cx, y - cy))); o.orb.a = turnTo(x - cx, y - cy); } else { o.x = x; o.y = y; } return; }
    if (q.t === 'well') { o.x = x; o.y = y; return; }
    if (q.t === 'reef') { if (isGap(q.h)) { const g = o.gaps[+q.h.slice(1)], on = onReef(o, x, y); g[0] = on[0]; g[1] = on[1]; return; } if (o.r) { if (q.h === 'r') { const k = Math.max(60, Math.min(1200, Math.round(Math.hypot(x - o.x, y - o.y)))) / o.r; o.r = Math.round(o.r * k); for (const g of o.gaps) { g[0] = Math.round(o.x + (g[0] - o.x) * k); g[1] = Math.round(o.y + (g[1] - o.y) * k); } } else { o.x = x; o.y = y; for (const g of o.gaps) { g[0] += dx; g[1] += dy; } } return; } }
    if (q.t === 'gate') { if (q.h === 'm') { o[0] += dx; o[1] += dy; o[2] += dx; o[3] += dy; } else { o[q.h * 2] = x; o[q.h * 2 + 1] = y; } return; }
    if (q.h === 'm') { o.x1 += dx; o.x2 += dx; o.y1 += dy; o.y2 += dy; for (const g of o.gaps || []) { g[0] += dx; g[1] += dy; } } else { if (q.h) { o.x2 = x; o.y2 = y; } else { o.x1 = x; o.y1 = y; } for (const g of o.gaps || []) [g[0], g[1]] = onReef(o, g[0], g[1]); }
  }
  /** The angle of a direction, in turns, matching the rules' own sine. */
  function turnTo(x, y) { let b = 0, bd = 9; const r = Math.hypot(x, y) || 1; for (let i = 0; i < 720; i++) { const a = i / 720, d = Math.abs(dcos(a) - x / r) + Math.abs(dsin(a) - y / r); if (d < bd) { bd = d; b = a; } } return Math.round(b * 1000) / 1000; }
  function onReef(o, x, y) { if (o.r) { const d = Math.hypot(x - o.x, y - o.y) || 1; return [Math.round(o.x + (x - o.x) / d * o.r), Math.round(o.y + (y - o.y) / d * o.r)]; } const ex = o.x2 - o.x1, ey = o.y2 - o.y1, u = Math.max(0, Math.min(1, ((x - o.x1) * ex + (y - o.y1) * ey) / (ex * ex + ey * ey || 1))); return [Math.round(o.x1 + ex * u), Math.round(o.y1 + ey * u)]; }
  const segDist = (p, a, b) => { const ex = b[0] - a[0], ey = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (ex * ex + ey * ey || 1))); return len(p, [a[0] + ex * u, a[1] + ey * u]); };


  /** Every point that can be grabbed: [item, reach in screen pixels]. */
  function handles() {
    const H = [], m = E.map, s = E.sel; if (s && s.t === 'sun' && m.suns[s.i] && m.suns[s.i].orb) H.push([{ t: 'sun', i: s.i, h: 'c' }, 22]);
    arr('reef').forEach((o, i) => { o.gaps.forEach((_, k) => H.push([{ t: 'reef', i, h: 'g' + k }, 22])); if (o.r) H.push([{ t: 'reef', i, h: 'r' }, 22]); });
    for (const t of ['gate', 'cur', 'reef', 'comet']) arr(t).forEach((o, i) => { if (!o.r) for (const h of [0, 1]) H.push([{ t, i, h }, t === 'gate' ? 28 : 22]); });
    arr('well').forEach((_, i) => H.push([{ t: 'well', i }, 28])); return H;
  }
  function hit(x, y) {
    const w = Gfx.toWorld(x, y), p = [w.x, w.y], k = 1 / Gfx.cam.s; let b = null, bd = 1e9; const near = (q, reach) => { const d = len(p, getP(q)); if (d < reach && d / reach < bd) { bd = d / reach; b = q; } };
    // with a tool in hand, a tap near something means "here", not "this"
    const pick = E.tool === 'pick'; if (E.tool !== 'fig') for (const [q, r] of handles()) near(q, r * k * (pick ? 1 : .6)); E.map.suns.forEach((s, i) => { if (E.tool !== 'fig' || !s.storm) near({ t: 'sun', i }, Math.max((E.tool === 'fig' ? 34 : 26) * k, rad(s) * 1.25)); }); if (b || !pick) return b;
    for (const t of ['gate', 'cur', 'reef', 'comet']) for (let i = 0; i < arr(t).length; i++) { const o = arr(t)[i]; if (o.r ? Math.abs(len(p, [o.x, o.y]) - o.r) < 16 * k : segDist(p, ...ends(t, o)) < Math.max(14 * k, t === 'cur' ? o.w : 0)) return { t, i, h: 'm' }; }
    for (let i = 0; i < arr('fig').length; i++) { const f = arr('fig')[i]; for (let j = 0; j + 1 < f.s.length; j++) if (segDist(p, sunPos(E.map.suns[f.s[j]]), sunPos(E.map.suns[f.s[j + 1]])) < 10 * k) return { t: 'fig', i }; }
    return null;
  }

  // ---- mirroring -------------------------------------------------------------------
  /** The ways the map repeats: where a point goes, and whether it is flipped (orbits then run the other way). */
  function ways(sym = E.sym) {
    const { w, h } = E.map, c = [w / 2, h / 2], L = { p: p => [w - p[0], p[1]], flip: 1, bow: 1 }, T = { p: p => [p[0], h - p[1]], flip: 1, bow: -1 }, H = { p: p => [w - p[0], h - p[1]], flip: 0, bow: -1 };
    const third = k => ({ p: p => { const a = Math.cos(k * 2.0943951), s = Math.sin(k * 2.0943951), x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * a - y * s, c[1] + x * s + y * a]; }, flip: 0, bow: 1 });
    return { lr: [L], tb: [T], half: [H], four: [L, T, H], three: [third(1), third(2)] }[sym] || [];
  }
  /** What the copy of an item looks like. */
  function twin(t, o, T) {
    const c = clone(o), P = (x, y) => R(T.p([x, y]));
    if (t === 'sun') { if (o.orb) { const at = T.p(sunPos(o)), m = T.p([o.orb.x, o.orb.y]); c.orb = { x: Math.round(m[0]), y: Math.round(m[1]), r: o.orb.r, a: turnTo(at[0] - m[0], at[1] - m[1]), w: T.flip ? -o.orb.w : o.orb.w }; } [c.x, c.y] = P(o.x, o.y); return c; }
    if (t === 'gate') return [...P(o[0], o[1]), ...P(o[2], o[3])];
    if (t === 'well' || o.r) [c.x, c.y] = P(o.x, o.y); else { [c.x1, c.y1] = P(o.x1, o.y1); [c.x2, c.y2] = P(o.x2, o.y2); }
    if (c.gaps) c.gaps = o.gaps.map(g => [...P(g[0], g[1]), g[2]]); if (c.bow) c.bow = o.bow * T.bow; return c;
  }
  /** How far apart two items of a kind are, 1e9 if they are not alike at all. Gates and reefs have no direction. */
  function apart(t, a, b) {
    if (t === 'sun') return !!a.storm !== !!b.storm || !!a.titan !== !!b.titan || !!a.orb !== !!b.orb ? 1e9 : len(sunPos(a), sunPos(b)) + (a.orb ? len([a.orb.x, a.orb.y], [b.orb.x, b.orb.y]) : 0); if (t === 'well') return len([a.x, a.y], [b.x, b.y]);
    if (!!a.r !== !!b.r) return 1e9; if (a.r) return len([a.x, a.y], [b.x, b.y]) + Math.abs(a.r - b.r); const p = ends(t, a), q = ends(t, b), d = Math.max(len(p[0], q[0]), len(p[1], q[1])); return t === 'gate' || t === 'reef' ? Math.min(d, Math.max(len(p[0], q[1]), len(p[1], q[0]))) : d;
  }
  /** The copies of an item: [{ i, T }]. An item on an axis is its own copy. */
  function copies(t, i, sym) {
    if (t === 'fig') return []; const L = arr(t), out = [];
    for (const T of ways(sym)) { const c = twin(t, L[i], T); let b = -1, bd = 9; for (let j = 0; j < L.length; j++) { const d = apart(t, c, L[j]); if (d < bd) { bd = d; b = j; } } if (b >= 0) out.push({ i: b, T }); } return out;
  }
  const others = (t, i) => { const seen = new Set([i]); return copies(t, i).filter(c => !seen.has(c.i) && seen.add(c.i)); };
  /** Write the copies of an item anew. Whose sun it is stays as it was. */
  function sync(q, C) {
    const L = arr(q.t), o = L[q.i]; for (const { i, T } of C) if (i !== q.i) { const c = twin(q.t, o, T); if (q.t === 'sun' && !c.storm) { const was = L[i].o; if (was == null) disown(c); else if (c.o != null) c.o = was; } L[i] = c; }
  }
  /** Move an item, and everything that mirrors it. C: its copies, found before it began to move. */
  function move(q, x, y, C) {
    let p = [x, y]; const L = arr(q.t), self = C.filter(c => c.i === q.i), seg = SEG[q.t] && !L[q.i].r, swap = [];
    for (const { T } of self) { if (seg && !isGap(q.h) && q.h !== 'm') { const e = ends(q.t, L[q.i]); if (len(T.p(e[q.h]), e[1 - q.h]) < len(T.p(e[q.h]), e[q.h])) { swap.push(T); continue; } } if (q.h !== 'r' && !isGap(q.h)) p = mid(p, T.p(p)); }
    const was = seg && clone(L[q.i]); setP(q, p[0], p[1]); if (seg && ends(q.t, L[q.i]).some(e => e[0] < -280 || e[1] < -280 || e[0] > E.map.w + 280 || e[1] > E.map.h + 280)) { L[q.i] = was; return; } for (const T of swap) { const e = T.p(p); setP({ ...q, h: 1 - q.h }, e[0], e[1]); } sync(q, C);
  }
  /** Of n players, who gets copy number i of a sun that player o has, when there are k in all? */
  const heir = (o, i, k) => { const base = Math.floor(o / k) * k, to = base + (o - base + i) % k; return to < 4 ? to : null; };
  const crowded = (s, more = []) => [...E.map.suns, ...more].some(q => !q.orb && !s.orb && len([q.x, q.y], [s.x, s.y]) < rad(q) + rad(s) + 14);
  /** Draw an item that nearly meets its own copy onto the axis, so that it is its own. */
  function centre(t, o, T) {
    const near = t === 'sun' ? rad(o) * 2 + 16 : t === 'well' ? 70 : 60, c = twin(t, o, T); if (apart(t, o, c) >= near) return;
    if (t === 'sun' && !o.orb || t === 'well') { [o.x, o.y] = R(mid([o.x, o.y], [c.x, c.y])); return; } if (o.r || o.orb) { const q = o.orb || o, d = c.orb || c, m = R(mid([q.x, q.y], [d.x, d.y])); for (const g of o.gaps || []) { g[0] += m[0] - o.x; g[1] += m[1] - o.y; } if (!o.orb) [o.x, o.y] = m; return; }
    const e = ends(t, o), f = ends(t, c), back = len(e[0], f[1]) < len(e[0], f[0]), a = R(mid(e[0], f[back ? 1 : 0])), b = back ? R(T.p(a)) : R(mid(e[1], f[1])); if (t === 'gate') { [o[0], o[1]] = a; [o[2], o[3]] = b; } else { [o.x1, o.y1] = a; [o.x2, o.y2] = b; }
  }
  /** Mirroring on or off, or another kind of it. It counts from now on: nothing that is there already changes. It stays as you leave it. */
  function mirror(sym) { E.sym = sym; if (sym) E.kind = sym; E.pop = null; Save.d.mirror = [E.sym, E.kind]; Save.put(); show(); panel(); top(); }
  /** Does every piece have all its copies? For tests. */
  const whole = y => ALL.every(t => arr(t).every((_, i) => copies(t, i, y).length === ways(y).length));
  const sunAtP = p => { let b = -1, bd = 9; E.map.suns.forEach((s, i) => { const d = len(sunPos(s), p); if (d < bd && !s.storm) { bd = d; b = i; } }); return b; };
  const mapFig = (s, T) => { const r = s.map(i => sunAtP(T.p(sunPos(E.map.suns[i])))); return r.includes(-1) ? null : r; };
  const hasFig = s => { const k = [...s].sort((a, b) => a - b).join(); return arr('fig').some(f => [...f.s].sort((a, b) => a - b).join() === k); };
  const figName = () => FIGS.find(n => !arr('fig').some(f => f.n === n)) || 'The Constellation';

  const snap = v => E.snap ? Math.round(v / 20) * 20 : Math.round(v);
  function snapped(x, y) {
    const m = E.map; let a = snap(x), b = snap(y); if (E.snap) { if (Math.abs(x - m.w / 2) < 14) a = m.w / 2; if (Math.abs(y - m.h / 2) < 14) b = m.h / 2; } a = Math.max(20, Math.min(m.w - 20, a)); b = Math.max(20, Math.min(m.h - 20, b));
    if (E.sym === 'three') { const r = Math.min(m.w, m.h) / 2 - 24, dx = a - m.w / 2, dy = b - m.h / 2, d = Math.hypot(dx, dy); if (d > r) { a = Math.round(m.w / 2 + dx / d * r); b = Math.round(m.h / 2 + dy / d * r); } } return [a, b];
  }

  // ---- changing things --------------------------------------------------------------
  const disown = s => { delete s.o; delete s.n; delete s.l; return s; };
  /** Put a new item on the map, with its copies. Returns it as a selection, or null if there is no room. */
  function add(t, o) {
    const L = list(t), W = ways(), set = [o], full = () => { toast(`A map holds up to ${Files.LIMIT[KEY[t]]} ${WORD[t][1]}`); if (!L.length) delete E.map[KEY[t]]; return null; }; let left = 0; for (const T of W) centre(t, o, T);
    if (L.length >= Files.LIMIT[KEY[t]]) return full(); if (t === 'sun' && crowded(o)) { toast('Too close to another sun'); return null; }
    for (const T of W) { const c = twin(t, o, T); if ([...L, ...set].some(q => apart(t, q, c) < 9)) continue; if (t === 'sun' && crowded(c, set)) left++; else set.push(c); }
    if (L.length + set.length > Files.LIMIT[KEY[t]]) return full();
    if (o.o != null) set.forEach((s, i) => { const to = heir(o.o, i, set.length); if (i) { if (to == null) disown(s); else s.o = to; } }); L.push(...set); if (left) toast(left === 1 ? 'No room for its copy' : `No room for ${left} of its copies`); return { t, i: L.length - set.length };
  }
  function remove(q) {
    if (!q) return; if (isGap(q.h)) { const C = copies(q.t, q.i); arr('reef')[q.i].gaps.splice(+q.h.slice(1), 1); sync(q, C); E.sel = { t: 'reef', i: q.i, h: 'm' }; return commit(); }
    const go = new Set([q.i]); if (q.t === 'fig') { const f = arr('fig')[q.i]; for (const T of ways()) { const s = mapFig(f.s, T); if (s) { const k = [...s].sort().join(); arr('fig').forEach((g, i) => { if ([...g.s].sort().join() === k) go.add(i); }); } } } else for (const c of others(q.t, q.i)) go.add(c.i);
    for (const i of [...go].sort((a, b) => b - a)) { if (q.t === 'sun') dropSun(i); else { arr(q.t).splice(i, 1); if (!arr(q.t).length && q.t !== 'fig') delete E.map[KEY[q.t]]; } } E.sel = null; commit();
  }
  /** Take a sun out and keep the constellations right. */
  function dropSun(i) { const m = E.map, fix = j => j > i ? j - 1 : j; m.suns.splice(i, 1); m.figs = m.figs.map(f => ({ ...f, s: f.s.filter(j => j !== i).map(fix) })).filter(f => f.s.length > 1); }
  const state = () => JSON.stringify(E.map);
  /** Something changed for good: remember it for undo, save it, show it. */
  function commit(quiet) { const now = state(); if (now !== E.last) { E.undo.push(E.last); if (E.undo.length > 80) E.undo.shift(); E.redo.length = 0; E.last = now; later(); } show(); if (quiet !== 'still') panel(); top(); }
  function later() { clearTimeout(E.timer); E.timer = setTimeout(store, 500); }
  /** Save to the library. A map with nothing on it is not worth keeping. */
  function store() { if (!E) return; clearTimeout(E.timer); const L = Save.d.maps, i = L.findIndex(q => q.id === E.id), x = { ...clone(E.map), id: E.id }; if (!E.map.suns.length) { if (i >= 0) L.splice(i, 1); } else if (i >= 0) L[i] = x; else L.push(x); Save.put(); }
  function step(from, to) { if (!from.length) return; to.push(E.last); E.last = from.pop(); const size = E.map.w + 'x' + E.map.h; E.map = JSON.parse(E.last); E.sel = null; E.fig = null; repaint(); if (size !== E.map.w + 'x' + E.map.h) Gfx.resetCam(); panel(); top(); later(); }

  /** What still stops this from being played: [what to say, is it a mistake]. */
  function problem() {
    const S = E.map.suns, H = Files.homes(E.map); E.clash = null;
    for (let i = 0; i < S.length; i++) for (let j = 0; j < i; j++) if (!S[i].orb && !S[j].orb && len([S[i].x, S[i].y], [S[j].x, S[j].y]) < rad(S[i]) + rad(S[j]) + 12) { E.clash = [i, j]; return ['Two suns are too close together', true]; }
    if (!S.length) return ['Tap the sky to place your first sun']; if (S.some(s => s.titan && s.o != null && !H.includes(s.o))) return ['Whoever holds a titan needs an ordinary sun too', true]; if (H.length < 2) return ['Tap a sun and give it to a second player']; return null;
  }

  // ---- drawing -------------------------------------------------------------------------
  const pal = o => [Save.d.color, ...[2, 1, 3, 4, 0, 5].filter(c => c !== Save.d.color)][o];
  /** Hand the map to the renderer. The birds stay in their eggs: only their number is shown. */
  function show() {
    const m = E.map, sim = E.sim; sim.map = m; sim.suns = m.suns.map((s, i) => sim._makeSun({ ...s, n: 0 }, i)); sim.figs = m.figs.map(f => ({ n: f.n, s: f.s, own: -1 })); sim.cnt = new Int32Array(sim.suns.length * MAX_PLAYERS); Gfx.refresh(m); E.dirty = true;
    E.view.labels = m.suns.map(s => ({ t: s.o != null ? String(s.n * CROWD) : '', up: [] })); E.view.sel = new Set(E.sel && E.sel.t === 'sun' ? [E.sel.i] : []);
  }
  function repaint() { E.sim.map = E.map; Gfx.setMap({ ...E.map, name: '' }, E.map.sky || 0); show(); }
  function pad() { const p = innerHeight > innerWidth; Gfx.setPad(p ? { t: 138, b: innerHeight * .42, l: 8, r: 8 } : { t: 58, b: 30, l: 112, r: 262 }); }
  function draw(dt, raw) { E.view.raw = raw; E.view.emblems = Save.d.emblems; Gfx.draw(E.sim, E.view, dt); const c = Gfx.cam, k = [c.x, c.y, c.s, innerWidth, innerHeight].map(v => v.toFixed(2)).join(); if (E.dirty || k !== E.cam) { E.cam = k; E.dirty = false; overlay(); } }
  const comet = c => Array.from({ length: 25 }, (_, k) => [c.x1 + (c.x2 - c.x1) * k / 24, c.y1 + (c.y2 - c.y1) * k / 24 + dsin(k / 48) * (c.bow || 0)]);
  /** Thin guides over the picture: borders, axes, handles, and where copies will go. */
  function overlay() {
    const el = $('edlines'); if (!el) return; const m = E.map, S = p => { const q = Gfx.toScreen(p[0], p[1]); return [q.x.toFixed(1), q.y.toFixed(1)]; }, path = (pts, c) => `<polyline points="${pts.map(p => S(p).join()).join(' ')}" class="${c}"/>`, dot = (p, r, c) => { const [x, y] = S(p); return `<circle cx="${x}" cy="${y}" r="${r}" class="${c}"/>`; }, ring = (p, r, c) => dot(p, r * Gfx.cam.s, c);
    const c = [m.w / 2, m.h / 2]; let o = path([[0, 0], [m.w, 0], [m.w, m.h], [0, m.h], [0, 0]], 'rim'); if (E.sym === 'lr' || E.sym === 'four') o += path([[c[0], 0], [c[0], m.h]], 'axis'); if (E.sym === 'tb' || E.sym === 'four') o += path([[0, c[1]], [m.w, c[1]]], 'axis');
    if (E.sym === 'half') o += path([[0, m.h], [m.w, 0]], 'axis') + dot(c, 5, 'axisdot'); if (E.sym === 'three') { const r = Math.min(m.w, m.h) / 2; for (const k of [0, 1, 2]) { const a = Math.PI / 2 + k * 2.0944; o += path([c, [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]], 'axis'); } o += ring(c, r - 4, 'axis'); }
    const s = E.sel, also = new Set(s && s.t !== 'fig' ? others(s.t, s.i).map(x => x.i) : []), on = (t, i) => s && s.t === t ? s.i === i ? ' on' : also.has(i) ? ' also' : '' : '';
    m.suns.forEach((q, i) => { if (q.orb) o += ring([q.orb.x, q.orb.y], q.orb.r, 'orbit' + on('sun', i)); if (also.has(i) && s.t === 'sun') o += ring(sunPos(q), rad(q) * 1.6, 'ghost'); });
    for (const t of ['cur', 'reef', 'comet', 'gate']) arr(t).forEach((q, i) => { const k = on(t, i); if (t === 'comet') o += path(comet(q), 'way' + k); else if (k) o += q.r ? ring([q.x, q.y], q.r, 'way' + k) : path(ends(t, q), 'way' + k); });
    if (E.tool !== 'fig') for (const [q] of handles()) { const k = on(q.t, q.i); if (q.t === 'well') { if (k) o += dot(getP(q), 30, k === ' on' ? 'halo' : 'ghost'); } else o += dot(getP(q), 7, (q.h === 'c' ? 'mid' : q.t === 'comet' && q.h ? 'end tip' : 'end') + k); }
    if (E.clash) for (const i of E.clash) if (m.suns[i]) o += ring(sunPos(m.suns[i]), rad(m.suns[i]) * 1.5, 'bad');
    if (E.fig) { const P = E.fig.s.map(i => sunPos(m.suns[i])); for (const p of P) o += dot(p, Math.max(18, 40 * Gfx.cam.s), 'halo'); if (P.length > 1) o += path(P, 'way on'); for (const T of ways()) { const f = mapFig(E.fig.s, T); if (f && P.length > 1) o += path(f.map(i => sunPos(m.suns[i])), 'way also'); } }
    if (E.rub) { const { a, b } = E.rub, L = len(a, b); for (const T of [{ p: x => x }, ...ways()]) o += E.tool === 'ring' ? ring(T.p(a), L, 'way ' + (T.flip == null ? 'on' : 'also')) : path([T.p(a), T.p(b)], 'way ' + (T.flip == null ? 'on' : 'also')); }
    else if (E.ghost) for (const T of [{ p: x => x }, ...ways()]) o += ring(T.p(E.ghost), E.tool === 'sun' ? RULES.radius[E.z] : E.tool === 'titan' ? RULES.radius[4] : 26, 'ghost');
    el.innerHTML = o;
  }

  /** How far along its path a sun starts. An upgraded sun is a level bigger for every step, as it would be in a match. */
  const steps = s => Math.max(1, Math.min(s.z, s.u || (s.l || 1) - 1));
  function climb(s, n) { s.u = Math.max(1, Math.min(s.z, n)); const l = Math.min(s.z, s.u + 1); if (s.o != null && l > 1) s.l = l; else delete s.l; }

  // ---- the panel --------------------------------------------------------------------------
  const seg = (k, opts, v) => `<div class="seg fit">${opts.map(o => `<button data-e="${k}" data-v="${o[0]}" aria-pressed="${String(o[0]) === String(v)}" ${o[2] ? `aria-label="${o[2]}" title="${o[2]}"` : ''}>${o[1]}</button>`).join('')}</div>`;
  const say = (v, f) => f === 'crowd' ? v * CROWD : f === 'time' ? clock(v) : f === 'pct' ? Math.round(v * 100) + '%' : f === 'beats' ? (v * BEAT / TPS).toFixed(v < 13 ? 1 : 0) + ' s' : f === 'spin' ? (+v ? (v < 0 ? 'left ' : 'right ') + Math.abs(v) : 'still') : v;
  const range = (k, t, lo, hi, st, v, f) => `<label class="rg"><span>${t}<b data-f="${f || ''}">${say(v, f)}</b></span><input type="range" data-r="${k}" min="${lo}" max="${hi}" step="${st}" value="${v}"></label>`;
  const tick = (k, t, v) => `<label class="ck"><span>${t}</span><input type="checkbox" role="switch" data-c="${k}" ${v ? 'checked' : ''}></label>`;
  const lb = t => `<p class="lb">${t}</p>`, who = v => lb('Belongs to') + seg('o', [['', 'None'], ...[0, 1, 2, 3].map(i => [i, `<i class="pd" style="--c:${Gfx.HEX[pal(i)]}"></i>`, 'Player ' + (i + 1)])], v == null ? '' : v);
  function selPanel() {
    const q = E.sel, o = arr(q.t)[q.i]; if (!o) { E.sel = null; return mapPanel(); }
    const n = q.t === 'fig' ? 0 : others(q.t, q.i).length, name = { sun: o.storm ? 'Storm star' : o.titan ? 'Titan' : 'Sun', well: 'Gravity well', gate: 'Gate', cur: 'Current', reef: isGap(q.h) ? 'Gap in a reef' : o.r ? 'Reef ring' : 'Reef', comet: 'Comet', fig: 'Constellation' }[q.t];
    const head = `<div class="ph"><h3>${name}</h3><button class="back" data-e="del" aria-label="Delete" title="Delete">${icon('trash')}</button><button class="back" data-e="done" aria-label="Done" title="Done">${icon('check')}</button></div>${n ? `<p class="note">${n === 1 ? 'Its mirror copy changes' : `Its ${n} mirror copies change`} with it.</p>` : ''}`;
    if (q.t === 'sun' && o.storm) return head + range('storm', 'Time between rings', 4, 60, 1, o.storm, 'beats') + range('reach', 'Reach', 80, 700, 10, o.reach || RULES.stormReach) + range('off', 'First ring after', 0, o.storm - 1, 1, o.off || 0, 'beats');
    const att = () => lb('Path') + seg('a', [[0, 'None'], ...ATTS.slice(1).map((a, i) => [i + 1, icon(a.i), a.n + ', ' + a.d])], o.a || 0), tide = () => tick('tide', 'Sleeps half the time', o.tide) + (o.tide ? range('tp', 'Awake and asleep for', 4, 60, 1, o.tide.p / 2, 'beats') + tick('to', 'Asleep first', o.tide.o >= o.tide.p / 2) : '');
    if (o.titan) return head + who(o.o) + (o.o != null ? range('titan', 'Health', 50, 800, 10, o.titan, 'crowd') + range('n', 'Guards at the start', 0, RULES.titanGuard / CROWD, 5, o.n, 'crowd') : range('titan', 'Birds to light it', 50, 800, 10, o.titan, 'crowd')) + att()
      + tick('pulse', 'Throws out rings', o.pulse) + (o.pulse ? range('every', 'Time between rings', 6, 60, 1, o.pulse, 'beats') + range('reach', 'Reach of the rings', 80, 700, 10, o.reach) : '') + tide() + (o.o != null ? '<p class="note">Its birds never leave it.</p>' : '');
    if (q.t === 'sun') return head + who(o.o) + lb('Size') + seg('z', [[1, 'Small'], [2, 'Medium'], [3, 'Large']], o.z) + (o.o != null ? range('n', 'Birds at the start', 0, 200, 2, o.n, 'crowd') + (o.z > 1 && !o.a ? lb('Level') + seg('l', [1, 2, 3].slice(0, o.z).map(v => [v, v]), o.l || 1) : '') : '') + att() + (o.a ? lb('Already upgraded to') + seg('u', [1, 2, 3].slice(0, o.z).map(v => [v, ROMAN[v], ATTS[o.a].n + ' ' + ROMAN[v] + ': ' + ATTS[o.a].up[v - 1]]), steps(o)) + `<p class="note">${ATTS[o.a].up[steps(o) - 1]}</p>` : '') + tide() + tick('orb', 'Circles a point', o.orb) + (o.orb ? range('ow', 'Speed', -40, 40, 1, Math.round(o.orb.w * 1000), 'spin') + '<p class="note">Drag the yellow dot to move the point.</p>' : '');
    switch (q.t) {
      case 'cur': return head + range('w', 'Width', 12, 90, 2, o.w) + '<button class="btn" data-e="flip">Turn around</button>';
      case 'reef': return head + (isGap(q.h) ? range('gap', 'Width', 24, 160, 4, o.gaps[+q.h.slice(1)][2]) + '<p class="note">Drag it along the reef.</p>' : range('loss', 'Birds lost', .05, 1, .05, o.loss, 'pct') + `<button class="btn" data-e="gap+" ${o.gaps.length >= Files.LIMIT.gaps ? 'disabled' : ''}>Add a gap</button>`);
      case 'comet': return head + range('first', 'First appears at', 1, 400, 1, o.first, 'time') + range('every', 'Comes back every', 20, 300, 1, o.every, 'time') + range('last', 'Crosses in', 8, Math.min(120, o.every), 1, Math.min(o.last, o.every), 'beats') + range('bow', 'Curve', -400, 400, 10, o.bow || 0) + '<button class="btn" data-e="flip">Turn around</button>';
      case 'fig': return head + `<label class="f">Name<input type="text" data-t="fn" maxlength="24" value="${esc(o.n)}" autocomplete="off"></label><p class="note">Whoever holds all ${o.s.length} suns hatches 30% faster.</p><button class="btn" data-e="refig">Change its suns</button>`;
      default: return head + `<p class="note">${q.t === 'gate' ? 'Drag either end to move it.' : HOW.well[1].split('. ').slice(1).join('. ')}</p>`;
    }
  }
  function toolPanel() {
    if (E.tool === 'fig') { const n = E.fig ? E.fig.s.length : 0; return `<div class="ph"><h3>Constellation</h3></div><p>${n ? `${n} ${n === 1 ? 'sun' : 'suns'} joined.` : 'Tap suns one after another to join them.'}</p>${n ? '<p class="note">Tap a joined sun to take it out.</p>' : '<p class="note">Whoever holds all its suns hatches faster.</p>'}<button class="btn go" data-e="endfig" ${n > 1 ? '' : 'disabled'}>Done</button>${n ? '<button class="btn" data-e="nofig">Cancel</button>' : ''}`; }
    const h = HOW[E.tool]; return `<div class="ph"><h3>${h[0]}</h3></div><p class="note">${h[1]}</p>${E.tool === 'sun' ? lb('Size') + seg('nz', [[1, 'Small'], [2, 'Medium'], [3, 'Large']], E.z) : ''}<p class="note">${E.sym ? 'Mirroring is on, so its copies are placed too.' : ''}</p>`;
  }
  function mapPanel() {
    const m = E.map, n = Files.players(m), z = SIZES.findIndex(s => s[0] === m.w && s[1] === m.h);
    return `<div class="ph"><h3>Map</h3><span class="note">${n > 1 ? `For ${n === 2 ? '2' : '2 to ' + n} players` : ''}</span></div><label class="f">Size<select data-s="size">${SIZES.map((s, i) => `<option value="${i}" ${i === z ? 'selected' : ''}>${s[2]}</option>`).join('')}${z < 0 ? `<option value="x" selected>${m.w} by ${m.h}</option>` : ''}</select></label>${lb('Backdrop')}<div class="skies">${Skies.LIST.map((s, i) => `<button data-e="sky" data-v="${i}" aria-pressed="${(m.sky || 0) === i}" aria-label="${s.name}" title="${s.name}" style="background-image:url(${Gfx.thumb(i, 160, 90)})"></button>`).join('')}</div>${tick('snap', 'Snap to a grid', E.snap)}`;
  }
  function panel() {
    const el = $('edpanel'); if (!el) return; const key = E.tool + JSON.stringify(E.sel && [E.sel.t, E.sel.i]), at = el.scrollTop; el.innerHTML = E.sel ? selPanel() : E.tool === 'pick' ? mapPanel() : toolPanel(); el.scrollTop = key === E.panelKey ? at : 0; E.panelKey = key;
  }
  const symIcon = s => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${s === 'lr' || s === 'four' ? '<path d="M12 2v20" stroke-dasharray="2 3"/>' : ''}${s === 'tb' || s === 'four' ? '<path d="M2 12h20" stroke-dasharray="2 3"/>' : ''}${SYMS.find(y => y[0] === s)[3].map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="2.6" fill="currentColor"/>`).join('')}</svg>`;
  function top() {
    if (!$('edtop')) return; const p = problem(), msg = $('edmsg'); $('edundo').disabled = !E.undo.length; $('edredo').disabled = !E.redo.length; $('edplay').disabled = !!p; msg.textContent = p ? p[0] : ''; msg.classList.toggle('err', !!(p && p[1]));
    for (const b of $('edtools').children) b.setAttribute('aria-pressed', b.dataset.v === E.tool); const b = $('edsym'), H = Files.homes(E.map); if (!H.includes(E.as) && H.length) E.as = H[0];
    b.innerHTML = symIcon(E.kind) + `<span>Mirror<b>${E.sym ? 'On' : 'Off'}</b></span>`; b.setAttribute('aria-pressed', !!E.sym); $('edas').innerHTML = `<i class="pd" style="--c:${Gfx.HEX[pal(E.as)]}"></i><span>Play as<b>Player ${E.as + 1}</b></span>`; $('edas').disabled = H.length < 2;
    for (const [k, id] of [['kind', 'edkind'], ['as', 'edas']]) $(id).setAttribute('aria-expanded', E.pop === k); const el = $('edpop'); el.hidden = !E.pop; el.className = E.pop || '';
    if (E.pop === 'kind') el.innerHTML = SYMS.map(y => `<button data-e="sym" data-v="${y[0]}" aria-pressed="${y[0] === E.kind}">${symIcon(y[0])}<span><b>${y[1]}</b>${y[2]}</span></button>`).join('');
    if (E.pop === 'as') el.innerHTML = '<p class="lb">Play as</p>' + H.map(p => `<button data-e="as" data-v="${p}" aria-pressed="${p === E.as}" aria-label="Player ${p + 1}"><i class="pd" style="--c:${Gfx.HEX[pal(p)]}"></i><span><b>Player ${p + 1}</b></span></button>`).join(''); E.dirty = true;
  }

  // ---- what the controls do ----------------------------------------------------------------------
  /** Change one value. `v` is always a string or a boolean from a control. */
  function set(k, v) {
    const m = E.map, n = +v, q = E.sel; if (k === 'snap') { E.snap = !!v; return; } if (k === 'size') { if (v !== 'x') resize(SIZES[n][0], SIZES[n][1]); return; } if (!q) return;
    const s = arr(q.t)[q.i]; if (k === 'fn') { s.n = v || 'The Constellation'; return; } const C = copies(q.t, q.i);
    // a titan that nobody touched yet: 80 birds light it, or it has 200 health once somebody holds it. More than bots can gather otherwise
    if (k === 'o') { if (v === '') disown(s); else { s.o = n; if (s.n == null) s.n = s.titan ? 60 : 24; if (s.a && !s.titan) climb(s, steps(s)); } if (s.titan === (v === '' ? 200 : 80)) s.titan = s.need = v === '' ? 80 : 200; return; }      // this one alone, whatever is mirrored
    switch (k) {
      case 'z': s.z = E.z = n; if (s.l > n) s.l = n; if (s.a && !s.titan) climb(s, steps(s)); break; case 'u': climb(s, n); break; case 'l': if (n > 1) s.l = n; else delete s.l; break; case 'a': if (n) { s.a = n; if (!s.titan) climb(s, steps(s)); } else { delete s.a; delete s.u; } break;
      case 'tide': if (v) s.tide = { p: 32, o: 0 }; else delete s.tide; break; case 'tp': s.tide = { p: n * 2, o: s.tide.o ? n : 0 }; break; case 'to': s.tide.o = v ? s.tide.p / 2 : 0; break;
      case 'orb': if (v) { const c = [m.w / 2, m.h / 2], r = len([s.x, s.y], c), fits = r > 60 && r < Math.min(m.w, m.h) / 2 - 20; s.orb = fits ? { x: c[0], y: c[1], r: Math.round(r), a: turnTo(s.x - c[0], s.y - c[1]), w: .01 } : { x: s.x + (s.x > c[0] ? -100 : 100), y: s.y, r: 100, a: s.x > c[0] ? 0 : .5, w: .01 }; } else { [s.x, s.y] = R(sunPos(s)); delete s.orb; } break;
      case 'titan': s.titan = s.need = n; break; case 'pulse': if (v) { s.pulse = 16; s.reach = 380; } else { delete s.pulse; delete s.reach; } break;
      case 'ow': s.orb.w = n / 1000; break; case 'storm': s.storm = n; if (s.off >= n) s.off = n - 1; break; case 'loss': s.loss = Math.round(n * 100) / 100; break; case 'every': if (s.titan) { s.pulse = n; break; } s.every = n; if (s.last > n) s.last = n; break;
      case 'gap': s.gaps[+q.h.slice(1)][2] = n; break; default: s[k] = n;
    }
    sync(q, C);
  }
  /** A new size keeps everything in proportion around the middle. */
  function resize(w, h) {
    const m = E.map, k = Math.min(w / m.w, h / m.h), fx = x => Math.round((x - m.w / 2) * w / m.w + w / 2), fy = y => Math.round((y - m.h / 2) * h / m.h + h / 2);
    for (const s of m.suns) { s.x = fx(s.x); s.y = fy(s.y); if (s.orb) { s.orb.x = fx(s.orb.x); s.orb.y = fy(s.orb.y); s.orb.r = Math.round(s.orb.r * k); } } for (const q of m.wells || []) { q.x = fx(q.x); q.y = fy(q.y); } if (m.gates) m.gates = m.gates.map(g => [fx(g[0]), fy(g[1]), fx(g[2]), fy(g[3])]);
    for (const q of [...(m.currents || []), ...(m.comets || []), ...(m.reefs || [])]) { if (q.r) { q.x = fx(q.x); q.y = fy(q.y); q.r = Math.round(q.r * k); } else { q.x1 = fx(q.x1); q.x2 = fx(q.x2); q.y1 = fy(q.y1); q.y2 = fy(q.y2); } if (q.gaps) q.gaps = q.gaps.map(g => [...onReef(q, fx(g[0]), fy(g[1])), g[2]]); } m.w = w; m.h = h;
  }
  function pickTool(t) { E.tool = t; E.sel = null; E.fig = null; E.ghost = null; show(); panel(); top(); }
  function act(k, v) {
    const m = E.map, q = E.sel; if (k !== 'pop' && E.pop) { E.pop = null; top(); }
    switch (k) {
      case 'tool': return pickTool(v); case 'done': return pickTool('pick'); case 'pop': E.pop = E.pop === v ? null : v; return top(); case 'sym': return mirror(v); case 'mirror': return mirror(E.sym ? '' : E.kind); case 'as': E.as = +v; return top();
      case 'undo': return step(E.undo, E.redo); case 'redo': return step(E.redo, E.undo); case 'del': return remove(q); case 'nz': E.z = +v; return panel(); case 'play': return play();
      case 'flip': { const o = arr(q.t)[q.i], C = copies(q.t, q.i); [o.x1, o.y1, o.x2, o.y2] = [o.x2, o.y2, o.x1, o.y1]; sync(q, C); return commit(); }
      case 'gap+': { const o = arr('reef')[q.i], C = copies('reef', q.i), u = .5 + (o.gaps.length % 2 ? .25 : -.25) * Math.ceil(o.gaps.length / 2) * .8; o.gaps.push(o.r ? [Math.round(o.x + Math.cos(u * 6.283) * o.r), Math.round(o.y + Math.sin(u * 6.283) * o.r), 60] : [Math.round(o.x1 + (o.x2 - o.x1) * u), Math.round(o.y1 + (o.y2 - o.y1) * u), 60]); sync(q, C); return commit(); }
      case 'refig': { const f = m.figs[q.i]; const twins = ways().map(T => mapFig(f.s, T)).filter(Boolean).map(s => [...s].sort().join()); pickTool('fig'); E.fig = { s: [...f.s], n: f.n, was: [f, ...m.figs.filter(g => g !== f && twins.includes([...g.s].sort().join()))] }; show(); panel(); return top(); }
      case 'endfig': return endFig(); case 'nofig': return pickTool('fig'); case 'sky': m.sky = +v; commit(); return repaint();
    }
    set(k, v); commit();
  }
  /** The joined suns become a constellation, and so do their mirror images. */
  function endFig() {
    const f = E.fig, F = E.map.figs, names = (f.was || []).map(g => g.n); E.map.figs = F.filter(g => !(f.was || []).includes(g)); if (f.s.length > 1) for (const s of [f.s, ...ways().map(T => mapFig(f.s, T))]) if (s && !hasFig(s)) { if (E.map.figs.length >= Files.LIMIT.figs) { toast(`A map holds up to ${Files.LIMIT.figs} constellations`); break; } E.map.figs.push({ n: names.shift() || figName(), s }); }
    Snd.play('select'); E.fig = null; E.tool = 'pick'; const i = E.map.figs.findIndex(g => g.s.join() === f.s.join()); E.sel = i >= 0 ? { t: 'fig', i } : null; commit();
  }

  // ---- touch and mouse ----------------------------------------------------------------------------
  const fingers = new Map(); let G = null;
  const drawsLine = () => SEG[E.tool] || E.tool === 'ring', puts = () => E.tool === 'sun' || E.tool === 'titan' || E.tool === 'storm' || E.tool === 'well';
  function down(e) {
    e.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); if (E.pop) { E.pop = null; top(); } $('edpad').setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) { if (G && G.mode === 'move' && G.moved) commit(); G = { mode: 'pinch' }; E.rub = null; E.dirty = true; return; } if (fingers.size > 2) return;
    const x = e.clientX, y = e.clientY, w = Gfx.toWorld(x, y), q = hit(x, y), g = { id: e.pointerId, x, y, sx: x, sy: y, moved: false, q, slack: e.pointerType === 'touch' ? 10 : 5 }; E.ghost = null;
    if (e.button === 1 || e.button === 2) G = { ...g, mode: 'pan' }; else if (q && E.tool !== 'fig' && !(drawsLine() && (q.t === 'sun' || q.t === 'well'))) { const p = getP2(q); G = { ...g, mode: q.t === 'fig' ? 'tap' : 'move', off: p ? [p[0] - w.x, p[1] - w.y] : [0, 0], C: copies(q.t, q.i) }; }
    else if (drawsLine()) { const a = snapped(w.x, w.y); G = { ...g, q: null, mode: 'rub', a }; E.rub = { a, b: a }; } else G = { ...g, mode: 'pan' };
  }
  const getP2 = q => q.t === 'fig' ? null : getP(q);
  function moved(e) {
    const f = fingers.get(e.pointerId); if (!f) { if (e.pointerType === 'mouse' && puts() && !hit(e.clientX, e.clientY)) { const w = Gfx.toWorld(e.clientX, e.clientY); E.ghost = snapped(w.x, w.y); E.dirty = true; } else if (E.ghost) { E.ghost = null; E.dirty = true; } return; } if (!G) return;
    if (G.mode === 'pinch' && fingers.size === 2) { const [a, b] = [...fingers.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; f.x = e.clientX; f.y = e.clientY; const d1 = Math.hypot(a.x - b.x, a.y - b.y), nx = (a.x + b.x) / 2, ny = (a.y + b.y) / 2; if (d0 > 10) Gfx.zoomAt(d1 / d0, nx, ny); Gfx.pan(nx - mx, ny - my); return; }
    if (G.id !== e.pointerId) return; if (!G.moved && Math.hypot(e.clientX - G.sx, e.clientY - G.sy) < G.slack) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; G.moved = true; const w = Gfx.toWorld(f.x, f.y);
    if (G.mode === 'pan') Gfx.pan(dx, dy); else if (G.mode === 'rub') { E.rub.b = snapped(w.x, w.y); E.dirty = true; }
    else if (G.mode === 'move') { if (!E.sel || E.sel.t !== G.q.t || E.sel.i !== G.q.i) { E.sel = G.q; panel(); } const free = SEG[G.q.t] && !isGap(G.q.h), p = free ? [snap(w.x + G.off[0]), snap(w.y + G.off[1])] : snapped(w.x + G.off[0], w.y + G.off[1]); move(G.q, Math.max(-200, Math.min(E.map.w + 200, p[0])), Math.max(-200, Math.min(E.map.h + 200, p[1])), G.C); show(); top(); }
  }
  function up(e) {
    fingers.delete(e.pointerId); if (!G) return; if (G.mode === 'pinch') { if (!fingers.size) G = null; return; } if (G.id !== e.pointerId) return; const g = G; G = null; const w = Gfx.toWorld(e.clientX, e.clientY), p = snapped(w.x, w.y), cut = e.type === 'pointercancel';
    if (g.mode === 'rub') {
      const { a, b } = E.rub, T = E.tool; E.rub = null; E.dirty = true; if (cut) return; if (len(a, b) < 50) { const at = hit(e.clientX, e.clientY); if (at) return pickUp(at); toast('Drag to draw it'); return; }
      const line = { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, q = T === 'ring' ? add('reef', { x: a[0], y: a[1], r: Math.max(60, Math.min(1200, Math.round(len(a, b)))), loss: .35, gaps: [] }) : add(T, T === 'gate' ? [...a, ...b] : T === 'cur' ? { ...line, w: 34 } : T === 'reef' ? { ...line, loss: .35, gaps: [] } : { ...line, first: 40, every: 90, last: 36, bow: 0 });
      if (!q) return; E.tool = 'pick'; E.sel = { ...q, h: 'm' }; Snd.play('select'); buzz(8); return commit();
    }
    if (g.moved) { if (g.mode === 'move') commit(); return; } if (cut) return; if (g.q) return pickUp(g.q); if (g.mode !== 'pan' || e.button > 0) return;
    if (puts()) {
      // the first two suns are homes, so that there is something to play right away: with mirroring one tap makes both
      const t = E.tool === 'well' ? 'well' : 'sun', H = Files.homes(E.map); let o = { x: p[0], y: p[1] }; if (E.tool === 'storm') o = { ...o, z: 1, storm: 14 }; else if (E.tool === 'titan') o = { ...o, z: 3, titan: 80, need: 80 };
      else if (t === 'sun') { const home = E.sym ? H.length === 0 : H.length < 2; o = { ...o, z: home ? Math.max(2, E.z) : E.z, ...(home ? { o: [0, 1, 2, 3].find(k => !H.includes(k)), n: 24 } : {}) }; }
      const q = add(t, o); if (!q) return; E.sel = q; Snd.play('select'); buzz(8); return commit();
    }
    if (E.sel) { E.sel = null; show(); panel(); top(); }
  }
  function pickUp(q) {
    Snd.play('select'); if (E.tool === 'fig') { if (q.t !== 'sun' || E.map.suns[q.i].storm) return; E.fig = E.fig || { s: [] }; const s = E.fig.s, at = s.indexOf(q.i); if (at >= 0) s.splice(at, 1); else s.push(q.i); if (!s.length && !E.fig.was) E.fig = null; E.dirty = true; panel(); return top(); }
    if (drawsLine()) E.tool = 'pick'; E.sel = q; show(); panel(); top();
  }
  function key(e) {
    if (!E || screen !== 'editor') return false; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey; if (c && k === 'z') { e.preventDefault(); act(e.shiftKey ? 'redo' : 'undo'); return true; } if (c && k === 'y') { e.preventDefault(); act('redo'); return true; } if ((k === 'delete' || k === 'backspace') && E.sel) { e.preventDefault(); remove(E.sel); return true; }
    if (/^arrow/.test(k) && E.sel && E.sel.t !== 'fig') { e.preventDefault(); const p = getP(E.sel), s = E.snap ? 20 : 2, edge = SEG[E.sel.t] && !isGap(E.sel.h) ? -200 : 20, inside = (v, L) => Math.max(edge, Math.min(L - edge, v));
      move(E.sel, inside(p[0] + (k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0), E.map.w), inside(p[1] + (k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0), E.map.h), copies(E.sel.t, E.sel.i)); commit(); return true; }
    if (k === 'escape') return back(); return true;
  }
  /** One step back: close the list, let go of what is selected, put the tool away. False when there is nothing left to undo but leaving. */
  function back() { if (E.pop) { E.pop = null; top(); return true; } if (E.sel || E.tool !== 'pick') { pickTool('pick'); return true; } return false; }

  // ---- opening and closing ---------------------------------------------------------------------------
  /** Edit a map from the library, or a new one (no id yet). */
  function edit(item) {
    const { id, ...data } = clone(item), map = Files.map(data); E = { id: id || Files.newId(), map, undo: [], redo: [], tool: 'pick', sel: null, pop: null, as: 0, sym: (Save.d.mirror || ['lr'])[0], kind: (Save.d.mirror || ['', 'lr'])[1], z: 1, snap: true, fig: null, view: { alpha: 1, beat: 0, sel: new Set(), me: -1, goal: null, colorOf: o => Gfx.COLORS[pal(o)] || Gfx.COLORS[5], wingOf: () => 0, seeStream: () => false } };
    if (!map.suns.length) E.tool = 'sun'; E.last = state(); enter();
  }
  function enter() {
    demo = null; view.me = -1; fingers.clear(); G = null; Snd.setSky(E.map.sky); E.sim = new Sim({ ...E.map, suns: E.map.suns.map(s => ({ ...s, n: 0 })) }, [{}, {}, {}, {}], { seed: 1 });
    open(`<div class="screen edit"><svg id="edpad"><g id="edlines"></g></svg><div id="edtop"><button class="back" data-do="edleave" aria-label="Back to your maps">${icon('back')}</button><input type="text" id="edname" maxlength="32" value="${esc(E.map.name)}" aria-label="Name of the map" autocomplete="off"><div id="edmir"><button id="edsym" data-e="mirror"></button><button id="edkind" data-e="pop" data-v="kind" aria-label="Kind of mirroring">${icon('down')}</button></div><button class="back" id="edundo" data-e="undo" aria-label="Undo">${icon('undo')}</button><button class="back" id="edredo" data-e="redo" aria-label="Redo">${icon('redo')}</button><button id="edas" data-e="pop" data-v="as" aria-label="Play as" title="Play as"></button><button class="btn go" id="edplay" data-e="play">Try it</button></div><div id="edpop" role="group" hidden></div><p id="edmsg" class="note" role="status"></p><div id="edtools" role="group" aria-label="Tools">${TOOLS.map(t => `<button data-e="tool" data-v="${t[0]}">${icon(t[1])}<span>${t[2]}</span></button>`).join('')}</div><div id="edpanel"></div></div>`, 'editor');
    const p = $('edpad'); p.addEventListener('pointerdown', down); p.addEventListener('pointermove', moved); p.addEventListener('pointerup', up); p.addEventListener('pointercancel', up); p.addEventListener('pointerleave', () => { if (E && E.ghost) { E.ghost = null; E.dirty = true; } }); p.addEventListener('contextmenu', e => e.preventDefault()); p.addEventListener('wheel', e => { e.preventDefault(); Gfx.zoomAt(Math.exp(-e.deltaY * .0013), e.clientX, e.clientY); }, { passive: false });
    const root = document.querySelector('.edit');
    root.addEventListener('click', e => { const b = e.target.closest('[data-e]'); if (b && !b.disabled) { Snd.play('tap'); act(b.dataset.e, b.dataset.v); } });
    root.addEventListener('input', e => { const t = e.target; if (t.dataset.r) { set(t.dataset.r, t.value); const b = t.parentElement.querySelector('b'); b.textContent = say(+t.value, b.dataset.f); show(); } else if (t.id === 'edname') E.map.name = t.value; else if (t.dataset.t) set(t.dataset.t, t.value); });
    root.addEventListener('change', e => { const t = e.target; if (t.dataset.r) commit(); else if (t.dataset.c) { set(t.dataset.c, t.checked); commit(); } else if (t.dataset.s) { set(t.dataset.s, t.value); commit(); repaint(); Gfx.resetCam(); } else if (t.dataset.t || t.id === 'edname') commit('still'); });
    pad(); repaint(); panel(); top(); Gfx.resetCam();
  }
  function play() { store(); Workshop.trial({ ...clone(E.map), id: E.id }, E.as); }
  function leave() { store(); E = null; startDemo(); show2(); }
  const show2 = () => SCREENS.workshop();
  /** Fingers that were down when the game was put away never say that they left. */
  function letGo() { fingers.clear(); G = null; if (E) { E.rub = null; E.dirty = true; } }
  return { edit, pal, whole, letGo, resume: enter, leave, draw, key, back, layout: pad, store, get on() { return !!E && screen === 'editor'; }, get state() { return E; } };
})();
