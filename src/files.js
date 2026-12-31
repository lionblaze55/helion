/* files.js - maps, settings and backups as files.
 *
 * Everything the game exports is one kind of JSON file, the same in the browser and the app:
 *   { "helion": "map" | "settings" | "backup", "v": 1, "data": {...} }
 * People share these, so nothing in one is trusted: read() checks every field and builds a new
 * object from the parts it knows. Unknown fields are dropped, numbers are kept within limits.
 * Cleaning something twice gives the same result as cleaning it once.
 *
 * Map data is the format at the top of maps.js, with only what a regular match uses. Versions 3.0
 * and 3.1 also had scenarios, a map with goals and events around it: of those, the map is kept.
 */
const Files = (() => {
  const LIMIT = { suns: 40, figs: 8, gates: 6, wells: 3, currents: 8, comets: 4, reefs: 10, gaps: 6, items: 200 };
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
    put(o, 'a', s.a && int(s.a, 1, 4, 1)); if (s.a && s.u && !s.titan) o.u = int(s.u, 1, o.z, 1);
    if (s.titan) {      // health while somebody holds it, and the birds it takes to light it while nobody does
      o.z = 3; delete o.l; o.titan = o.need = int(s.titan, 50, 800, 150); if (s.pulse) { o.pulse = int(s.pulse, 6, 60, 16); o.reach = int(s.reach, 80, 700, 380); }
    }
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
    return o;
  }
  /** The players who can play a map: those with an ordinary sun, since a titan's birds never leave it. Any two to four of them will do. */
  const homes = m => [0, 1, 2, 3].filter(p => m.suns.some(s => s.o === p && !s.titan)), players = m => homes(m).length;
  /** The same map with its homes dealt out to seats 0, 1, 2... Seat 0 gets home number `first`, the others follow in order. */
  function seat(m, first = 0) {
    const H = homes(m), at = first > 0 && first < H.length ? first : 0, order = [H[at], ...H.filter((_, i) => i !== at)];
    return { ...m, suns: m.suns.map(s => { if (s.o == null) return s; const q = { ...s }, o = order.indexOf(s.o); if (o < 0) { delete q.o; delete q.n; delete q.l; } else q.o = o; return q; }) };
  }

  /** The map inside a scenario from an older version. */
  function fromScenario(s) { if (!s || typeof s !== 'object') throw new Error('This file has no map in it.'); return map({ ...(s.map || {}), name: s.name || (s.map && s.map.name), by: s.by }); }

  // ---- settings and backups ----------------------------------------------------
  const one = (...v) => x => v.includes(x) ? x : undefined, yes = x => typeof x === 'boolean' ? x : undefined, unit = x => num(x, 0, 1, undefined);
  const SET = { name: x => typeof x === 'string' ? text(x, 14) : undefined, color: x => int(x, 0, 5, undefined), wing: x => int(x, 0, 5, undefined), music: unit, sfx: unit, counts: yes, emblems: yes, select: one('circle', 'free', 'box'), fps: one('max', '60'), showFps: yes, speed: one(.75, 1, 1.4), quality: one('auto', '1', '.6'), buzz: yes, updates: yes };
  function settings(s) { const o = {}; if (s && typeof s === 'object') for (const k in SET) { const v = SET[k](s[k]); if (v !== undefined) o[k] = v; } return o; }
  const id = v => /^[a-z0-9]{4,24}$/.test(v) ? v : newId();
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const items = (v, clean) => { const out = []; for (const x of list(v, LIMIT.items)) try { out.push({ ...clean(x), id: id(x.id) }); } catch (e) { } return out; };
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
  function backup(b) { b = b && typeof b === 'object' ? b : {}; return { settings: settings(b.settings), progress: progress(b.progress), maps: [...items(b.maps, map), ...items(b.scenarios, fromScenario)].slice(0, LIMIT.items) }; }

  // ---- in and out ------------------------------------------------------------------
  const CLEAN = { map, settings, backup };
  const strip = d => { const { id, ...r } = d; return r; };
  const pack = (kind, data) => JSON.stringify({ helion: kind, v: 1, data: CLEAN[kind](kind === 'map' ? strip(data) : data) });
  /** Text from a file or a paste, to { kind, data }. Throws an Error whose message can be shown. */
  function read(t) {
    let o; t = String(t || ''); if (t.length > 4e6) throw new Error('This file is too big to be from Helion.');
    try { o = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch (e) { throw new Error('This is not a Helion file.'); }
    if (o && o.helion === 'scenario') return { kind: 'map', data: fromScenario(o.data) };
    if (!o || typeof o !== 'object' || !CLEAN[o.helion]) { if (o && Array.isArray(o.suns)) return { kind: 'map', data: map(o) }; throw new Error('This is not a Helion file.'); }
    if (o.v > 1) throw new Error('This file is from a newer version of Helion. Update the game to open it.');
    return { kind: o.helion, data: CLEAN[o.helion](o.data) };
  }
  const fileName = (kind, name) => (String(name || 'Helion').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '-') || 'Helion') + '.' + kind + '.json';
  return { LIMIT, map, fromScenario, homes, seat, settings, backup, progress, players, pack, read, fileName, newId, text };
})();
