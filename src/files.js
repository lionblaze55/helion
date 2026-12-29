/* files.js - maps, scenarios, settings and backups as files.
 *
 * Everything the game exports is one kind of JSON file, the same in the browser and the app:
 *   { "helion": "map" | "scenario" | "settings" | "backup", "v": 1, "data": {...} }
 * People share these, so nothing in one is trusted: read() checks every field and builds a new
 * object from the parts it knows. Unknown fields are dropped, numbers are kept within limits.
 * Cleaning something twice gives the same result as cleaning it once.
 *
 * Map data is the format at the top of maps.js. A scenario is:
 *   { name, by, brief, map, par, cap,
 *     goal: null or one of Sim's goals,
 *     bots: [{ level, team }]           player 0 is you, bots follow; team 0 is yours
 *     script: [{ when, do, every }] }   see Sim._script
 */
const Files = (() => {
  const LIMIT = { suns: 40, figs: 8, gates: 6, wells: 3, currents: 8, comets: 4, reefs: 10, gaps: 6, from: 8, script: 40, items: 200 };
  const num = (v, lo, hi, or) => { v = typeof v === 'string' ? NaN : +v; return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or; };
  const int = (v, lo, hi, or) => { const n = num(v, lo, hi, or); return n == null ? n : Math.round(n); };
  const r3 = v => Math.round(v * 1000) / 1000;
  const text = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]/g, ' ').replace(/[<>]/g, '').trim().slice(0, n);
  const list = (v, n) => Array.isArray(v) ? v.slice(0, n).filter(x => x && typeof x === 'object') : [];
  const put = (o, k, v) => { if (v != null && v !== false) o[k] = v; };

  function sun(s, w, h) {
    const o = { x: int(s.x, -100, w + 100, w / 2), y: int(s.y, -100, h + 100, h / 2), z: int(s.z, 1, 3, 1) };
    if (s.storm) { o.z = 1; o.storm = int(s.storm, 4, 60, 14); put(o, 'off', int(s.off, 0, o.storm - 1, 0) || null); put(o, 'reach', s.reach && int(s.reach, 80, 700, 330)); return o; }
    if (s.o != null) { o.o = int(s.o, 0, 3, 0); o.n = int(s.n, 0, 400, 20); put(o, 'l', s.l > 1 && int(s.l, 1, o.z, 1)); }
    put(o, 'a', s.a && int(s.a, 1, 4, 1));
    if (s.titan && s.o != null) { o.z = 3; delete o.l; o.titan = int(s.titan, 50, 2000, 300); if (s.pulse) { o.pulse = int(s.pulse, 6, 60, 20); put(o, 'off', int(s.off, 0, o.pulse - 1, 0) || null); put(o, 'reach', s.reach && int(s.reach, 80, 700, 330)); } }
    if (s.orb && typeof s.orb === 'object') o.orb = { x: int(s.orb.x, 0, w, w / 2), y: int(s.orb.y, 0, h, h / 2), r: int(s.orb.r, 20, 1200, 200), a: r3(num(s.orb.a, -10, 10, 0)), w: r3(num(s.orb.w, -.08, .08, .01)) };
    if (s.tide && typeof s.tide === 'object') { const p = int(s.tide.p, 8, 120, 32); o.tide = { p, o: int(s.tide.o, 0, p - 1, 0) }; }
    return o;
  }
  function map(m) {
    if (!m || typeof m !== 'object' || !Array.isArray(m.suns)) throw new Error('This file has no map in it.');
    const w = int(m.w, 600, 3200, 1600), h = int(m.h, 500, 2400, 900), X = v => int(v, -300, w + 300, w / 2), Y = v => int(v, -300, h + 300, h / 2);
    const o = { name: text(m.name, 32) || 'Untitled', w, h, sky: int(m.sky, 0, 8, 0), suns: list(m.suns, LIMIT.suns).map(s => sun(s, w, h)), figs: [] };
    put(o, 'by', text(m.by, 20) || null); put(o, 'note', text(m.note, 90) || null);
    const plain = i => Number.isInteger(i) && o.suns[i] && !o.suns[i].storm;
    o.figs = list(m.figs, LIMIT.figs).map(f => ({ n: text(f.n, 24) || 'The Constellation', s: [...new Set(Array.isArray(f.s) ? f.s.slice(0, 40) : [])].filter(plain) })).filter(f => f.s.length > 1);
    const gates = (Array.isArray(m.gates) ? m.gates : []).slice(0, LIMIT.gates).filter(g => Array.isArray(g) && g.length === 4).map(g => [X(g[0]), Y(g[1]), X(g[2]), Y(g[3])]); if (gates.length) o.gates = gates;
    const wells = list(m.wells, LIMIT.wells).map(q => ({ x: X(q.x), y: Y(q.y) })); if (wells.length) o.wells = wells;
    const seg = q => ({ x1: X(q.x1), y1: Y(q.y1), x2: X(q.x2), y2: Y(q.y2) }), long = q => q.x1 !== q.x2 || q.y1 !== q.y2;
    const currents = list(m.currents, LIMIT.currents).map(q => ({ ...seg(q), w: int(q.w, 12, 90, 34) })).filter(long); if (currents.length) o.currents = currents;
    const comets = list(m.comets, LIMIT.comets).map(q => { const every = int(q.every, 20, 400, 90); return { ...seg(q), first: int(q.first, 1, 900, 40), every, last: int(q.last, 8, every, Math.min(every, 36)), bow: int(q.bow, -400, 400, 0) }; }).filter(long); if (comets.length) o.comets = comets;
    const reefs = list(m.reefs, LIMIT.reefs).map(q => ({ ...(q.r ? { x: X(q.x), y: Y(q.y), r: int(q.r, 60, 1200, 200) } : seg(q)), loss: r3(num(q.loss, .05, 1, .35)), gaps: (Array.isArray(q.gaps) ? q.gaps : []).slice(0, LIMIT.gaps).filter(g => Array.isArray(g)).map(g => [X(g[0]), Y(g[1]), int(g[2], 24, 160, 60)]) })).filter(q => q.r || long(q)); if (reefs.length) o.reefs = reefs;
    if (m.waves && typeof m.waves === 'object') {
      const v = m.waves, from = (Array.isArray(v.from) ? v.from : []).slice(0, LIMIT.from).filter(p => Array.isArray(p)).map(p => [X(p[0]), Y(p[1])]);
      if (from.length) { o.waves = { first: int(v.first, 1, 900, 20), every: int(v.every, 4, 300, 20), n: int(v.n, 1, 300, 12), add: int(v.add, 0, 60, 4), from }; for (const k of ['all', 'tough']) if (v[k]) o.waves[k] = true; put(o.waves, 'last', v.last && int(v.last, 1, 3000, 300)); put(o.waves, 'max', v.max && int(v.max, 1, 400, 200)); }
    }
    if (m.fog) o.fog = true; if (m.still) o.still = true;
    return o;
  }
  /** How many players a map has homes for: those with suns, counted from the first without a gap. */
  function players(m) { let n = 0; while (n < 4 && m.suns.some(s => s.o === n)) n++; return n; }

  const SCRIPT_WHEN = ['beat', 'own', 'lost', 'suns', 'birds', 'out'], SCRIPT_DO = ['say', 'flock', 'sun', 'charge', 'win', 'lose'];
  function scenario(s) {
    if (!s || typeof s !== 'object') throw new Error('This file has no scenario in it.');
    const m = map(s.map), isSun = i => Number.isInteger(i) && m.suns[i] && !m.suns[i].storm; m.name = text(s.name, 32) || m.name;
    const o = { name: m.name, by: text(s.by, 20), brief: text(s.brief, 280), par: int(s.par, 20, 3600, 300), cap: int(s.cap, 100, 2500, 2500), goal: null, bots: list(s.bots, m.waves ? 2 : 3).map(b => ({ level: int(b.level, 0, 3, 1), team: int(b.team, 0, 3, 1) })), map: m, script: [] };
    const g = s.goal && typeof s.goal === 'object' ? s.goal : null, suns = g && Array.isArray(g.suns) ? [...new Set(g.suns)].filter(isSun).slice(0, 12) : [];
    if (g && g.k === 'take' && suns.length) o.goal = { k: 'take', suns }; if (g && g.k === 'hold' && suns.length) o.goal = { k: 'hold', suns, beats: int(g.beats, 20, 2000, 150) };
    if (g && (g.k === 'survive' || g.k === 'light')) o.goal = { k: g.k, beats: int(g.beats, 20, 2000, 200) }; if (g && g.k === 'comets') o.goal = { k: 'comets', n: int(g.n, 1, 20, 3) };
    const seats = 1 + o.bots.length;
    for (const e of list(s.script, LIMIT.script)) {
      const w = e.when && typeof e.when === 'object' ? e.when : {}, d = e.do && typeof e.do === 'object' ? e.do : {}; if (!SCRIPT_WHEN.includes(w.k) || !SCRIPT_DO.includes(d.k)) continue;
      const when = { k: w.k }, act = { k: d.k };
      if (w.k === 'own' || w.k === 'lost') { if (!isSun(w.sun)) continue; when.sun = w.sun; } else if (w.k === 'out') when.p = int(w.p, 1, 3, 1); else when.n = int(w.n, 1, 5000, 10);
      if (d.k === 'say') { act.text = text(d.text, 90); if (!act.text) continue; }
      if (d.k === 'flock') { act.p = int(d.p, 0, seats - 1, 0); act.n = int(d.n, 1, 300, 20); act.x = int(d.x, -200, m.w + 200, 0); act.y = int(d.y, -200, m.h + 200, 0); }
      if (d.k === 'sun') { if (!isSun(d.sun)) continue; act.sun = d.sun; act.p = int(d.p, -1, seats - 1, 0); act.l = int(d.l, 1, 3, 1); }
      if (d.k === 'charge') { act.p = int(d.p, 0, seats - 1, 0); act.n = int(d.n, -100, 100, 30); }
      const x = { when, do: act }; if (w.k === 'beat' && e.every) x.every = int(e.every, 4, 600, 30); o.script.push(x);
    }
    return o;
  }

  // ---- settings and backups ----------------------------------------------------
  const one = (...v) => x => v.includes(x) ? x : undefined, yes = x => typeof x === 'boolean' ? x : undefined, unit = x => num(x, 0, 1, undefined);
  const SET = { name: x => typeof x === 'string' ? text(x, 14) : undefined, color: x => int(x, 0, 5, undefined), wing: x => int(x, 0, 5, undefined), music: unit, sfx: unit, counts: yes, select: one('circle', 'free', 'box'), fps: one('max', '60'), showFps: yes, speed: one(.75, 1, 1.4), quality: one('auto', '1', '.6'), buzz: yes, updates: yes };
  function settings(s) { const o = {}; if (s && typeof s === 'object') for (const k in SET) { const v = SET[k](s[k]); if (v !== undefined) o[k] = v; } return o; }
  const id = v => /^[a-z0-9]{4,24}$/.test(v) ? v : newId();
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const items = (v, clean) => { const out = []; for (const x of list(v, LIMIT.items)) try { out.push({ ...clean(x), id: id(x.id), ...(x.got ? { got: int(x.got, 0, 7, 0) } : {}) }); } catch (e) { } return out; };
  /** Progress: medals by level, the bonus medals, the best journey and the one under way. */
  function progress(p) {
    const o = { done: {}, bonus: 0, best: 0, run: null }; if (!p || typeof p !== 'object') return o;
    if (p.done && typeof p.done === 'object') for (const k of Object.keys(p.done).slice(0, 300)) if (/^[a-z0-9-]{3,40}$/.test(k) && p.done[k] >= 1) o.done[k] = int(p.done[k], 1, 7, 1);
    o.bonus = int(p.bonus, 0, 40, 0); o.best = int(p.best, 0, 9999, 0); const r = p.run;
    if (r && typeof r === 'object' && Number.isInteger(r.seed) && r.boons && typeof r.boons === 'object') {
      const b = {}; for (const k of Object.keys(r.boons).slice(0, 60)) if (/^[a-z]{2,20}$/.test(k)) b[k] = int(r.boons[k], 1, 30, 1);
      o.run = { seed: r.seed, stop: int(r.stop, 1, 9999, 1), lanterns: int(r.lanterns, 0, 12, 3), boons: b, won: int(r.won, 0, 9999, 0), tries: int(r.tries, 0, 9999, 0), hand: int(r.hand, 1, 6, 3), at: r.at === 'boon' ? 'boon' : 'choose' };
    }
    return o;
  }
  function backup(b) { b = b && typeof b === 'object' ? b : {}; return { settings: settings(b.settings), progress: progress(b.progress), maps: items(b.maps, map), scenarios: items(b.scenarios, scenario) }; }

  // ---- in and out ------------------------------------------------------------------
  const CLEAN = { map, scenario, settings, backup };
  const strip = d => { const { id, got, ...r } = d; return r; };
  const pack = (kind, data) => JSON.stringify({ helion: kind, v: 1, data: CLEAN[kind](kind === 'map' || kind === 'scenario' ? strip(data) : data) });
  /** Text from a file or a paste, to { kind, data }. Throws an Error whose message can be shown. */
  function read(t) {
    let o; t = String(t || ''); if (t.length > 4e6) throw new Error('This file is too big to be from Helion.');
    try { o = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch (e) { throw new Error('This is not a Helion file.'); }
    if (!o || typeof o !== 'object' || !CLEAN[o.helion]) { if (o && Array.isArray(o.suns)) return { kind: 'map', data: map(o) }; throw new Error('This is not a Helion file.'); }
    if (o.v > 1) throw new Error('This file is from a newer version of Helion. Update the game to open it.');
    return { kind: o.helion, data: CLEAN[o.helion](o.data) };
  }
  const fileName = (kind, name) => (String(name || 'Helion').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '-') || 'Helion') + '.' + kind + '.json';
  return { LIMIT, SCRIPT_WHEN, SCRIPT_DO, map, scenario, settings, backup, progress, players, pack, read, fileName, newId, text };
})();
