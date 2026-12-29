/* editor.js - the map editor and the scenario editor.
 *
 * Both work on plain data in the file format (files.js) and draw it with the game's own renderer,
 * so what you see is what you play. A scenario is a map plus a goal, rivals, waves and events, so
 * its editor is the map editor with more tabs.
 *
 *   E.data   the map or scenario itself, always kept valid enough to save
 *   E.map    the map inside it
 *   items    everything on the map is addressed as { t: type, i: index, h: handle }, where the
 *            handle is an end, a centre, a gap... getP() and setP() read and move any of them
 *   symmetry works without links between items: when something is touched, its partners are
 *            whatever sits at the mirrored places at that moment
 */
const Editor = (() => {
  let E = null;
  const TOOLS = [['pick', 'pointer', 'Select'], ['sun', 'titan', 'Sun'], ['storm', 'ward', 'Storm'], ['well', 'well', 'Well'], ['gate', 'gate', 'Gate'], ['cur', 'gust', 'Current'], ['reef', 'reef', 'Reef'], ['ring', 'ringreef', 'Reef ring'], ['comet', 'comet', 'Comet'], ['fig', 'figure', 'Join', 'Constellation']];
  const KEY = { sun: 'suns', well: 'wells', gate: 'gates', cur: 'currents', reef: 'reefs', comet: 'comets', fig: 'figs' };
  const SYMS = [['', 'None'], ['lr', 'Left and right'], ['tb', 'Top and bottom'], ['half', 'Half turn'], ['four', 'Four corners'], ['three', 'Three way']];
  const SIZES = [[1200, 675, 'Small'], [1600, 900, 'Normal'], [2000, 1125, 'Large'], [2600, 1460, 'Huge'], [1240, 1120, 'Square']];
  const HINT = { pick: 'Tap or drag anything. Drag the sky to move around', sun: 'Tap to place a sun', storm: 'Tap to place a storm star', well: 'Tap to place a gravity well', gate: 'Drag from one end to the other', cur: 'Drag in the direction it flows', reef: 'Drag from one end to the other', ring: 'Drag outwards from the middle', comet: 'Drag along the path it flies', fig: 'Tap suns in order to join them. Tap the last one again to finish' };
  const clone = o => JSON.parse(JSON.stringify(o)), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const secs = b => Math.round(b * BEAT / TPS), clock = b => { const s = secs(b); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const SEG = { gate: 1, cur: 1, reef: 1, comet: 1 };

  // ---- reaching things ---------------------------------------------------------
  const arr = t => E.map[KEY[t]] || [];
  const sunPos = s => s.orb ? [s.orb.x + dcos(s.orb.a) * s.orb.r, s.orb.y + dsin(s.orb.a) * s.orb.r] : [s.x, s.y];
  function getP(q) {
    if (q.t === 'wave') return E.map.waves.from[q.i]; if (q.t === 'spot') { const d = E.data.script[q.i].do; return [d.x, d.y]; }
    const o = arr(q.t)[q.i]; if (q.t === 'sun') return q.h === 'c' ? [o.orb.x, o.orb.y] : sunPos(o); if (q.t === 'well') return [o.x, o.y];
    if (q.t === 'reef') { if (String(q.h)[0] === 'g') return o.gaps[+q.h.slice(1)].slice(0, 2); if (o.r) return q.h === 'r' ? [o.x + o.r, o.y] : [o.x, o.y]; }
    if (q.t === 'gate') return q.h === 'm' ? [(o[0] + o[2]) / 2, (o[1] + o[3]) / 2] : [o[q.h * 2], o[q.h * 2 + 1]];
    return q.h === 'm' ? [(o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2] : q.h ? [o.x2, o.y2] : [o.x1, o.y1];
  }
  function setP(q, x, y) {
    x = Math.round(x); y = Math.round(y); if (q.t === 'wave') { E.map.waves.from[q.i] = [x, y]; return; } if (q.t === 'spot') { const d = E.data.script[q.i].do; d.x = x; d.y = y; return; }
    const o = arr(q.t)[q.i], [px, py] = getP(q), dx = x - px, dy = y - py;
    if (q.t === 'sun') { if (q.h === 'c') { o.orb.x = x; o.orb.y = y; } else if (o.orb) { const cx = o.orb.x, cy = o.orb.y; o.orb.r = Math.round(Math.max(20, Math.hypot(x - cx, y - cy))); o.orb.a = turnTo(x - cx, y - cy); } else { o.x = x; o.y = y; } return; }
    if (q.t === 'well') { o.x = x; o.y = y; return; }
    if (q.t === 'reef') { if (String(q.h)[0] === 'g') { const g = o.gaps[+q.h.slice(1)], on = onReef(o, x, y); g[0] = on[0]; g[1] = on[1]; return; } if (o.r) { if (q.h === 'r') { const k = Math.max(60, Math.round(Math.hypot(x - o.x, y - o.y))) / o.r; o.r = Math.round(o.r * k); for (const g of o.gaps) { g[0] = Math.round(o.x + (g[0] - o.x) * k); g[1] = Math.round(o.y + (g[1] - o.y) * k); } } else { o.x = x; o.y = y; for (const g of o.gaps) { g[0] += dx; g[1] += dy; } } return; } }
    if (q.t === 'gate') { if (q.h === 'm') { o[0] += dx; o[1] += dy; o[2] += dx; o[3] += dy; } else { o[q.h * 2] = x; o[q.h * 2 + 1] = y; } return; }
    if (q.h === 'm') { o.x1 += dx; o.x2 += dx; o.y1 += dy; o.y2 += dy; for (const g of o.gaps || []) { g[0] += dx; g[1] += dy; } } else { if (q.h) { o.x2 = x; o.y2 = y; } else { o.x1 = x; o.y1 = y; } for (const g of o.gaps || []) [g[0], g[1]] = onReef(o, g[0], g[1]); }
  }
  /** The angle of a direction, in turns, matching the rules' own sine. */
  function turnTo(x, y) { let b = 0, bd = 9; const r = Math.hypot(x, y) || 1; for (let i = 0; i < 720; i++) { const a = i / 720, d = Math.abs(dcos(a) - x / r) + Math.abs(dsin(a) - y / r); if (d < bd) { bd = d; b = a; } } return Math.round(b * 1000) / 1000; }
  function onReef(o, x, y) { if (o.r) { const d = Math.hypot(x - o.x, y - o.y) || 1; return [Math.round(o.x + (x - o.x) / d * o.r), Math.round(o.y + (y - o.y) / d * o.r)]; } const ex = o.x2 - o.x1, ey = o.y2 - o.y1, u = Math.max(0, Math.min(1, ((x - o.x1) * ex + (y - o.y1) * ey) / (ex * ex + ey * ey || 1))); return [Math.round(o.x1 + ex * u), Math.round(o.y1 + ey * u)]; }
  const segDist = (p, a, b) => { const ex = b[0] - a[0], ey = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (ex * ex + ey * ey || 1))); return len(p, [a[0] + ex * u, a[1] + ey * u]); };

  /** Every point that can be grabbed: [item, reach in screen pixels]. */
  function handles() {
    const H = [], m = E.map; const s = E.sel; if (s && s.t === 'sun' && m.suns[s.i] && m.suns[s.i].orb) H.push([{ t: 'sun', i: s.i, h: 'c' }, 20]);
    arr('reef').forEach((o, i) => { (o.gaps || []).forEach((_, k) => H.push([{ t: 'reef', i, h: 'g' + k }, 22])); if (o.r) H.push([{ t: 'reef', i, h: 'r' }, 20]); });
    for (const t of ['gate', 'cur', 'reef', 'comet']) arr(t).forEach((o, i) => { if (!o.r) for (const h of [0, 1]) H.push([{ t, i, h }, t === 'gate' ? 28 : 20]); });
    arr('well').forEach((_, i) => H.push([{ t: 'well', i }, 28])); if (E.kind === 'scenario') { if (m.waves) m.waves.from.forEach((_, i) => H.push([{ t: 'wave', i }, 24])); if (E.tab === 'events') E.data.script.forEach((e, i) => { if (e.do.k === 'flock') H.push([{ t: 'spot', i }, 24]); }); }
    return H;
  }
  function hit(x, y) {
    const w = Gfx.toWorld(x, y), p = [w.x, w.y], k = 1 / Gfx.cam.s; let b = null, bd = 1e9; const near = (q, reach) => { const d = len(p, getP(q)); if (d < reach && d / reach < bd) { bd = d / reach; b = q; } };
    // with a tool in hand, a tap near something means "here", not "this"
    const pick = E.tool === 'pick'; for (const [q, r] of handles()) near(q, r * k * (pick ? 1 : .6)); E.map.suns.forEach((s, i) => near({ t: 'sun', i }, Math.max(26 * k, (s.storm ? 26 : RULES.radius[s.titan ? 4 : s.z] * 1.25)))); if (b || !pick) return b;
    for (const t of ['gate', 'cur', 'reef', 'comet']) for (let i = 0; i < arr(t).length; i++) { const o = arr(t)[i]; if (o.r ? Math.abs(len(p, [o.x, o.y]) - o.r) < 16 * k : segDist(p, getP({ t, i, h: 0 }), getP({ t, i, h: 1 })) < Math.max(14 * k, t === 'cur' ? o.w : 0)) return { t, i, h: 'm' }; }
    for (let i = 0; i < arr('fig').length; i++) { const f = arr('fig')[i]; for (let j = 0; j + 1 < f.s.length; j++) if (segDist(p, sunPos(E.map.suns[f.s[j]]), sunPos(E.map.suns[f.s[j + 1]])) < 10 * k) return { t: 'fig', i }; }
    return null;
  }

  // ---- symmetry ------------------------------------------------------------------
  function turns() {
    const { w, h } = E.map, lr = p => [w - p[0], p[1]], tb = p => [p[0], h - p[1]], half = p => [w - p[0], h - p[1]], third = k => p => { const c = Math.cos(k * 2.0944), s = Math.sin(k * 2.0944), x = p[0] - w / 2, y = p[1] - h / 2; return [w / 2 + x * c - y * s, h / 2 + x * s + y * c]; };
    return { '': [], lr: [lr], tb: [tb], half: [half], four: [lr, half, tb], three: [third(1), third(2)] }[E.sym] || [];
  }
  const isSeg = q => SEG[q.t] && !(q.t === 'reef' && arr('reef')[q.i].r);
  const other = q => ({ ...q, h: q.h === 0 ? 1 : 0 });
  /** What sits at the mirrored places of an item: [{ q, T }]. An item can be its own partner, on an axis. */
  function partners(q) {
    const out = []; if (q.t === 'wave' || q.t === 'spot' || q.t === 'fig' || (q.t === 'sun' && E.map.suns[q.i].orb)) return out; const p = getP(q), me = arr(q.t)[q.i];
    for (const T of turns()) {
      const to = T(p); let best = null, bd = 6;
      arr(q.t).forEach((o, i) => { if (q.t === 'sun' && (o.orb || !!o.storm !== !!me.storm)) return; if (q.t === 'reef' && !!o.r !== !!me.r) return; const hs = isSeg({ t: q.t, i }) && q.h !== 'm' && String(q.h)[0] !== 'g' ? [0, 1] : String(q.h)[0] === 'g' ? (o.gaps || []).map((_, k) => 'g' + k) : [q.h]; for (const h of hs) { const c = { t: q.t, i, h }, d = len(getP(c), to); if (d < bd && (hs.length < 2 || String(q.h)[0] === 'g' || len(getP(other(c)), T(getP(other(q)))) < 6)) { bd = d; best = c; } } });
      if (best) out.push({ q: best, T });
    }
    return out;
  }
  const sameQ = (a, b) => a.t === b.t && a.i === b.i && a.h === b.h;
  function move(q, x, y, P) {
    if (q.t === 'reef' && q.h === 'r') { setP(q, x, y); const o = arr('reef')[q.i]; for (const { q: c } of P) if (c.i !== q.i) { const g = arr('reef')[c.i]; setP(c, g.x + o.r, g.y); } return; }
    let p = [x, y]; for (const k of P) if (sameQ(k.q, q)) { const m = k.T(p); p = [(p[0] + m[0]) / 2, (p[1] + m[1]) / 2]; }
    setP(q, p[0], p[1]); for (const k of P) if (!sameQ(k.q, q)) { const m = k.T(p); setP(k.q, m[0], m[1]); }
  }
  const snap = v => E.snap ? Math.round(v / 20) * 20 : Math.round(v);
  function snapped(x, y) { const m = E.map; let a = snap(x), b = snap(y); if (E.snap) { if (Math.abs(x - m.w / 2) < 14) a = m.w / 2; if (Math.abs(y - m.h / 2) < 14) b = m.h / 2; } return [Math.max(20, Math.min(m.w - 20, a)), Math.max(20, Math.min(m.h - 20, b))]; }

  // ---- changing things --------------------------------------------------------------
  const full = t => arr(t).length >= Files.LIMIT[KEY[t]];
  function add(t, make, pts) {
    // pts: the points that place it; make(points) builds the item. Mirrored copies come along.
    if (full(t)) { toast('A map holds up to ' + Files.LIMIT[KEY[t]] + ' of these'); return null; } const A = E.map[KEY[t]] = E.map[KEY[t]] || [], sets = [pts], first = A.length;
    for (const T of turns()) { const s = pts.map(T); if (sets.every(q => q.some((p, i) => len(p, s[i]) > 40) && !(q.length === 2 && len(q[0], s[1]) < 40 && len(q[1], s[0]) < 40))) sets.push(s); else if (sets.length === 1 && pts.length === 1) { sets[0] = [[(pts[0][0] + s[0][0]) / 2, (pts[0][1] + s[0][1]) / 2]]; } }
    for (const s of sets) if (A.length < Files.LIMIT[KEY[t]]) A.push(make(s.map(p => p.map(Math.round)))); return { t, i: first };
  }
  function remove(q) {
    if (!q) return; const go = [q, ...partners(q).map(p => p.q)], done = new Set(); if (q.t === 'wave') { E.map.waves.from.splice(q.i, 1); if (!E.map.waves.from.length) delete E.map.waves; }
    else if (q.t === 'spot') return; else if (String(q.h)[0] === 'g') { const by = {}; for (const g of go) (by[g.i] = by[g.i] || new Set()).add(+g.h.slice(1)); for (const i in by) arr('reef')[i].gaps = arr('reef')[i].gaps.filter((_, k) => !by[i].has(k)); }
    else for (const g of go.sort((a, b) => b.i - a.i)) if (!done.has(g.i)) { done.add(g.i); if (g.t === 'sun') dropSun(g.i); else { arr(g.t).splice(g.i, 1); if (!arr(g.t).length && g.t !== 'fig') delete E.map[KEY[g.t]]; } }
    E.sel = null; commit();
  }
  /** Take a sun out and keep everything that counted on its number right. */
  function dropSun(i) {
    const m = E.map, fix = j => j > i ? j - 1 : j; m.suns.splice(i, 1); m.figs = m.figs.map(f => ({ ...f, s: f.s.filter(j => j !== i).map(fix) })).filter(f => f.s.length > 1); if (E.kind !== 'scenario') return; const d = E.data;
    if (d.goal && d.goal.suns) d.goal.suns = d.goal.suns.filter(j => j !== i).map(fix); d.script = d.script.filter(e => e.when.sun !== i && e.do.sun !== i); for (const e of d.script) { if (e.when.sun != null) e.when.sun = fix(e.when.sun); if (e.do.sun != null) e.do.sun = fix(e.do.sun); }
  }
  /** Something changed for good: remember it for undo, save it, show it. */
  function commit(quiet) { const now = JSON.stringify(E.data); if (now !== E.last) { E.undo.push(E.last); if (E.undo.length > 80) E.undo.shift(); E.redo.length = 0; E.last = now; clearTimeout(E.timer); E.timer = setTimeout(store, 500); } show(); if (!quiet) panel(); top(); }
  function store() { if (!E) return; clearTimeout(E.timer); const L = Save.d[E.kind + 's'], x = { ...clone(E.data), id: E.id }, i = L.findIndex(q => q.id === E.id); if (i >= 0) { if (L[i].got) x.got = L[i].got; L[i] = x; } else L.push(x); Save.put(); }
  function step(from, to) { if (!from.length) return; to.push(E.last); E.last = from.pop(); E.data = JSON.parse(E.last); bind(); E.sel = null; E.fig = -1; repaint(); panel(); top(); clearTimeout(E.timer); E.timer = setTimeout(store, 500); Snd.play('tap'); }
  function bind() { E.map = E.kind === 'scenario' ? E.data.map : E.data; E.map.figs = E.map.figs || []; }

  /** What still stops this from being played, or ''. */
  function problem() {
    const m = E.map, homes = Files.players(m), S = m.suns, top = Math.max(-1, ...S.map(s => s.o == null ? -1 : s.o));
    for (let i = 0; i < S.length; i++) for (let j = 0; j < i; j++) if (!S[i].orb && !S[j].orb && len([S[i].x, S[i].y], [S[j].x, S[j].y]) < rad(S[i]) + rad(S[j]) + 12) { E.clash = [i, j]; return 'Two suns are too close together'; } E.clash = null;
    if (E.kind === 'map') { if (homes < 2) return 'Give at least two players a sun to start from'; if (top + 1 > homes) return `Player ${top + 1} has a sun, but player ${homes + 1} has none`; return ''; }
    const d = E.data; if (homes < 1) return 'Give yourself a sun to start from'; for (let i = 1; i <= d.bots.length; i++) if (!S.some(s => s.o === i) && !d.script.some(e => (e.do.k === 'flock' || e.do.k === 'sun') && e.do.p === i)) return `Rival ${i} has no sun`; if (top > d.bots.length) return 'A sun belongs to a rival who is not in the match';
    if (!d.goal && !d.bots.length && !d.script.some(e => e.do.k === 'win')) return 'There is nothing to win yet. Add a rival or choose a goal'; if (d.goal && d.goal.k === 'comets' && !(m.comets || []).length) return 'The goal needs a comet'; if (d.goal && d.goal.k === 'hold' && d.goal.suns.some(i => S[i].o !== 0)) return 'The suns to hold must be yours from the start'; return '';
  }
  const rad = s => s.storm ? 24 : RULES.radius[s.titan ? 4 : s.z];

  // ---- drawing -------------------------------------------------------------------------
  const pal = o => [Save.d.color, ...[2, 1, 3, 4, 0, 5].filter(c => c !== Save.d.color)][o];
  /** Hand the map to the renderer. The birds stay in their eggs: only their number is shown. */
  function show() {
    const m = { ...E.map, waves: null }, sim = E.sim; sim.map = m; sim.suns = m.suns.map((s, i) => sim._makeSun({ ...s, n: 0 }, i)); sim.figs = m.figs.map(f => ({ n: f.n, s: f.s, own: -1 })); sim.cnt = new Int32Array(sim.suns.length * MAX_PLAYERS); Gfx.refresh(m); E.dirty = true;
    const ev = E.tab === 'events'; E.view.labels = m.suns.map((s, i) => ({ t: ev && !s.storm ? String(i + 1) : s.o != null ? String(s.n) : '', up: [] })); E.view.sel = new Set(E.sel && E.sel.t === 'sun' ? [E.sel.i] : []); const g = E.kind === 'scenario' && E.data.goal; E.view.goal = g && g.suns || null;
  }
  function repaint() { E.sim.map = E.map; Gfx.setMap({ ...E.map, waves: null, name: '' }, E.map.sky || 0); E.size = E.map.w + 'x' + E.map.h + '/' + E.map.sky; show(); }
  function pad() { const p = innerHeight > innerWidth; Gfx.setPad(p ? { t: 104, b: innerHeight * .42, l: 8, r: 8 } : E.map.waves ? { t: 84, b: 34, l: 134, r: 298 } : { t: 58, b: 8, l: 108, r: 272 }); }
  function draw(dt, raw) { E.view.raw = raw; Gfx.draw(E.sim, E.view, dt); const c = Gfx.cam, k = [c.x, c.y, c.s, innerWidth, innerHeight].map(v => v.toFixed(2)).join(); if (E.dirty || k !== E.cam) { E.cam = k; E.dirty = false; overlay(); } }
  /** Thin guides over the picture: borders, axes, handles. */
  function overlay() {
    const el = $('edlines'); if (!el) return; const m = E.map, S = (x, y) => { const p = Gfx.toScreen(x, y); return [p.x.toFixed(1), p.y.toFixed(1)]; }, path = (pts, c, x = '') => `<polyline points="${pts.map(p => S(...p).join()).join(' ')}" class="${c}" ${x}/>`, dot = (p, r, c, t) => { const [x, y] = S(...p); return `<circle cx="${x}" cy="${y}" r="${r}" class="${c}"/>${t ? `<text x="${x}" y="${+y + 5}">${esc(t)}</text>` : ''}`; };
    let o = path([[0, 0], [m.w, 0], [m.w, m.h], [0, m.h], [0, 0]], 'rim'); const y2 = E.sym === 'tb' || E.sym === 'four', x2 = E.sym === 'lr' || E.sym === 'four'; if (x2) o += path([[m.w / 2, 0], [m.w / 2, m.h]], 'axis'); if (y2) o += path([[0, m.h / 2], [m.w, m.h / 2]], 'axis'); if (E.sym === 'half' || E.sym === 'three') o += dot([m.w / 2, m.h / 2], 5, 'axisdot');
    const on = q => E.sel && E.sel.t === q.t && E.sel.i === q.i ? ' on' : '';
    m.suns.forEach((s, i) => { if (s.orb) o += `<ellipse cx="${S(s.orb.x, s.orb.y)[0]}" cy="${S(s.orb.x, s.orb.y)[1]}" rx="${s.orb.r * Gfx.cam.s}" ry="${s.orb.r * Gfx.cam.s}" class="orbit${on({ t: 'sun', i })}"/>`; });
    for (const t of ['cur', 'reef', 'comet']) arr(t).forEach((c, i) => { if (t === 'comet') { const n = 24, P = Array.from({ length: n + 1 }, (_, k) => [c.x1 + (c.x2 - c.x1) * k / n, c.y1 + (c.y2 - c.y1) * k / n + dsin(k / n / 2) * (c.bow || 0)]); o += path(P, 'way' + on({ t, i })); } else if (on({ t, i })) o += c.r ? `<circle cx="${S(c.x, c.y)[0]}" cy="${S(c.x, c.y)[1]}" r="${c.r * Gfx.cam.s}" class="way on"/>` : path([[c.x1, c.y1], [c.x2, c.y2]], 'way on'); });
    arr('gate').forEach((g, i) => { if (on({ t: 'gate', i })) o += path([[g[0], g[1]], [g[2], g[3]]], 'way on'); });
    for (const [q] of handles()) { if (q.t === 'well') { if (on(q)) o += dot(getP(q), 30, 'halo'); continue; } const c = q.t === 'comet' ? (q.h ? 'end tip' : 'end') : q.h === 'c' ? 'mid' : 'end'; o += dot(getP(q), q.t === 'wave' || q.t === 'spot' ? 14 : 7, (q.t === 'wave' ? 'wave' : q.t === 'spot' ? 'spot' : c) + on(q), q.t === 'wave' ? 'W' : q.t === 'spot' ? String(E.data.script[q.i].do.p ? 'R' : 'Y') : ''); }
    if (E.clash) for (const i of E.clash) if (m.suns[i]) o += `<circle cx="${S(...sunPos(m.suns[i]))[0]}" cy="${S(...sunPos(m.suns[i]))[1]}" r="${rad(m.suns[i]) * Gfx.cam.s * 1.5}" class="bad"/>`;
    if (E.fig >= 0 && m.figs[E.fig]) for (const i of m.figs[E.fig].s) o += `<circle cx="${S(...sunPos(m.suns[i]))[0]}" cy="${S(...sunPos(m.suns[i]))[1]}" r="${rad(m.suns[i]) * Gfx.cam.s * 1.6}" class="halo"/>`;
    if (E.rub) o += path(E.rub.ring ? Array.from({ length: 49 }, (_, k) => [E.rub.a[0] + Math.cos(k * .1309) * len(E.rub.a, E.rub.b), E.rub.a[1] + Math.sin(k * .1309) * len(E.rub.a, E.rub.b)]) : [E.rub.a, E.rub.b], 'way on'); el.innerHTML = o;
  }

  // ---- the panel on the right --------------------------------------------------------------
  const seg = (k, opts, v) => `<div class="seg fit">${opts.map(o => `<button data-e="${k}" data-v="${o[0]}" aria-pressed="${String(o[0]) === String(v)}" ${o[2] ? `aria-label="${o[2]}" title="${o[2]}"` : ''}>${o[1]}</button>`).join('')}</div>`;
  const range = (k, t, lo, hi, st, v, f) => `<label class="rg"><span>${t}<b data-f="${f || ''}">${say(v, f)}</b></span><input type="range" data-r="${k}" min="${lo}" max="${hi}" step="${st}" value="${v}"></label>`;
  const say = (v, f) => f === 'time' ? clock(v) : f === 'sec' ? Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0') : f === 'pct' ? Math.round(v * 100) + '%' : f === 'beats' ? (v * BEAT / TPS).toFixed(v < 13 ? 1 : 0) + ' s' : v;
  const tick = (k, t, v) => `<label class="ck"><input type="checkbox" data-c="${k}" ${v ? 'checked' : ''}><span>${t}</span></label>`;
  const field = (k, t, v, n) => `<label class="f">${t}<input type="text" data-t="${k}" maxlength="${n}" value="${esc(v || '')}" autocomplete="off"></label>`;
  const pickOpt = (k, t, v, opts) => `<label class="f">${t}<select data-s="${k}">${opts.map(o => `<option value="${o[0]}" ${String(o[0]) === String(v) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
  const who = () => E.kind === 'map' ? [['', 'None'], ...[0, 1, 2, 3].map(i => [i, `<i class="pd" style="--c:${Gfx.HEX[pal(i)]}"></i>`, 'Player ' + (i + 1)])] : [['', 'None'], [0, 'You'], ...E.data.bots.map((_, i) => [i + 1, `<i class="pd" style="--c:${Gfx.HEX[pal(i + 1)]}"></i>`, 'Rival ' + (i + 1)])];
  const names = () => [[0, 'You'], ...E.data.bots.map((_, i) => [i + 1, 'Rival ' + (i + 1)])], sunList = () => E.map.suns.map((s, i) => [i, 'Sun ' + (i + 1), s.storm]).filter(s => !s[2]);
  const del = t => `<button class="btn small" data-e="del">Delete ${t}</button>`;
  function selPanel() {
    const q = E.sel, o = q.t === 'wave' ? 1 : arr(q.t)[q.i]; if (!o) return ''; const sc = E.kind === 'scenario';
    switch (q.t) {
      case 'sun': if (o.storm) return `<h3>Storm star</h3><p class="note">Throws out a ring that burns birds in flight.</p>${range('storm', 'Time between rings', 4, 60, 1, o.storm, 'beats')}${range('reach', 'Reach', 80, 700, 10, o.reach || RULES.stormReach)}${range('off', 'First ring', 0, o.storm - 1, 1, o.off || 0, 'beats')}${del('storm star')}`;
        return `<h3>Sun ${q.i + 1}</h3><p class="lb">Belongs to</p>${seg('o', who(), o.o == null ? '' : o.o)}<p class="lb">Size</p>${seg('z', [[1, 'Small'], [2, 'Medium'], [3, 'Large'], ...(sc && o.o != null ? [[4, 'Titan']] : [])], o.titan ? 4 : o.z)}${o.o != null ? range('n', 'Birds at the start', 0, 200, 2, o.n) : ''}${o.titan ? range('titan', 'Health', 50, 1000, 10, o.titan) + range('pulse', 'Rings', 0, 60, 1, o.pulse || 0) : o.o != null && o.z > 1 ? `<p class="lb">Level</p>${seg('l', [1, 2, 3].slice(0, o.z).map(v => [v, v]), o.l || 1)}` : ''}
          <p class="lb">Attunement</p>${seg('a', [[0, 'None'], ...ATTS.slice(1).map((a, i) => [i + 1, icon(a.i), a.n + ', ' + a.d])], o.a || 0)}${sc ? tick('mark', 'Part of the goal', E.data.goal && E.data.goal.suns && E.data.goal.suns.includes(q.i)) : ''}
          ${tick('tide', 'Sleeps half the time', o.tide)}${o.tide ? range('tp', 'Awake and asleep for', 4, 60, 1, o.tide.p / 2, 'beats') + tick('to', 'Asleep first', o.tide.o >= o.tide.p / 2) : ''}${tick('orb', 'Circles a point', o.orb)}${o.orb ? range('ow', 'Speed', -40, 40, 1, Math.round(o.orb.w * 1000)) + '<p class="note">Drag the small circle to move the point.</p>' : ''}<div class="row">${del('sun')}</div>`;
      case 'well': return `<h3>Gravity well</h3><p class="note">Pulls flocks in. Birds that touch the middle are gone.</p>${del('well')}`;
      case 'gate': return `<h3>Gate</h3><p class="note">Birds that enter one end come out of the other. Drag the ends.</p>${del('gate')}`;
      case 'cur': return `<h3>Current</h3><p class="note">Hurries birds along, and slows those going the other way.</p>${range('w', 'Width', 12, 90, 2, o.w)}<div class="row"><button class="btn small" data-e="flip">Turn around</button>${del('current')}</div>`;
      case 'reef': return `<h3>Reef</h3><p class="note">Part of every flock that crosses is lost, except through a gap.</p>${range('loss', 'Birds lost', .05, 1, .05, o.loss, 'pct')}${String(q.h)[0] === 'g' ? range('gap', 'Width of this gap', 24, 160, 4, o.gaps[+q.h.slice(1)][2]) + '<button class="btn small" data-e="del">Close this gap</button>' : `<div class="row"><button class="btn small" data-e="gap+" ${o.gaps.length >= Files.LIMIT.gaps ? 'disabled' : ''}>Add a gap</button>${del('reef')}</div>`}`;
      case 'comet': return `<h3>Comet</h3><p class="note">Whoever catches it gets 30 birds and power charge.</p>${range('first', 'First appears at', 1, 400, 1, o.first, 'time')}${range('every', 'Comes back every', 20, 300, 1, o.every, 'time')}${range('last', 'Crosses in', 8, Math.min(120, o.every), 1, Math.min(o.last, o.every), 'beats')}${range('bow', 'Curve', -400, 400, 10, o.bow || 0)}<div class="row"><button class="btn small" data-e="flip">Turn around</button>${del('comet')}</div>`;
      case 'fig': return `<h3>Constellation</h3><p class="note">Hold every sun in it and they all hatch 30% faster.</p>${field('fn', 'Name', o.n, 24)}<div class="row"><button class="btn small" data-e="fig">Change its suns</button>${del('constellation')}</div>`;
      case 'wave': return `<h3>Entry point</h3><p class="note">Wild flocks come in here.</p>${del('entry point')}`;
    }
    return '';
  }
  const mapPanel = () => { const m = E.map, z = SIZES.find(s => s[0] === m.w && s[1] === m.h); return `${E.kind === 'map' ? `<p class="lb">${Files.players(m) > 1 ? `For up to ${Files.players(m)} players` : 'No players yet'}</p>` : ''}${pickOpt('sym', 'Symmetry', E.sym, SYMS)}${pickOpt('size', 'Size', z ? SIZES.indexOf(z) : 'x', [...SIZES.map((s, i) => [i, s[2]]), ...(z ? [] : [['x', `${m.w} by ${m.h}`]])])}<p class="lb">Backdrop</p><div class="skies">${Skies.LIST.map((s, i) => `<button data-e="sky" data-v="${i}" aria-pressed="${m.sky === i}" aria-label="${s.name}" title="${s.name}" style="background-image:url(${Gfx.thumb(i, 160, 90)})"></button>`).join('')}</div>${tick('snap', 'Snap to a grid', E.snap)}${tick('still', 'Suns do not hatch birds', m.still)}${E.kind === 'scenario' ? tick('fog', 'Darkness: rivals are hidden until close', m.fog) : ''}`; };
  function goalPanel() {
    const d = E.data, g = d.goal, k = g ? g.k : ''; return `${pickOpt('goal', 'To win', k, [['', 'Beat every rival'], ['take', 'Take the marked suns'], ['hold', 'Keep the marked suns for a time'], ['survive', 'Still have a sun after a time'], ['light', 'Light every sun in time'], ['comets', 'Catch comets']])}${k === 'take' || k === 'hold' ? '<p class="note">Tap suns to mark them.</p>' : ''}${g && g.beats ? range('beats', 'Time', 20, 900, 5, g.beats, 'time') : ''}${k === 'comets' ? range('gn', 'Comets', 1, 12, 1, g.n) : ''}
    <label class="f">What to tell the player<textarea data-t="brief" maxlength="280" rows="4">${esc(d.brief)}</textarea></label>${range('par', 'Time for the second medal', 30, 1200, 10, d.par, 'sec')}${range('cap', 'Most birds per player', 100, 2500, 100, d.cap)}${field('by', 'Made by', d.by, 20)}`;
  }
  const rivalPanel = () => { const d = E.data, max = E.map.waves ? 2 : 3; return `${d.bots.map((b, i) => `<div class="riv"><div class="row"><i class="pd" style="--c:${Gfx.HEX[pal(i + 1)]}"></i><b>Rival ${i + 1}</b><button class="x" data-e="bot-" data-v="${i}" aria-label="Remove rival ${i + 1}">${icon('x')}</button></div><select data-s="lv${i}" aria-label="Skill">${Bots.LEVELS.map((l, k) => `<option value="${k}" ${b.level === k ? 'selected' : ''}>${l.name}</option>`).join('')}</select><select data-s="tm${i}" aria-label="Side">${['On your side', 'Side B', 'Side C', 'Side D'].map((t, k) => `<option value="${k}" ${b.team === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`).join('') || '<p class="note">No rivals. Give the player a goal, or wild flocks to hold off.</p>'}<button class="btn small" data-e="bot+" ${d.bots.length >= max ? 'disabled' : ''}>Add a rival</button><p class="note">Rivals on the same side work together.</p>`; };
  const wavePanel = () => { const w = E.map.waves; return `${tick('waves', 'Wild flocks attack', w)}${w ? `<p class="note">They put suns out. Tap the map to add places they come from.</p>${range('wfirst', 'First flock at', 4, 300, 1, w.first, 'time')}${range('wevery', 'Then every', 4, 120, 1, w.every, 'beats')}${range('wn', 'Birds in the first', 1, 120, 1, w.n)}${range('wadd', 'More each time', 0, 40, 1, w.add)}${tick('wall', 'From every side at once', w.all)}${tick('wtough', 'Birds take two hits', w.tough)}` : '<p class="note">Flocks without a home that come in from the edge of the map.</p>'}`; };
  function eventPanel() {
    const S = E.data.script, W = [['beat', 'At a time'], ['own', 'When you hold a sun'], ['lost', 'When you lose a sun'], ['suns', 'When you hold a number of suns'], ['birds', 'When you have a number of birds'], ['out', 'When a rival is beaten']], A = [['say', 'Show a message'], ['flock', 'Send in a flock'], ['sun', 'Give a sun to someone'], ['charge', 'Change power charge'], ['win', 'Win'], ['lose', 'Lose']];
    const none = !E.map.suns.some(s => !s.storm), sel = (k, v, o) => `<select data-s="${k}">${o.map(x => `<option value="${x[0]}" ${String(x[0]) === String(v) ? 'selected' : ''}>${esc(x[1])}</option>`).join('')}</select>`;
    return `${S.map((e, i) => { const w = e.when, d = e.do, k = 'e' + i + '.'; return `<div class="evt"><div class="row"><b>Event ${i + 1}</b><button class="x" data-e="ev-" data-v="${i}" aria-label="Remove event ${i + 1}">${icon('x')}</button></div>${sel(k + 'when', w.k, W)}${w.k === 'beat' ? range(k + 'n', 'Time', 1, 900, 1, w.n, 'time') + tick(k + 'rep', 'Again and again', e.every) + (e.every ? range(k + 'every', 'Every', 4, 300, 1, e.every, 'time') : '') : w.k === 'suns' ? range(k + 'n', 'Suns', 1, 30, 1, w.n) : w.k === 'birds' ? range(k + 'n', 'Birds', 10, 1000, 10, w.n) : w.k === 'out' ? sel(k + 'wp', w.p, names().slice(1)) : sel(k + 'wsun', w.sun, sunList())}
      ${sel(k + 'do', d.k, A)}${d.k === 'say' ? `<input type="text" data-t="${k}text" maxlength="90" value="${esc(d.text)}" placeholder="Message" aria-label="Message">` : ''}${d.k === 'flock' ? sel(k + 'p', d.p, names()) + range(k + 'dn', 'Birds', 1, 200, 1, d.n) + '<p class="note">Drag its marker on the map to where it arrives.</p>' : ''}${d.k === 'sun' ? sel(k + 'dsun', d.sun, sunList()) + sel(k + 'p', d.p, [[-1, 'Nobody: it goes out'], ...names()]) + (d.p >= 0 ? range(k + 'l', 'Level', 1, 3, 1, d.l) : '') : ''}${d.k === 'charge' ? sel(k + 'p', d.p, names()) + range(k + 'dn', 'Charge', -100, 100, 5, d.n) : ''}</div>`; }).join('')}
      <button class="btn small" data-e="ev+" ${none || S.length >= Files.LIMIT.script ? 'disabled' : ''}>Add an event</button><p class="note">Sun numbers are shown on the map while this tab is open.</p>`;
  }
  function panel() {
    const el = $('edpanel'); if (!el) return; const tabs = E.kind === 'scenario' ? [['map', 'Map'], ['goal', 'Goal'], ['rivals', 'Rivals'], ['waves', 'Flocks'], ['events', 'Events']] : []; const at = el.scrollTop, key = E.tab + JSON.stringify(E.sel); const body = E.sel ? `<button class="done" data-e="unsel">${icon('back')} Done</button>` + selPanel() : E.tab === 'goal' ? goalPanel() : E.tab === 'rivals' ? rivalPanel() : E.tab === 'waves' ? wavePanel() : E.tab === 'events' ? eventPanel() : mapPanel();
    el.innerHTML = (tabs.length && !E.sel ? `<div class="tabs" role="group" aria-label="Parts of the scenario">${tabs.map(t => `<button data-e="tab" data-v="${t[0]}" aria-pressed="${E.tab === t[0]}">${t[1]}</button>`).join('')}</div>` : '') + body; el.scrollTop = key === E.panelKey ? at : 0; E.panelKey = key;
  }
  function top() {
    if (!$('edtop')) return; const p = problem(); $('edundo').disabled = !E.undo.length; $('edredo').disabled = !E.redo.length; $('edplay').disabled = !!p; $('edmsg').textContent = p || HINT[E.tool]; $('edmsg').classList.toggle('err', !!p); for (const b of $('edtools').children) b.setAttribute('aria-pressed', b.dataset.v === E.tool); E.dirty = true;
  }

  // ---- what the panel's controls do --------------------------------------------------------------
  const selected = () => { const q = E.sel; return [arr(q.t)[q.i], ...partners(q).map(p => p.q).filter(c => c.i !== q.i).map(c => arr(c.t)[c.i])]; };
  /** Change one value. `v` is always a string or a boolean from a control. */
  function set(k, v) {
    const m = E.map, d = E.data, n = +v, ev = /^e(\d+)\.(.+)$/.exec(k); if (ev) return setEvent(d.script[+ev[1]], ev[2], v);
    switch (k) {
      case 'sym': E.sym = v; E.dirty = true; return; case 'snap': E.snap = !!v; return;
      case 'size': { if (v === 'x') return; const [w, h] = SIZES[n]; resize(w, h); return; } case 'sky': m.sky = n; return; case 'still': case 'fog': if (v) m[k] = true; else delete m[k]; return;
      case 'by': case 'brief': d[k] = v; return; case 'par': case 'cap': d[k] = n; return; case 'beats': d.goal.beats = n; return; case 'gn': d.goal.n = n; return;
      case 'goal': d.goal = v === 'take' || v === 'hold' ? { k: v, suns: (d.goal && d.goal.suns) || m.suns.map((s, i) => [s, i]).filter(([s]) => v === 'hold' ? s.o === 0 : s.o > 0).slice(0, 1).map(x => x[1]), ...(v === 'hold' ? { beats: 150 } : {}) } : v === 'comets' ? { k: v, n: 3 } : v ? { k: v, beats: v === 'light' ? 120 : 200 } : null; return;
      case 'waves': if (v) { m.waves = { first: 20, every: 20, n: 12, add: 4, from: [[-40, Math.round(m.h / 2)]] }; if (d.bots.length > 2) { d.bots.length = 2; m.suns.forEach(s => { if (s.o === 3) disown(s); }); } } else delete m.waves; return;
      case 'wfirst': case 'wevery': case 'wn': case 'wadd': m.waves[k.slice(1)] = n; return; case 'wall': case 'wtough': if (v) m.waves[k.slice(1)] = true; else delete m.waves[k.slice(1)]; return;
      case 'mark': { const i = E.sel.i; mark(i, !!v); return; } case 'fn': arr('fig')[E.sel.i].n = v || 'The Constellation'; return;
      case 'gap': { const q = E.sel; for (const c of [q, ...partners(q).map(p => p.q)]) arr('reef')[c.i].gaps[+c.h.slice(1)][2] = n; return; }
    }
    const lv = /^(lv|tm)(\d)$/.exec(k); if (lv) { d.bots[+lv[2]][lv[1] === 'lv' ? 'level' : 'team'] = n; return; }
    if (!E.sel) return; const L = selected();
    if (k === 'o') { const P = E.kind === 'map' ? partners(E.sel).filter(p => p.q.i !== E.sel.i) : []; const give = (s, o) => { if (o == null) disown(s); else { s.o = o; if (s.n == null) s.n = 24; } }; give(L[0], v === '' ? null : n); P.forEach((p, i) => give(m.suns[p.q.i], v === '' ? null : (n + i + 1) % (P.length + 1))); return; }
    for (const s of L) switch (k) {
      case 'z': if (n === 4) { s.z = 3; delete s.l; s.titan = s.titan || 300; } else { delete s.titan; delete s.pulse; if (!s.storm) delete s.reach; s.z = n; if (s.l > n) s.l = n; } break;
      case 'l': if (n > 1) s.l = n; else delete s.l; break; case 'a': if (n) s.a = n; else delete s.a; break; case 'pulse': if (n >= 6) { s.pulse = n; s.off = Math.min(s.off || 0, n - 1); } else { delete s.pulse; delete s.off; } break;
      case 'tide': if (v) s.tide = { p: 32, o: 0 }; else delete s.tide; break; case 'tp': s.tide = { p: n * 2, o: s.tide.o ? n : 0 }; break; case 'to': s.tide.o = v ? s.tide.p / 2 : 0; break;
      case 'orb': if (v) { const cx = m.w / 2, cy = m.h / 2, r = Math.hypot(s.x - cx, s.y - cy); s.orb = r > 60 ? { x: cx, y: cy, r: Math.round(r), a: turnTo(s.x - cx, s.y - cy), w: .01 } : { x: s.x - 120, y: s.y, r: 120, a: 0, w: .01 }; } else { const [x, y] = sunPos(s); s.x = Math.round(x); s.y = Math.round(y); delete s.orb; } break;
      case 'ow': s.orb.w = n / 1000; break; case 'storm': s.storm = n; if (s.off >= n) s.off = n - 1; break; case 'loss': s.loss = Math.round(n * 100) / 100; break; case 'every': s.every = n; if (s.last > n) s.last = n; break;
      default: s[k] = n;
    }
  }
  const disown = s => { delete s.o; delete s.n; delete s.l; delete s.titan; delete s.pulse; };
  function mark(i, on) { const d = E.data; if (!d.goal || !d.goal.suns) { if (!on) return; d.goal = { k: 'take', suns: [] }; } const L = d.goal.suns.filter(j => j !== i); if (on) L.push(i); d.goal.suns = L; if (!L.length) d.goal = null; }
  function setEvent(e, k, v) {
    const n = +v, w = e.when, d = e.do, first = (sunList()[0] || [0])[0];
    if (k === 'when') { e.when = v === 'own' || v === 'lost' ? { k: v, sun: first } : v === 'out' ? { k: v, p: 1 } : { k: v, n: v === 'beat' ? 30 : v === 'suns' ? 5 : 100 }; delete e.every; } else if (k === 'do') e.do = v === 'say' ? { k: v, text: 'Something stirs' } : v === 'flock' ? { k: v, p: 0, n: 30, x: 40, y: Math.round(E.map.h / 2) } : v === 'sun' ? { k: v, sun: first, p: 0, l: 1 } : v === 'charge' ? { k: v, p: 0, n: 50 } : { k: v };
    else if (k === 'n') w.n = n; else if (k === 'rep') { if (v) e.every = 40; else delete e.every; } else if (k === 'every') e.every = n; else if (k === 'wp') w.p = n; else if (k === 'wsun') w.sun = n; else if (k === 'dn') d.n = n; else if (k === 'dsun') d.sun = n; else if (k === 'text') d.text = v; else d[k] = n;
  }
  /** A new size keeps everything in proportion around the middle. */
  function resize(w, h) {
    const m = E.map, k = Math.min(w / m.w, h / m.h), fx = x => Math.round((x - m.w / 2) * w / m.w + w / 2), fy = y => Math.round((y - m.h / 2) * h / m.h + h / 2);
    for (const s of m.suns) { s.x = fx(s.x); s.y = fy(s.y); if (s.orb) { s.orb.x = fx(s.orb.x); s.orb.y = fy(s.orb.y); s.orb.r = Math.round(s.orb.r * k); } } for (const q of m.wells || []) { q.x = fx(q.x); q.y = fy(q.y); } if (m.gates) m.gates = m.gates.map(g => [fx(g[0]), fy(g[1]), fx(g[2]), fy(g[3])]);
    for (const q of [...(m.currents || []), ...(m.comets || []), ...(m.reefs || [])]) { if (q.r) { q.x = fx(q.x); q.y = fy(q.y); q.r = Math.round(q.r * k); } else { q.x1 = fx(q.x1); q.x2 = fx(q.x2); q.y1 = fy(q.y1); q.y2 = fy(q.y2); } if (q.gaps) q.gaps = q.gaps.map(g => [...onReef(q, fx(g[0]), fy(g[1])), g[2]]); }
    if (m.waves) m.waves.from = m.waves.from.map(p => [fx(p[0]), fy(p[1])]); if (E.kind === 'scenario') for (const e of E.data.script) if (e.do.k === 'flock') { e.do.x = fx(e.do.x); e.do.y = fy(e.do.y); } m.w = w; m.h = h;
  }
  function act(k, v) {
    const m = E.map, d = E.data;
    switch (k) {
      case 'tool': E.tool = v; if (v !== 'fig') E.fig = -1; if (v !== 'pick') E.sel = null; show(); panel(); return top(); case 'tab': E.tab = v; E.sel = null; if (v !== 'map') { E.tool = 'pick'; E.fig = -1; } show(); panel(); return top();
      case 'undo': return step(E.undo, E.redo); case 'redo': return step(E.redo, E.undo); case 'unsel': E.sel = null; show(); panel(); return top(); case 'del': return remove(E.sel);
      case 'flip': for (const o of selected()) [o.x1, o.y1, o.x2, o.y2] = [o.x2, o.y2, o.x1, o.y1]; return commit();
      case 'gap+': { for (const o of selected()) if (o.gaps.length < Files.LIMIT.gaps) { const u = .5 + (o.gaps.length % 2 ? .25 : -.25) * Math.ceil(o.gaps.length / 2) * .8; o.gaps.push(o.r ? [Math.round(o.x + Math.cos(u * 6.283) * o.r), Math.round(o.y + Math.sin(u * 6.283) * o.r), 60] : [Math.round(o.x1 + (o.x2 - o.x1) * u), Math.round(o.y1 + (o.y2 - o.y1) * u), 60]); } return commit(); }
      case 'fig': E.tool = 'fig'; E.fig = E.sel.i; E.sel = null; show(); panel(); return top();
      case 'bot+': d.bots.push({ level: 1, team: Math.min(3, d.bots.length + 1) }); return commit(); case 'bot-': { const i = +v + 1; d.bots.splice(+v, 1); for (const s of m.suns) if (s.o === i) disown(s); else if (s.o > i) s.o--; d.script = d.script.filter(e => e.do.p !== i && e.when.p !== i); for (const e of d.script) { if (e.do.p > i) e.do.p--; if (e.when.p > i) e.when.p--; } return commit(); }
      case 'ev+': d.script.push({ when: { k: 'beat', n: 20 }, do: { k: 'say', text: 'Something stirs' } }); return commit(); case 'ev-': d.script.splice(+v, 1); return commit();
      case 'play': return play(); case 'more': return leave();
    }
    set(k, v); if (k === 'sky') { commit(); return repaint(); } commit();
  }

  // ---- touch and mouse ----------------------------------------------------------------------------
  const fingers = new Map(); let G = null;
  function down(e) {
    e.preventDefault(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); $('edpad').setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 2) { if (G && G.moved && G.mode === 'move') commit(); G = { mode: 'pinch' }; E.rub = null; return; } if (fingers.size > 2) return;
    const x = e.clientX, y = e.clientY, w = Gfx.toWorld(x, y), q = hit(x, y), g = { id: e.pointerId, x, y, sx: x, sy: y, moved: false, q }; const draws = SEG[E.tool] || E.tool === 'ring';
    if (e.button === 1 || e.button === 2) G = { ...g, mode: 'pan' }; else if (q && !(draws && q.t === 'sun')) { const p = getP(q); G = { ...g, mode: 'move', off: [p[0] - w.x, p[1] - w.y], P: partners(q) }; } else if (draws) { const a = snapped(w.x, w.y); G = { ...g, mode: 'rub', a }; E.rub = { a, b: a, ring: E.tool === 'ring' }; } else G = { ...g, mode: 'pan' };
  }
  function moved(e) {
    const f = fingers.get(e.pointerId); if (!f || !G) return; if (G.mode === 'pinch' && fingers.size === 2) { const [a, b] = [...fingers.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; f.x = e.clientX; f.y = e.clientY; const d1 = Math.hypot(a.x - b.x, a.y - b.y), nx = (a.x + b.x) / 2, ny = (a.y + b.y) / 2; if (d0 > 10) Gfx.zoomAt(d1 / d0, nx, ny); Gfx.pan(nx - mx, ny - my); return; }
    const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; if (G.id !== e.pointerId) return; if (!G.moved && Math.hypot(f.x - G.sx, f.y - G.sy) < 7) return; G.moved = true; const w = Gfx.toWorld(f.x, f.y);
    if (G.mode === 'pan') Gfx.pan(dx, dy); else if (G.mode === 'rub') { E.rub.b = snapped(w.x, w.y); E.dirty = true; }
    else if (G.mode === 'move' && G.q.t !== 'fig') { const out = G.q.t === 'wave' || G.q.t === 'spot' || (SEG[G.q.t] && String(G.q.h)[0] !== 'g'), p = out ? [snap(w.x + G.off[0]), snap(w.y + G.off[1])] : snapped(w.x + G.off[0], w.y + G.off[1]); move(G.q, Math.max(-200, Math.min(E.map.w + 200, p[0])), Math.max(-200, Math.min(E.map.h + 200, p[1])), G.P); show(); }
  }
  function up(e) {
    fingers.delete(e.pointerId); if (!G) return; if (G.mode === 'pinch') { if (!fingers.size) G = null; return; } if (G.id !== e.pointerId) return; const g = G; G = null; const w = Gfx.toWorld(e.clientX, e.clientY), p = snapped(w.x, w.y);
    if (g.mode === 'rub') { const { a, b } = E.rub; E.rub = null; E.dirty = true; if (len(a, b) < 50) { if (g.q) pickUp(g.q); return; } const T = E.tool; let q; if (T === 'ring') { const r = Math.round(len(a, b)); q = add('reef', ([c]) => ({ x: c[0], y: c[1], r, loss: .35, gaps: [] }), [a]); } else q = add(T, ([c, d]) => T === 'gate' ? [...c, ...d] : { x1: c[0], y1: c[1], x2: d[0], y2: d[1], ...(T === 'cur' ? { w: 34 } : T === 'reef' ? { loss: .35, gaps: [] } : { first: 40, every: 90, last: 36, bow: 0 }) }, [a, b]); if (q) { E.sel = { ...q, h: T === 'ring' ? undefined : 'm' }; Snd.play('select'); } return commit(); }
    if (g.moved) { if (g.mode === 'move') { E.sel = g.q.t === 'spot' ? null : g.q; commit(); } return; } if (e.type === 'pointercancel') return;
    if (g.q) return pickUp(g.q); if (g.mode !== 'pan' || e.button > 0) return;
    if (E.kind === 'scenario' && E.tab === 'waves' && E.map.waves) { if (E.map.waves.from.length < Files.LIMIT.from) { E.map.waves.from.push(p); Snd.play('select'); commit(); } return; }
    if (E.tool === 'sun' || E.tool === 'storm' || E.tool === 'well') { const q = add(E.tool === 'well' ? 'well' : 'sun', ([c]) => E.tool === 'well' ? { x: c[0], y: c[1] } : E.tool === 'storm' ? { x: c[0], y: c[1], z: 1, storm: 14 } : { x: c[0], y: c[1], z: E.lastZ || 1 }, [p]); if (q) { E.sel = q; Snd.play('select'); buzz(8); } return commit(); }
    if (E.sel) { E.sel = null; show(); panel(); top(); }
  }
  function pickUp(q) {
    if (E.tool === 'fig' && q.t === 'sun') { const m = E.map; if (m.suns[q.i].storm) return; if (E.fig < 0) { if (full('fig')) return toast('A map holds up to ' + Files.LIMIT.figs + ' of these'); m.figs.push({ n: ['The Heron', 'The Anchor', 'The Lantern', 'The Sickle', 'The Hare', 'The Kite', 'The Bell', 'The Otter'][m.figs.length % 8], s: [] }); E.fig = m.figs.length - 1; } const s = m.figs[E.fig].s, at = s.indexOf(q.i); if (at >= 0 && at === s.length - 1) return endFig(); if (at >= 0) s.splice(at, 1); else s.push(q.i); Snd.play('select'); show(); return top(); }
    if (E.kind === 'scenario' && E.tab === 'goal' && q.t === 'sun') { const g = E.data.goal; if (g && g.suns && !E.map.suns[q.i].storm) { mark(q.i, !g.suns.includes(q.i)); Snd.play('select'); return commit(); } }
    if (q.t === 'spot') return; E.sel = q; Snd.play('select'); show(); panel(); top();
  }
  function endFig() { const f = E.map.figs[E.fig]; if (f && f.s.length < 2) E.map.figs.splice(E.fig, 1); E.fig = -1; E.tool = 'pick'; commit(); }
  function key(e) {
    if (!E || screen !== 'editor') return false; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey; if (c && k === 'z') { e.preventDefault(); act(e.shiftKey ? 'redo' : 'undo'); return true; } if (c && k === 'y') { e.preventDefault(); act('redo'); return true; } if ((k === 'delete' || k === 'backspace') && E.sel) { e.preventDefault(); remove(E.sel); return true; }
    if (/^arrow/.test(k) && E.sel && E.sel.t !== 'fig') { e.preventDefault(); const p = getP(E.sel), s = E.snap ? 20 : 2; move(E.sel, p[0] + (k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0), p[1] + (k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0), partners(E.sel)); commit(); return true; } return k !== 'escape';
  }

  // ---- opening and closing ---------------------------------------------------------------------------
  /** Edit a map or scenario from the library, or a new one (no id yet). */
  function edit(kind, item) {
    const { id, got, ...data } = clone(item); E = { kind, id: id || Files.newId(), data: Files[kind](data), undo: [], redo: [], tool: 'pick', tab: 'map', sel: null, sym: '', snap: true, fig: -1, view: { alpha: 1, beat: 0, sel: new Set(), me: -1, goal: null, colorOf: o => Gfx.COLORS[pal(o)] || Gfx.COLORS[5], wingOf: () => 0, seeStream: () => false } }; bind(); E.last = JSON.stringify(E.data); enter();
  }
  function enter() {
    demo = null; view.me = -1; Snd.setSky(E.map.sky); E.sim = new Sim({ ...E.map, waves: null, suns: E.map.suns.map(s => ({ ...s, n: 0 })) }, [{}, {}, {}, {}], { seed: 1 });
    open(`<div class="screen edit"><svg id="edpad"><g id="edlines"></g></svg><div id="edtop"><button class="back" data-do="edleave" aria-label="Back">${icon('back')}</button><input type="text" id="edname" maxlength="32" value="${esc(E.data.name)}" aria-label="Name" autocomplete="off"><button class="back" id="edundo" data-e="undo" aria-label="Undo">${icon('undo')}</button><button class="back" id="edredo" data-e="redo" aria-label="Redo">${icon('redo')}</button><button class="btn go small" id="edplay" data-e="play">Try it</button></div><p id="edmsg" class="note" role="status"></p><div id="edtools" role="group" aria-label="Tools">${TOOLS.map(t => `<button data-e="tool" data-v="${t[0]}" title="${t[3] || t[2]}">${icon(t[1])}<span>${t[2]}</span></button>`).join('')}</div><div id="edpanel"></div></div>`, 'editor');
    const p = $('edpad'); p.addEventListener('pointerdown', down); p.addEventListener('pointermove', moved); p.addEventListener('pointerup', up); p.addEventListener('pointercancel', up); p.addEventListener('contextmenu', e => e.preventDefault()); p.addEventListener('wheel', e => { e.preventDefault(); Gfx.zoomAt(Math.exp(-e.deltaY * .0013), e.clientX, e.clientY); }, { passive: false });
    const root = document.querySelector('.edit');
    root.addEventListener('click', e => { const b = e.target.closest('[data-e]'); if (b && !b.disabled) { Snd.play('tap'); act(b.dataset.e, b.dataset.v); } });
    root.addEventListener('input', e => { const t = e.target; if (t.dataset.r) { set(t.dataset.r, t.value); const b = t.parentElement.querySelector('b'); b.textContent = say(+t.value, b.dataset.f); show(); } else if (t.id === 'edname') { E.data.name = E.map.name = t.value; } else if (t.dataset.t) { set(t.dataset.t, t.value); } });
    root.addEventListener('change', e => { const t = e.target; if (t.dataset.r) commit(); else if (t.dataset.c) { set(t.dataset.c, t.checked); commit(); } else if (t.dataset.s) { const big = t.dataset.s === 'size'; set(t.dataset.s, t.value); commit(); if (big) repaint(); } else if (t.dataset.t || t.id === 'edname') commit(true); });
    pad(); repaint(); panel(); top(); Gfx.resetCam();
  }
  function play() { store(); const x = { ...clone(E.data), id: E.id }; Workshop.play(E.kind, x, true); }
  /** Back from a try-out to where we were. */
  function resume() { enter(); }
  function leave() { store(); const k = E.kind; E = null; startDemo(); show2(k); }
  const show2 = k => SCREENS.workshop(k + 's');
  return { edit, resume, leave, draw, key, layout: pad, store, get on() { return !!E && screen === 'editor'; }, get state() { return E; } };
})();
