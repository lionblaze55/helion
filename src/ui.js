/* ui.js - menus, touch and mouse controls, the in-match display, saved progress. */
const VERSION = '3.11.0';   // the app and the release take their version from here
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Line icons, 24 x 24.
const ICON = {
  grow: 'M12 3c1 4 5 5.500 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.500 1 2 1.800 2C10.500 8 11 5.500 12 3z', brood: 'M12 12c-3-4-3-7 0-9 3 2 3 5 0 9zM12 12c4-3 7-3 9 0-2 3-5 3-9 0zM12 12c3 4 3 7 0 9-3-2-3-5 0-9zM12 12c-4 3-7 3-9 0 2-3 5-3 9 0z',
  ward: 'M12 2l2 6 6-3-3 6 5 1-5 2 3 6-6-3-2 5-2-5-6 3 3-6-5-2 5-1-3-6 6 3z', gale: 'M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7a2 2 0 1 1-2 2', anvil: 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6zM8 11h8M12 7v9',
  flare: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 1v4M12 19v4M1 12h4M19 12h4M4 4l3 3M17 17l3 3M20 4l-3 3M7 17l-3 3', veil: 'M4 18a8 8 0 0 1 16 0M1.500 18a10.500 10.500 0 0 1 21 0M9 18a3 3 0 0 1 6 0', gust: 'M4 6l6 6-6 6M12 6l6 6-6 6', bolt: 'M13 2L5 14h6l-1 8 8-12h-6z', collapse: 'M3 3l6 6M9 4.500V9H4.500M21 3l-6 6M15 4.500V9h4.500M3 21l6-6M9 19.500V15H4.500M21 21l-6-6M15 19.500V15h4.500',
  titan: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 1v2M12 21v2M1 12h2M21 12h2', tide: 'M19 14.500A8 8 0 1 1 10.500 4a6.500 6.500 0 0 0 8.500 10.500z', reef: 'M4 15l3-4 4 1 1 4-3 3-4-1zM14 8l3-3 3 2-1 4-4 0zM16 16l3-1 2 3-2 2-3-1z',
  zone: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 10l3 1-2 2zM14 13l3 1-2 2zM13 7l2.500.8-1.700 1.700z', pointer: 'M6 3l12 9-5.500 1.200L16 20l-2.600 1.100-3.300-6.600L6 18z', well: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM4 12a8 8 0 0 1 14-5M20 12a8 8 0 0 1-14 5', gate: 'M6 5a4 7 0 1 0 0 14 4 7 0 0 0 0-14zM18 5a4 7 0 1 0 0 14 4 7 0 0 0 0-14z', ringreef: 'M12 3a9 9 0 0 1 9 9M12 21a9 9 0 0 1-9-9M20 15l-2 3M4 9l2-3M15 20l2-1M9 4L7 5', comet: 'M16 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM13 11l-9 8M12 8L5 12M16 12l-5 7', undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3', redo: 'M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3',
  sun: 'M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2', down: 'M7 10l5 5 5-5',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5', check: 'M5 12.500l4.500 4.500L19 7', pencil: 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3',
  pause: 'M8 5v14M16 5v14', back: 'M15 5l-7 7 7 7', x: 'M6 6l12 12M18 6L6 18', stream: 'M3 12h3M9 12h3M15 12h5M17 8l4 4-4 4', drag: 'M5 19a2.500 2.500 0 1 0 0-.1M8 16l8-8M11 7h6v6', figure: 'M4 18l5-10 6 6 5-10M4 18h.01M9 8h.01M15 14h.01M20 4h.01', send: 'M4 12h14M13 6l6 6-6 6',
};
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
// The four paths of a sun. d: in two or three words, up: what each step brings.
const ATTS = [null,
  { n: 'Brood', i: 'brood', d: 'hatches fast, easily lost', up: ['hatches 50% faster, but is easy to take', 'hatches twice as fast', 'your other suns nearby hatch faster too'] },
  { n: 'Ward', i: 'ward', d: 'shoots rivals, sturdy', up: ['shoots rivals that come close', 'shoots further and hits more', 'slows rivals in its reach to half speed'] },
  { n: 'Gale', i: 'gale', d: 'fast, hard-hitting flocks', up: ['birds setting out from here fly fast', 'and strike suns twice as hard', 'all your birds fly faster, everywhere'] },
  { n: 'Anvil', i: 'anvil', d: 'birds that take two hits', up: ['birds take two hits, but hatch slower', 'no longer hatches slower', 'gives armour to birds resting here'] }], ROMAN = ['', 'I', 'II', 'III'];
const POWERS = [{ k: 'gust', n: 'Gust', cost: () => RULES.gustCost }, { k: 'veil', n: 'Veil', cost: () => RULES.veilCost }, { k: 'flare', n: 'Flare', cost: () => RULES.flareCost }];
const MEDAL_NEED = [0, 4, 12, 24, 40, 64];   // medals that unlock each wing shape

// ---- saved things ------------------------------------------------------------------
const Save = (() => {
  const base = { name: '', color: 0, wing: 0, music: .7, sfx: .8, counts: true, emblems: true, select: 'box', ctl: 2, fps: 'max', showFps: false, rung: 1, speed: 1, quality: 'auto', buzz: true, updates: true, checked: 0, maps: [], done: {}, bonus: 0, run: null, best: 0, token: Math.random().toString(36).slice(2) + Date.now().toString(36), sky: { map: 'compass', bots: [1, null, null], mode: 'conquest', birds: 2500 } };
  const d = { ...base, n: 0 };                       // n counts saves, so the newest copy can be told apart
  function tidy() { for (const k of Object.keys(d.done)) if (/^\d-\d$/.test(k)) { const id = Campaign.OLD[+k[0] * 4 + +k[2]]; if (id) d.done[id] = (d.done[id] || 0) | d.done[k]; delete d.done[k]; } }
  const take = t => { try { const o = JSON.parse(t || 'null'); if (o && (o.n || 0) >= d.n) { if (!o.ctl && o.select === 'free') delete o.select;      // before 3.1 the loop was what everyone started with; now it is the square
        o.ctl = 2; Object.assign(d, o); if (!Array.isArray(d.maps)) d.maps = []; /* 3.0 and 3.1 had scenarios: their maps are kept */ if (Array.isArray(d.scenarios)) for (const s of d.scenarios) try { if (!d.maps.some(m => m.id === s.id)) d.maps.push({ ...Files.fromScenario(s), id: s.id || Files.newId() }); } catch (e) { } delete d.scenarios; tidy(); } } catch (e) { } };
  /* localStorage alone is not enough. Browsers write it to disk when they feel like it, sometimes
   * minutes late, and Android ends apps without warning: a level just won could be gone. So every
   * save also goes to the app's own storage, or in a browser to IndexedDB, which both write at once. */
  try { take(localStorage.getItem('helion') || localStorage.getItem('flocklight')); } catch (e) { }      // Helion was called Flocklight before version 3
  const N = Net.native(); if (N && N.load) try { take(N.load()); } catch (e) { }
  let db = null, last = '';
  const ready = new Promise(done => {
    if (N && N.load) return done(); setTimeout(done, 700);        // never hold the game up for long
    try {
      const q = indexedDB.open('helion', 1); q.onupgradeneeded = () => q.result.createObjectStore('save'); q.onerror = () => done();
      q.onsuccess = () => { db = q.result; const r = db.transaction('save').objectStore('save').get('all'); r.onsuccess = () => { take(r.result); done(); }; r.onerror = () => done(); };
    } catch (e) { done(); }
  });
  function put() {
    const { n, ...rest } = d, same = JSON.stringify(rest); if (same === last) return; last = same; d.n++; const t = JSON.stringify(d);
    try { localStorage.setItem('helion', t); } catch (e) { }
    if (N && N.save) try { N.save(t); } catch (e) { } else if (db) try { db.transaction('save', 'readwrite', { durability: 'strict' }).objectStore('save').put(t, 'all'); } catch (e) { }
  }
  return { d, put, ready, medals() { return Object.values(d.done).reduce((a, m) => a + [1, 2, 4].filter(b => m & b).length, 0) + d.bonus; }, wipe() { d.done = {}; d.bonus = 0; d.taught = 0; d.untaught = false; d.wing = 0; this.put(); } };
})();
const D = Save.d;
const buzz = ms => { if (!D.buzz) return; const N = Net.native(); if (N && N.buzz) N.buzz(ms); else if (navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { } };

// ---- the running match ----------------------------------------------------------------
let voyage = null;    // the Migration stop being played
let match = null, demo = null, colors = [], wings = [], beatAt = 0, wokeAt = 0, beatLen = .8, level = null, screen = '', lobby = null, room = null, seat = 0, lobbyView = null, stopScan = null;
const sel = new Set();          // the sun whose ring of choices is open
const flock = new Set();        // the selected birds, by number
let zoned = false, input = null, aiming = null, mouse = null, aimedAt = 0, ringSun = -1, press = new Map(), lastTap = { t: 0, i: -1 };
const view = { alpha: 0, beat: 0, sel, flock, colorOf: o => Gfx.COLORS[colors[o]] || Gfx.COLORS[5], wingOf: o => wings[o] || 0, seeStream: o => demo ? false : match && match.me >= 0 && match.sim.ally(o, match.me), drag: null, lasso: null, aim: null };
const cur = () => match || demo;

function startDemo() {
  view.me = -1; view.goal = null;
  const v = ['carousel', 'rivers', 'atlas', 'compass'][Math.floor(Math.random() * 4)], map = Maps.make(v, 4, 3), sky = 0; colors = [0, 1, 2, 3]; wings = [0, 1, 2, 4];
  demo = new Match({ role: 'solo', me: -1, slots: colors.map(() => ({ bot: true, level: 2 })), map, cfg: { seed: 1 + Math.floor(Math.random() * 1e9), mode: 'conquest' }, hooks: { events: (ev, s) => { Gfx.events(s, ev, view.colorOf); for (const e of ev) if (e[0] === 'beat') { beatAt = performance.now(); Snd.tend(); } }, over: () => { const old = demo; setTimeout(() => { if (demo === old && old) startDemo(); }, 2500); } } });
  for (let i = 0; i < 1500; i++) { const s = demo.sim; s.step(demo.queue); demo.queue = []; for (const b of demo.bots.values()) demo.queue.push(...b.think(s)); }
  Snd.setSky(); Gfx.setMap(map, sky); layout();
}
/** o: { role, me, slots, map, cfg, speed, sky, link } */
function begin(o) {
  demo = null; Workshop.stop(); Tutorial.stop(); colors = o.slots.map(s => s.color); wings = o.slots.map(s => s.wing); dropFlock(); closeRing(); aiming = null; input = null; zoned = false; press.clear(); $('toasts').textContent = '';
  view.me = o.me; view.goal = o.cfg.goal && o.cfg.goal.suns; waveSeen = false;
  match = new Match({ ...o, hooks: { events: onEvents, over: onOver } }); beatLen = BEAT / TPS / (o.speed || 1); match.speed = o.speed || 1;
  Snd.setSky(o.sky); Gfx.setMap(o.map, o.sky); lostSun = false; hintStep = 0; show(''); $('hud').hidden = false; buildHud(); layout();
}
function leaveMatch() { match = null; Workshop.stop(); level = null; voyage = null; view.goal = null; view.me = -1; $('hud').hidden = true; Tutorial.stop(); closeRing(); dropFlock(); view.labels = null; }
/** Keep the screen from turning off, but only while a match runs or others are waiting in a room. Asked four times a second. */
let lock = null, staysOn = false;
function stayOn(on) {
  if (on === staysOn) return; staysOn = on; const N = Net.native(); if (N && N.stayOn) { try { N.stayOn(on); } catch (e) { } return; }
  try { if (lock) { lock.release(); lock = null; } if (on && navigator.wakeLock) navigator.wakeLock.request('screen').then(l => { if (staysOn && !lock) lock = l; else l.release(); }, () => { }); } catch (e) { }
}

let lostSun = false, waveSeen = false;
function onEvents(ev, s) {
  Gfx.events(s, ev, view.colorOf); let clashes = 0; const me = match.me, mine = p => me >= 0 && p >= 0 && s.ally(p, me);
  for (const e of ev) switch (e[0]) {
    case 'beat': beatAt = performance.now(); Snd.tend(); if (e[1] % 2 === 0) hud(); break;
    case 'clash': clashes++; break;
    case 'send': if (e[1] === me) Snd.play('send', e[4]); break;
    case 'claim': if (e[2] === me) Snd.play('claim', e[3]); break;
    case 'strike': if (mine(e[2]) || mine(s.suns[e[1]].owner)) Snd.play('strike'); break;
    case 'capture': if (e[2] === me) { Snd.play('capture'); buzz(25); } else if (e[3] === me) { lostSun = true; Snd.play('lose'); buzz(60); } else Snd.play('far'); if (ringSun === e[1]) closeRing(); break;
    case 'grown': if (mine(e[2])) Snd.play('grown'); if (ringSun === e[1]) closeRing(); break;
    case 'attuned': if (mine(e[2])) Snd.play('attuned'); if (ringSun === e[1]) closeRing(); break;
    case 'fall': Snd.play('fall'); if (ringSun === e[1]) closeRing(); break;
    case 'collapse': Snd.play('flare'); if (e[2] === me) buzz(50); break;
    case 'aim': Snd.play('aim'); break; case 'flare': Snd.play('flare'); buzz(40); break; case 'veil': Snd.play('veil'); break; case 'gust': Snd.play('gust'); break;
    case 'gate': if (mine(e[1])) Snd.play('gate'); break; case 'bolt': Snd.play('bolt'); break; case 'storm': Snd.play('storm'); break;
    case 'cometIn': toast('A comet is crossing'); break;
    case 'comet': Snd.play('comet'); toast(e[2] === me ? 'The comet is yours' : name(e[2]) + ' took the comet', e[2]); break;
    case 'figure': { const f = s.figs[e[1]]; if (mine(e[2])) { Snd.play('figure'); toast(f.n + ' is yours: its suns hatch faster', e[2]); buzz(30); } else toast(name(e[2]) + ' holds ' + f.n, e[2]); break; }
    case 'unfigure': break;
    case 'out': toast(e[1] === me ? 'Your last sun has gone out' : name(e[1]) + ' is out', e[1]); break;
    case 'wave': Snd.play('gust'); if (!waveSeen) { waveSeen = true; toast('Wild flocks are coming in'); } break;
    case 'snuffed': if (mine(e[2])) { lostSun = true; Snd.play('lose'); buzz(50); if (ringSun === e[1]) closeRing(); } break;
    case 'titan': Snd.play('flare'); Snd.play('figure'); toast('The titan has fallen', e[2]); buzz(120); break;
    case 'night': Snd.play('night'); toast('The long night: whoever holds the most suns hatches faster'); break;
  }
  if (clashes) Snd.play('clash', clashes); if (Tutorial.on) Tutorial.heard(ev);
}
const name = p => match && match.slots[p] ? (p === match.me ? 'You' : match.slots[p].name) : 'Rival';
function toast(t, p) { const d = document.createElement('div'); d.textContent = t; if (p != null && colors[p] != null) d.style.color = Gfx.HEX[colors[p]]; const box = $('toasts'); while (box.children.length > (innerHeight < 480 ? 0 : 1)) box.firstChild.remove(); box.append(d); setTimeout(() => d.remove(), 3500); }

// ---- match over --------------------------------------------------------------------------
function onOver(team) {
  const m = match, won = m.me >= 0 && m.sim.team[m.me] === team; Snd.play(won ? 'win' : 'defeat'); closeRing(); aiming = null; dropFlock(); buzz(won ? 80 : 30); if (Tutorial.on) return Tutorial.over(won);
  let got = 0; if (won && level) { const sec = m.sim.tick / TPS; got = 1 | (sec <= level.par ? 2 : 0) | (lostSun ? 0 : 4); const k = level.id; D.done[k] = (D.done[k] || 0) | got; Save.put(); }
  if (voyage) { const r = D.run; if (won) { r.won++; r.at = 'boon'; r.hand = voyage.boons; if (voyage.goal === 'titan' && D.bonus < 40) D.bonus++; } else { r.lanterns--; r.tries++; } D.best = Math.max(D.best, r.won); Save.put(); }
  if (m.role !== 'solo' && D.bonus < 20) { D.bonus++; Save.put(); }
  setTimeout(() => { if (match === m) results(won, got, team); }, 1500);
}
function results(won, got, team) {
  const m = match, s = m.sim, t = Math.round(s.tick / TPS), clock = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'), L = level, nxt = L && nextLevel(L.id), C = Workshop.playing;
  const head = won ? 'You won' : m.me < 0 ? name(s.team.indexOf(team)) + ' won' : 'You lost';
  const again = (d, s, k) => `<button class="btn go" data-do="${d}" ${k ? `data-k="${k}"` : ''}>${s}</button>`, other = (d, s, k) => again(d, s, k).replace(' go', '');
  const acts = L ? (won && nxt ? [again('level', 'Next level', nxt), other('level', 'Play again', L.id)] : [again('level', 'Play again', L.id)]).concat(other('campaign', 'Campaign')) : C ? [again('cplay', 'Play again'), other('edback', 'Back to the editor')] : voyage ? [again('voyage', won ? 'Choose a boon' : D.run.lanterns ? 'Travel on' : 'Journey\'s end')] : lobby || room ? [again('tolobby', 'Back to the lobby'), other('leave', 'Leave')] : [again('again', 'Play again'), other('home', 'Main menu')];
  open(`<div class="screen modal"><div class="panel wide">${bar(head, '', acts[0])}
   <div class="split"><div><canvas id="graph" aria-label="Birds over time"></canvas><p class="note">Birds over time, ${clock} played</p></div>
   <div class="tab"><span>Player</span><span>Beaten</span><span>Lost</span>${s.pl.map((p, i) => `<b style="color:${Gfx.HEX[colors[i]]}">${esc(name(i))}</b><b>${p.kills}</b><b>${p.lost}</b>`).join('')}</div></div>
   ${L && won ? medalList(got, L.par) : ''}${acts.length > 1 ? `<div class="row">${acts.slice(1).join('')}</div>` : ''}</div></div>`, 'results');
  const c = $('graph'), W = c.clientWidth, H = c.clientHeight, r = Math.min(3, devicePixelRatio || 1), g = c.getContext('2d'), h = m.hist; c.width = W * r; c.height = H * r; g.scale(r, r); const top = Math.max(20, ...h.flat());
  g.strokeStyle = 'rgba(163,196,182,.22)'; for (let i = 0; i <= 3; i++) { g.beginPath(); g.moveTo(0, 2 + (H - 4) * i / 3); g.lineTo(W, 2 + (H - 4) * i / 3); g.stroke(); }
  for (let p = 0; p < s.np; p++) { g.strokeStyle = Gfx.HEX[colors[p]]; g.lineWidth = 2.4; g.lineJoin = 'round'; g.beginPath(); h.forEach((v, i) => g.lineTo(i / Math.max(1, h.length - 1) * W, H - 2 - v[p] / top * (H - 8))); g.stroke(); }
}
const medalList = (m, par) => `<div class="medals"><div class="${m & 1 ? 'on' : ''}"><i></i>Win the level</div><div class="${m & 2 ? 'on' : ''}"><i></i>Win within ${Math.floor(par / 60)}:${String(par % 60).padStart(2, '0')}</div><div class="${m & 4 ? 'on' : ''}"><i></i>Never lose a sun</div></div>`;

// ---- campaign -----------------------------------------------------------------------------
const LEVELS = Campaign.LEVELS, lvIndex = k => LEVELS.findIndex(l => l.id === k), nextLevel = k => { const n = LEVELS[lvIndex(k) + 1]; return n && n.id; };
/** Open once either of the two levels before it is won, so one hard level never blocks the way. */
const isOpen = i => i === 0 || !!D.done[LEVELS[i].id] || !!D.done[LEVELS[i - 1].id] || (i > 1 && !!D.done[LEVELS[i - 2].id]);
// Where each chapter's six levels sit on its picture, in percent.
const SHAPES = [[[9, 74], [24, 40], [41, 60], [57, 34], [73, 58], [90, 40]], [[9, 24], [25, 62], [42, 34], [58, 72], [74, 40], [91, 66]], [[8, 52], [23, 26], [40, 50], [57, 74], [73, 52], [90, 40]], [[10, 30], [22, 66], [41, 76], [60, 66], [73, 34], [90, 60]], [[9, 68], [26, 36], [41, 64], [57, 26], [74, 58], [91, 34]], [[9, 40], [24, 70], [42, 44], [58, 70], [75, 38], [90, 68]], [[9, 62], [25, 78], [42, 62], [58, 78], [74, 62], [90, 78]], [[9, 30], [24, 56], [41, 34], [58, 62], [74, 34], [90, 52]]];
/** Seats with colours and names. Yours is your own; rivals get the ones left over, wild flocks a pale one. */
const chartY = y => 21 + y * .74;   // leave room for the chapter's name
function dress(seats) {
  const taken = new Set([D.color]), free = L => { for (const c of L) if (!taken.has(c)) { taken.add(c); return c; } return 0; }; let n = 0;
  return seats.map((q, i) => i === 0 ? { ...q, name: D.name || 'You', color: D.color, wing: D.wing } : q.wild ? { ...q, name: 'Wild flock', color: free([5, 4, 1]), wing: 1 } : { ...q, name: ['Ember', 'Frost', 'Thorn'][n], color: free([2, 1, 3, 4, 0]), wing: ++n % 6 });
}
const newSeed = () => 1 + Math.floor(Math.random() * 1e9);
function playLevel(k) {
  const l = LEVELS[lvIndex(k)]; if (!l) return; dropRoom(); voyage = null;
  begin({ role: 'solo', me: 0, slots: dress(Campaign.seats(l)), map: JSON.parse(JSON.stringify(l.map)), cfg: { seed: newSeed(), mode: 'conquest', goal: l.goal }, speed: D.speed, sky: l.sky }); level = l; tellHint(); hud();
}
// For those who skip the tutorial: the first two levels walk through the basics one line at a time.
let hintStep = 0;
const HINTS = {
  'first-light': [[() => true, 'Press your sun and drag to an unlit one', m => m.sim.n && Array.prototype.some.call(m.sim.tgt.subarray(0, m.sim.n), (t, i) => t >= 0 && m.sim.own[i] === 0)], [() => true, 'When it is full, the sun is yours', m => m.sim.pl[0].suns > 1], [() => true, 'Each sun you light hatches more birds. Light another', m => m.sim.pl[0].suns > 2], [() => true, 'Now drag across the sky over some of your birds, then tap a sun to send just those', () => zoned], [() => true, 'Birds in flight can be selected and sent elsewhere too. Take the rival sun', m => m.sim.suns[4].hp < 30 || m.sim.suns[4].owner !== 1]],
  'taller-flames': [[() => true, 'Tap your sun and pick a path', m => m.sim.suns[0].job || m.sim.suns[0].tier > 0], [() => true, 'Birds dive in until it is paid for', m => m.sim.suns[0].tier > 0], [() => true, 'It grew as well: bigger suns hatch faster. Now spread out', m => m.sim.pl[0].suns > 3]],
};
function tellHint() { const h = level && !Tutorial.all && HINTS[level.id]; let t = ''; if (h && match) { while (h[hintStep] && h[hintStep][2](match)) hintStep++; if (h[hintStep]) t = h[hintStep][1]; } if (aiming) t = aiming === 'veil' ? 'Tap the sun to veil' : 'Drop the flare. It burns your birds too'; else if (lacking && performance.now() - lackAt < 2200) t = lackSay; else if (ringTip || ringSaid) t = ringTip || ringSaid; if (!t && !Tutorial.on) t = firstGlass(); if ($('hint').textContent !== t) $('hint').textContent = t; }
/** The first time Gust lights up, on the first few matches, one line explains the glass. */
let glassAt = 0;
function firstGlass() {
  if (!match || match.me < 0 || !match.sim.full || (D.glass || 0) >= 2) return ''; const c = match.sim.pl[match.me].charge; if (glassAt && glassAt.m === match) return performance.now() - glassAt.t < 7000 ? glassAt.say : '';
  if (c < RULES.gustCost || !POWERS.every(p => match.sim.can(p.k))) return ''; glassAt = { m: match, t: performance.now(), say: 'Gust is ready. Wait for the next step and it is Veil, then Flare.' }; D.glass = (D.glass || 0) + 1; Save.put(); return glassAt.say;
}

// ---- screens ----------------------------------------------------------------------------------
function open(html, id) { $('ui').innerHTML = html; screen = id; $('hud').classList.toggle('under', !!html); $('toasts').classList.toggle('over', !!html && id !== 'editor'); openedAt = wokeAt = performance.now(); view.covered = html.startsWith('<div class="screen solid"'); }
/** The top of a screen or a panel: the way back, its name, and on the right its main action or how things stand. */
const bar = (t, to = 'home', end = '') => `<div class="bar">${to ? `<button class="back" data-do="${to}" aria-label="Back">${icon('back')}</button>` : ''}<h2>${t}</h2>${end}</div>`;
/** One line of a list: what it is, and its control. */
const line = (t, html) => `<div class="set"><span>${t}</span>${html}</div>`;
const field = (t, html) => `<label class="set"><span>${t}</span>${html}</label>`;
const choose = (act, list, cur) => `<div class="seg">${list.map(o => `<button data-do="${act}" data-v="${o[0]}" aria-pressed="${String(cur) === String(o[0])}">${o[1]}</button>`).join('')}</div>`;
/** An on and off switch. In a menu, `act` is what it does. */
const flip = (t, on, attrs) => `<label class="ck"><span>${t}</span><input type="checkbox" role="switch" ${attrs} ${on ? 'checked' : ''}></label>`;
const swatches = (attr, val, used) => `<div class="sw">${Gfx.HEX.map((h, i) => `<button data-do="${attr}" data-v="${i}" aria-pressed="${i === val}" aria-label="${Gfx.COLOR_NAMES[i]}" style="--c:${h}" ${used && used.has(i) ? 'disabled' : ''}><i></i></button>`).join('')}</div>`;
const wingRow = () => { const m = Save.medals(); return `<div class="pick">${Gfx.WINGS.map((w, i) => `<button data-do="wing" data-v="${i}" aria-pressed="${D.wing === i}" ${m < MEDAL_NEED[i] ? 'disabled' : ''}>${w}${m < MEDAL_NEED[i] ? ', ' + MEDAL_NEED[i] + ' medals' : ''}</button>`).join('')}</div>`; };
const opt = (v, t, cur) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(t)}</option>`;
// Parts of the game a custom or online match can go without.
const PARTS = [['figures', 'Constellations', 'constellations'], ['attune', 'Paths', 'paths'], ...POWERS.map(p => [p.k, p.n, p.n])];
/** What a match goes without, in words. */
const without = S => { const off = PARTS.filter(p => S[p[0]] === false), all = POWERS.every(p => S[p.k] === false); return [...off.filter(p => !all || !POWERS.some(q => q.k === p[0])).map(p => p[2]), ...(all ? ['powers'] : [])].map(t => ', no ' + t).join(''); };
const CAPS = [1000, 2500, 5000];
const SPEEDS = [[.75, 'Calm'], [1, 'Normal'], [1.4, 'Fast']];

const SCREENS = {
  ''() { open('', ''); },
  home() {
    if (match) leaveMatch(); if (!demo) startDemo();
    open(`<div class="screen shade home"><div><h1>Helion</h1><p class="sub">Send your birds from sun to sun until the whole sky is yours.</p></div>
    <nav class="menu">${Tutorial.due ? '<button class="go" data-do="teach" data-v="0">Tutorial</button>' : ''}<button data-do="campaign">Campaign</button><button data-do="voyage">Migration</button><button data-do="custom">Custom match</button><button data-do="online">Multiplayer</button><button data-do="workshop">Map editor</button>${Tutorial.due ? '' : '<button data-do="lessons">Tutorial</button>'}<button data-do="help">How to play</button><button data-do="settings">Settings</button></nav></div>`, 'home'); Updates.offer();
  },
  campaign() {
    if (match) leaveMatch(); if (!demo) startDemo(); const next = LEVELS.findIndex((l, i) => isOpen(i) && !D.done[l.id]), won = LEVELS.filter(l => D.done[l.id]).length; let at = 0;
    open(`<div class="screen solid"><div class="wrap">${bar('Campaign', 'home', `<p class="end note">${won} of ${LEVELS.length} levels won<br>${Save.medals()} medals</p>`)}<div class="chart">${Campaign.CHAPTERS.map((c, i) => {
      const P = SHAPES[i], idx = at; at += c.levels.length; const got = c.levels.reduce((a, l) => a + [1, 2, 4].filter(b => D.done[l.id] & b).length, 0);
      return `<section class="chap ${isOpen(idx) ? '' : 'shut'}"><div class="pic" style="background-image:url(${Gfx.thumb(c.sky)})"><header><h3>${c.name}</h3><span>${got}/${c.levels.length * 3}</span></header><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${P.slice(1).map((p, j) => `<line vector-effect="non-scaling-stroke" x1="${P[j][0]}" y1="${chartY(P[j][1])}" x2="${p[0]}" y2="${chartY(p[1])}" class="${D.done[c.levels[j].id] && D.done[c.levels[j + 1].id] ? 'on' : ''}"/>`).join('')}</svg>${P.map((p, j) => { const l = c.levels[j], d = D.done[l.id] || 0, op = isOpen(idx + j); return `<button class="lv ${d ? 'won' : op ? 'open' : ''} ${idx + j === next ? 'next' : ''} ${l.goal && l.goal.k === 'take' && l.map.suns[l.goal.suns[0]].titan ? 'boss' : ''}" style="left:${p[0]}%;top:${chartY(p[1])}%" data-do="brief" data-k="${l.id}" ${op ? '' : 'disabled'} aria-label="${esc(l.name)}">${j + 1}<span class="m">${[1, 2, 4].map(b => `<i class="${d & b ? 'on' : ''}"></i>`).join('')}</span></button>`; }).join('')}</div><p class="note">${c.about}</p></section>`;
    }).join('')}</div><section class="stack foot"><h3>Shapes for your birds</h3><p class="note">Medals unlock them. Titans in Migration and online matches earn medals too.</p>${wingRow()}</section></div></div>`, 'campaign');
  },
  brief(k) {
    const l = LEVELS[lvIndex(k)]; if (!l) return; const hz = [l.map.fog && 'Darkness', l.map.wells && 'Gravity wells', l.map.suns.some(s => s.storm) && 'Storm stars', l.map.reefs && 'Reefs', l.map.waves && 'Wild flocks', l.map.suns.some(s => s.tide) && 'Sleeping suns', l.map.gates && 'Gates', l.map.suns.some(s => s.a && !s.titan) && 'Upgraded suns', l.map.currents && 'Currents', l.map.comets && 'Comets'].filter(Boolean);
    open(`<div class="screen modal"><div class="panel wide">${bar(esc(l.name), 'campaign', `<button class="btn go" data-do="level" data-k="${k}">Start</button>`)}<div class="split"><canvas class="prev" id="prev" style="background-image:url(${Gfx.thumb(l.sky)})"></canvas><div class="stack"><p class="goal">${esc(Campaign.goalText(l))}</p><p>${esc(l.tip)}</p>${Tutorial.due ? '<button class="btn" data-do="teach" data-v="0">Learn the controls first</button>' : ''}${medalList(D.done[k] || 0, l.par)}<p class="note">${[l.chap, ...hz].join(', ')}</p></div></div></div></div>`, 'brief');
    const seats = dress(Campaign.seats(l)); preview($('prev'), l.map, seats.map(q => Gfx.HEX[q.color]), l.goal);
  },
  voyage() {
    if (match) leaveMatch(); if (!demo) startDemo(); const r = D.run; voyage = null;
    const lamps = n => `<span class="dots" role="img" aria-label="${n} lanterns left">${Array.from({ length: Math.max(3, n) }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
    const own = r ? Voyage.BOONS.filter(b => r.boons[b.id]).map(b => `<span title="${esc(b.d)}">${b.n}${r.boons[b.id] > 1 ? ' x' + r.boons[b.id] : ''}</span>`).join('') : '', boons = `<div class="chips">${own}</div>`;
    const page = (t, end, html) => open(`<div class="screen solid"><div class="wrap">${bar(t, 'home', end)}<div class="stack">${html}</div></div></div>`, 'voyage'), at = r ? `<div class="end run">Stop ${r.stop}${lamps(r.lanterns)}</div>` : '';
    if (!r) return page('Migration', '<button class="btn go" data-do="vstart">Set out</button>', `<div class="two"><div class="stack"><p>Your flock crosses one sky after another, and no two journeys are alike. Choose one of three skies at each stop. Win it, and pick a boon that lasts for the rest of the way.</p><p>Rivals grow sharper as you go. Every fifth stop is a titan. You carry three lanterns, and losing a sky puts one out.</p>${D.best ? `<p class="note">Your best journey: ${D.best} ${D.best === 1 ? 'sky' : 'skies'} won</p>` : ''}</div><div class="prev tall" style="background-image:url(${Gfx.thumb(8)})"></div></div>`);
    if (r.lanterns <= 0) return page('Journey\'s end', '<button class="btn go" data-do="vstart">Set out again</button>', `<p>Your last lantern went out at stop ${r.stop}, after ${r.won} ${r.won === 1 ? 'sky' : 'skies'} won.${r.won >= D.best && r.won ? ' That is your best journey yet.' : ` Your best is ${D.best}.`}</p>${own ? `<p class="note">The boons you carried</p>${boons}` : ''}`);
    if (r.at === 'boon') return page('Choose a boon', at, `${own ? boons : ''}<div class="cards few">${Voyage.hand(r, r.hand || 3).map(b => `<button class="card boon" data-do="vboon" data-v="${b.id}"><b>${b.n}</b><span>${b.d}</span>${r.boons[b.id] ? `<em>You have ${r.boons[b.id]}</em>` : ''}</button>`).join('')}</div>`);
    const O = Voyage.offers(r); page(r.stop % 5 === 0 ? 'A titan bars the way' : 'Choose a sky', at, `${own ? boons : ''}<div class="cards few">${O.map((o, i) => `<button class="card" data-do="vgo" data-v="${i}"><canvas class="prev" id="v${i}" style="background-image:url(${Gfx.thumb(o.sky)})"></canvas><b>${Voyage.SKIES[o.sky]}</b><span class="goal">${Voyage.goalText(o)}</span><span>${Voyage.HAZARDS[o.hazard]}${o.rivals > 1 ? `, ${o.rivals} rivals` : ''}</span>${o.boons > 3 ? '<em>One more boon to choose from</em>' : ''}</button>`).join('')}</div><div class="row foot"><button class="btn bad" data-do="vend" id="vend">End this journey</button></div>`);
    O.forEach((o, i) => { const g = Voyage.sky(r, o); preview($('v' + i), g.map, dress(g.seats).map(q => Gfx.HEX[q.color]), g.cfg.goal); });
  },
  lessons() {
    if (match) leaveMatch(); if (!demo) startDemo();
    open(`<div class="screen solid"><div class="wrap">${bar('Tutorial')}<p class="note">Five short lessons, a minute or two each. You learn by doing, and nothing can go wrong.</p><div class="list lessons">${Tutorial.LESSONS.map((l, i) => `<button class="set" data-do="teach" data-v="${i}">${icon(l.i)}<span><b>${i + 1}. ${l.n}</b><br><span class="note">${l.about}</span></span>${(D.taught || 0) >> i & 1 ? `<span class="done" aria-label="Done">${icon('check')}</span>` : ''}</button>`).join('')}</div></div></div>`, 'lessons');
  },
  taught() {
    if (!demo) startDemo(); const first = LEVELS.find((l, i) => isOpen(i) && !D.done[l.id]) || LEVELS[0];
    open(`<div class="screen modal"><div class="panel">${bar('You can play Helion now', '')}<p>That was everything you need. Gates, storms, black holes and titans come up one at a time in the campaign.</p><nav class="menu"><button class="go" data-do="brief" data-k="${first.id}">Start the campaign</button><button data-do="custom">Custom match</button><button data-do="home">Home</button></nav></div></div>`, 'taught');
  },
  help() {
    const H = [['zone', 'Select', 'Drag across the sky to open a square. Every bird of yours inside it is selected, whether it is circling a sun or already flying. Settings can turn the square into a circle or a loop.'], ['send', 'Send', 'Tap any sun and the selected birds go there. Tap one of your own to call them back. A flock can change its mind as often as you like.'], ['drag', 'All at once', 'Drag from your sun to another to send everything that circles it. Drag through several of your suns to send from all of them. Tap a sun twice, or the screen with three fingers, to select every bird you have.'], ['stream', 'Streams', 'Hold the drag over its target for a moment. Birds will keep flying there on their own.'], ['grow', 'Upgrade', 'Tap your sun to upgrade it. The first upgrade picks a path. Each upgrade also makes it bigger, as far as its size allows. The dots under a sun show how many it has room for.'], ...ATTS.slice(1).map((a, k) => [a.i, a.n, a.up.map((u, j) => `${ROMAN[j + 1]}: ${u}`).join('. ') + `. Costs ${RULES.upCost[k + 1].join(', ')} birds.`]), ['x', 'Losing a sun', 'A captured sun shrinks by a level and forgets its path, so its new owner can pick one.'], ['collapse', 'Collapse', 'Changed your mind? Tap an upgraded sun, then its small button, and choose Collapse. It caves in, bursts a second later and is a plain sun of level 1 again. The birds you spent on it are gone.'], ['figure', 'Constellations', 'Dotted lines join suns into constellations. Hold every sun in one and they all hatch 30% faster.'], ['gust', 'Gust', 'The first step of the glass. Every bird you have flies twice as fast for six beats.'], ['veil', 'Veil', 'Two steps. For ten beats nothing can reach the sun you choose. Your birds inside are safe, and rivals who wait at its edge slowly burn.'], ['flare', 'Flare', 'The whole glass. After a short warning it burns three birds in four in a circle and a quarter of the health of suns there. Your own are hurt too, so keep them out of it.'], ['titan', 'Titans', 'Huge suns whose guard never leaves them. Wear one down with everything you have, and it becomes yours.'], ['tide', 'Sleeping suns', 'Suns with a small moon sleep half the time. Asleep they hatch nothing and take double damage.'], ['reef', 'Reefs', 'Part of any flock that crosses the rocks is lost. The gaps are safe.']];
    open(`<div class="screen solid"><div class="wrap">${bar('How to play')}<div class="help">${H.map(h => `<div>${icon(h[0])}<h3>${h[1]}</h3><p>${h[2]}</p></div>`).join('')}</div>
    <p class="note foot">Birds of rival colours destroy each other one for one. Powers share one glass that fills in three equal steps, about 20 seconds each. Gust takes one step, Veil takes two, and Flare takes the whole glass. Each is worth its price at the right moment: Gust when an attack sets out, Veil when rivals are almost there, Flare when they crowd together and your own birds are out of the way, because it burns everyone in the circle. Holding a constellation fills it a third faster, and a comet gives a whole step. Pinch or scroll to zoom. With a mouse, the right button sends too, and Shift adds to what is selected. On a keyboard: Q, W, E are the powers, Space selects everything, Esc lets go or pauses.</p></div></div>`, 'help');
  },
  settings(from) {
    const back = from === 'pause' ? 'pause' : 'home';
    const sound = (k, t) => field(t, `<input type="range" id="${k}" min="0" max="1" step=".05" value="${D[k]}">`), onoff = (t, act, on) => flip(t, on, `data-on="${act}"`);
    open(`<div class="screen solid"><div class="wrap">${bar('Settings', back)}<div class="two">
    <section class="list"><h3>You</h3>${field('Your name', `<input type="text" id="name" maxlength="14" value="${esc(D.name)}" placeholder="Player" autocomplete="off">`)}${line('Your colour', swatches('color', D.color))}${line('Your birds', wingRow())}
    <h3>Sound</h3>${sound('music', 'Music')}${sound('sfx', 'Effects')}${onoff('Vibration', 'vibe', D.buzz)}</section>
    <section class="list"><h3>Match</h3>${line('Select with', choose('select', [['box', 'Square'], ['circle', 'Circle'], ['free', 'Loop']], D.select))}${line('Solo speed', choose('speed', SPEEDS, D.speed))}${onoff('Bird counts', 'counts', D.counts)}${onoff('Path emblems', 'emblems', D.emblems)}
    <h3>Picture</h3>${line('Graphics', choose('quality', [['auto', 'Auto'], ['1', 'High'], ['.6', 'Low']], D.quality))}${line('Frame rate', choose('fps', [['max', 'Highest'], ['60', '60']], D.fps === '60' ? '60' : 'max'))}${onoff('Show frame rate', 'showfps', D.showFps)}</section>
    ${from === 'pause' ? '' : `<section class="stack"><h3>Move to another device</h3><p class="note">Settings alone, or everything: settings, medals, journey and maps.</p><div class="row"><button class="btn" data-do="export1">Export settings</button><button class="btn" data-do="export2">Export everything</button><button class="btn" data-do="import" data-from="settings">Import</button></div></section>
    <section class="stack"><h3>Version ${VERSION}</h3>${Updates.available() ? onoff('Look for updates when the game opens', 'updauto', D.updates) : ''}<div class="row">${Updates.available() ? '<button class="btn" data-do="updcheck">Check now</button>' : ''}<button class="btn" data-do="licenses">Licenses</button><button class="btn bad" data-do="wipe" id="wipe">Reset progress</button></div></section>`}</div></div></div>`, 'settings');
  },
  licenses() {
    const L = JSON.parse($('licenses').textContent);
    open(`<div class="screen solid"><div class="wrap">${bar('Licenses', 'settings')}<div class="stack"><p>Helion is free software. You may use, change and share it under the GNU General Public License, version 3. Its source code is at github.com/lionblaze55/helion. The other works here come with the game, each under its own license.</p>
    <div class="list">${L.map(l => `<details><summary class="set"><span><b>${esc(l.name)}</b><br><span class="note">${esc(l.what)}</span></span><span class="note">${esc(l.kind)}</span></summary><div class="notes">${esc(l.text)}</div></details>`).join('')}</div></div></div></div>`, 'licenses');
  },
  pause() {
    if (!match) return SCREENS.home(); if (match.sim.over >= 0) return;      // it is over: the result is about to show
    if (match.role === 'solo') match.paused = true;
    const solo = match.role === 'solo', C = Workshop.playing, N = Tutorial.on && Tutorial.LESSONS[Tutorial.lesson], say = N ? `<p class="goal">Lesson ${Tutorial.lesson + 1}: ${N.n}</p>` : !solo ? '<p class="note">The match keeps going while this is open.</p>' : level ? `<p class="goal">${esc(Campaign.goalText(level))}</p><p class="note">${esc(level.tip)}</p>` : voyage ? `<p class="goal">${Voyage.goalText(voyage)}</p>` : C ? `<p class="note">Trying out ${esc(C.name)}</p>` : '';
    open(`<div class="screen modal"><div class="panel">${bar(solo ? 'Paused' : 'Menu', '')}${say}<nav class="menu"><button class="go" data-do="resume">Keep playing</button>${level ? `<button data-do="level" data-k="${level.id}">Restart level</button>` : N ? `<button data-do="teach" data-v="${Tutorial.lesson}">Start this lesson again</button><button data-do="skiplesson">Skip this lesson</button>` : C ? '<button data-do="cplay">Restart</button>' : ''}${solo ? '<button data-do="settings" data-from="pause">Settings</button>' : ''}${voyage ? '<button data-do="vquit">Give up this sky, for a lantern</button>' : `<button data-do="${level ? 'campaign' : N ? 'lessons' : room ? 'leave' : C ? 'edback' : 'home'}">${C ? 'Back to the editor' : N ? 'Leave the tutorial' : 'Leave match'}</button>`}</nav></div></div>`, 'pause');
  },
  online(msg) {
    if (match) leaveMatch(); if (!demo) startDemo(); if (stopScan) { stopScan(); stopScan = null; }
    const N = Net.native(), rooms = Net.canRooms();
    const enter = (form, id, hint, more) => `<form class="row" id="${form}"><input type="text" id="${id}" placeholder="${hint}" aria-label="${hint}" autocomplete="off" spellcheck="false" ${more}><button class="btn">Join</button></form>`;
    open(`<div class="screen solid"><div class="wrap">${bar('Multiplayer', 'home', `<div class="end"><label>Your name<input type="text" id="name" maxlength="14" value="${esc(D.name)}" placeholder="Player" autocomplete="off"></label></div>`)}<div class="stack"><p id="msg" class="err" role="alert">${esc(typeof msg === 'string' ? msg : '')}</p>
    <div class="two"><section class="stack"><h3>Room code</h3>${rooms ? `<p class="note">Over the internet, for up to four people. Bots can fill the rest.</p><button class="btn go" data-do="hostroom">Open a room</button>${enter('joinform', 'code', 'Room code', 'maxlength="8" autocapitalize="characters"')}`
      : `<p class="note">${Net.inClaude() ? 'This preview page cannot connect to other players. Room codes work in the Android app and in the index.html file.' : 'This browser cannot connect to other players directly.'}</p>`}</section>
    <section class="stack"><h3>LAN</h3><p class="note">Same Wi-Fi, no internet needed.${N && N.lanStart ? '' : Net.inClaude() ? ' LAN games need the Android app on at least one phone.' : ' One phone hosts with the Android app. Anyone else can join from the app or a browser.'}</p>${N && N.lanStart ? '<button class="btn go" data-do="hostlan">Host on this phone</button>' : ''}
    ${Net.inClaude() ? '' : `<div class="games" id="games">${N && N.scanStart ? '<p class="note">Looking for games nearby</p>' : ''}</div>${enter('lanform', 'ip', 'Host address', 'inputmode="url"')}`}</section></div></div></div></div>`, 'online');
    lookForGames();
  },
  lobby() {
    const v = lobbyView; if (!v) return; const host = !!lobby, solo = host && !room, S = v.set, n = v.seats.filter(Boolean).length, me = v.seats[seat] || {}, mine = D.maps.filter(m => Files.players(m) > 1);
    const used = new Set(v.seats.filter((s, i) => s && i !== seat).map(s => s.color));
    const rows = v.seats.map((s, i) => !s ? `<div class="seat"><span class="dot none"></span><div class="who"><span>${solo ? 'Empty' : 'Open seat'}</span></div>${host ? `<button class="btn" data-do="addbot">Add bot</button>` : ''}</div>` :
      `<div class="seat">${i === seat ? `<button class="dot" data-do="mycolor" aria-label="Change colour" style="--c:${Gfx.HEX[s.color]}"></button>` : `<span class="dot" style="--c:${Gfx.HEX[s.color]}"></span>`}<div class="who"><b>${esc(s.name)}</b><span>${i === seat ? 'You' : s.bot ? 'Bot' : s.away ? 'Away' : ''}${s.host && i !== seat ? 'Host' : ''}${!solo && !s.bot && !s.host ? (i === seat ? ', ' : '') + (s.ready ? 'ready' : 'not ready') : ''}</span></div>
      ${S.teams ? `<button class="btn" data-do="team" data-v="${i}" ${host || i === seat ? '' : 'disabled'}>Team ${s.team + 1}</button>` : ''}
      ${s.bot ? (host ? `<select data-ch="botlevel" data-v="${i}" id="bot${i}" aria-label="Skill of ${esc(s.name)}">${Bots.LEVELS.map((l, k) => opt(k, l.name, s.level)).join('')}</select>` : `<span class="note">${Bots.LEVELS[s.level].name}</span>`) : ''}
      ${host && i ? `<button class="x" data-do="unseat" data-v="${i}" aria-label="Remove ${esc(s.name)}">${icon('x')}</button>` : ''}</div>`).join('');
    const why = host ? lobby.problem() : ''; const head = solo ? 'Custom match' : host ? (room.kind === 'lan' ? 'LAN game' : 'Room') : 'Lobby';
    const invite = !solo && host ? (room.kind === 'lan' ? `<div class="stack"><p class="note">Others on this Wi-Fi will see your game in the app, or can open this address in a browser:</p><p class="code ip">${esc(room.address)}</p></div>` : `<div class="stack"><p class="note">Friends join with this code:</p><p class="code">${esc(room.code)}</p>${/^http/.test(location.protocol) ? '<button class="btn" data-do="copylink" id="copylink">Copy invite link</button>' : ''}</div>`) : '';
    const keep = document.querySelector('#ui .screen'), top = keep && screen === 'lobby' ? keep.scrollTop : 0;
    const main = host ? `<button class="btn go" data-do="start" ${why ? 'disabled' : ''}>Start match</button>` : v.playing ? '' : `<button class="btn ${me.ready ? '' : 'go'}" data-do="ready">${me.ready ? 'Not ready' : 'Ready'}</button>`, wait = host ? why : v.playing ? 'A match is under way. You will join the next one.' : me.ready ? 'Waiting for the host to start' : '';
    const known = Maps.VERSUS.find(m => m.id === S.map) || {}, about = S.custom ? `${S.custom.by ? 'Made by ' + S.custom.by + '. ' : ''}Up to ${Files.players(S.custom)} players` : known.note || '', pickOne = (t, ch, id, html) => field(t, `<select data-ch="${ch}" id="${id}">${html}</select>`);
    const rules = !host ? `<p class="note">${S.mode === 'dominion' ? 'Dominion' : 'Conquest'}, ${S.teams ? 'teams' : 'free for all'}, ${SPEEDS.find(s => s[0] === S.speed)[1].toLowerCase()} speed, up to ${S.cap | 0} birds each${without(S)}</p>`
      : `<div class="list">${S.custom && Files.players(S.custom) > 1 ? line('Your place on it', choose('place', Files.homes(S.custom).map((_, i) => [i, i + 1]), S.home | 0)) : ''}${pickOne('To win', 'mode', 'modesel', opt('conquest', 'Be the last with suns', S.mode) + opt('dominion', 'Hold the most suns', S.mode))}${pickOne('Birds each', 'cap', 'capsel', CAPS.map(n => opt(n, 'Up to ' + n, S.cap)).join(''))}${line('Sides', choose('teams', [['', 'Free for all'], ['1', 'Teams']], S.teams ? '1' : ''))}${line('Speed', choose('mspeed', SPEEDS, S.speed))}${PARTS.map(p => flip(p[1], S[p[0]] !== false, `data-ch="part" data-v="${p[0]}" id="part-${p[0]}"`)).join('')}</div>`;
    open(`<div class="screen solid"><div class="wrap">${bar(head, solo ? 'home' : 'leave', main)}<div class="lob"><div class="stack">${wait ? `<p class="note">${esc(wait)}</p>` : ''}${invite}<div>${rows}</div></div>
      <div class="opts"><canvas class="prev" id="prev" style="background-image:url(${Gfx.thumb(Lobby.skyOf(S))})"></canvas>${host ? pickOne('Map', 'map', 'mapsel', Maps.VERSUS.map(m => opt(m.id, m.name, S.map)).join('') + (mine.length ? `<optgroup label="Your maps">${mine.map(m => opt('my:' + m.id, m.name, S.map)).join('')}</optgroup>` : '')) : `<h3>${esc(S.custom ? S.custom.name : known.name || '')}</h3>`}${about ? `<p class="note">${esc(about)}</p>` : ''}${S.custom && !host ? '<button class="btn" data-do="keepmap">Keep this map</button>' : ''}${host && S.map === 'random' ? '<button class="btn" data-do="reroll">Another sky</button>' : ''}${rules}</div></div></div></div>`, 'lobby');
    const el = document.querySelector('#ui .screen'); if (el) { el.scrollTop = top; if (keep && top >= 0) el.style.animation = 'none'; }
    { const m = Lobby.mapOf(S, n); if (S.figures === false) m.figs = []; preview($('prev'), m, v.seats.filter(Boolean).map(s => Gfx.HEX[s.color])); }
  },
  wait(t) { open(`<div class="screen modal"><div class="panel">${bar(esc(t), 'cancel')}<p class="note">This can take a few seconds.</p></div></div>`, 'wait'); },
};
/** Listen for games on this Wi-Fi, while the online screen is open and somebody can see it. Listening keeps the Wi-Fi awake. */
function lookForGames() {
  const N = Net.native(), want = screen === 'online' && !document.hidden && N && N.scanStart; if (stopScan) { stopScan(); stopScan = null; } if (!want) return;
  stopScan = Net.scan(list => { const g = $('games'); if (!g) return; g.innerHTML = list.length ? list.map(x => `<button class="set" data-do="joinlan" data-v="${esc(x.ip)}"><b>${esc(x.name)}</b><span class="note">${x.players | 0} of 4</span></button>`).join('') : '<p class="note">Looking for games nearby</p>'; });
}
function show(id, a) { if (id !== 'online' && stopScan) { stopScan(); stopScan = null; } SCREENS[id](a); }
/** A small chart of the chosen map. */
function preview(c, m, cols, goal) {
  if (!c) return; const W = c.clientWidth, H = c.clientHeight, r = Math.min(2, devicePixelRatio || 1), g = c.getContext('2d'); c.width = W * r; c.height = H * r; const s = Math.min(W / m.w, H / m.h) * r; g.translate((c.width - m.w * s) / 2, (c.height - m.h * s) / 2); g.scale(s, s);
  const pos = q => q.orb ? { x: q.orb.x + Math.cos(q.orb.a * 6.283) * q.orb.r, y: q.orb.y + Math.sin(q.orb.a * 6.283) * q.orb.r } : q, ln = 2.4 / s;
  g.strokeStyle = 'rgba(190,220,205,.45)'; g.lineWidth = ln * .7; g.setLineDash([ln * 3, ln * 4]); for (const f of m.figs) { g.beginPath(); f.s.forEach(i => { const p = pos(m.suns[i]); g.lineTo(p.x, p.y); }); g.stroke(); }
  g.setLineDash([]); g.strokeStyle = 'rgba(130,215,215,.35)'; for (const k of m.currents || []) { g.lineWidth = k.w; g.lineCap = 'round'; g.beginPath(); g.moveTo(k.x1, k.y1); g.lineTo(k.x2, k.y2); g.stroke(); }
  g.lineWidth = ln; g.strokeStyle = '#a9e4ff'; for (const k of m.gates || []) { g.globalAlpha = .3; g.beginPath(); g.moveTo(k[0], k[1]); g.lineTo(k[2], k[3]); g.stroke(); g.globalAlpha = 1; for (const e of [0, 2]) { g.beginPath(); g.arc(k[e], k[e + 1], 26, 0, 7); g.stroke(); } }
  g.strokeStyle = 'rgba(225,215,200,.8)'; g.lineCap = 'butt'; g.setLineDash([ln * 1.6, ln * 1.6]); for (const r of m.reefs || []) { g.lineWidth = ln * 2.6; const safe = (x, y) => (r.gaps || []).some(q => Math.hypot(x - q[0], y - q[1]) < q[2]); g.beginPath(); let pen = false; for (let i = 0; i <= 90; i++) { const u = i / 90, x = r.r ? r.x + Math.cos(u * 6.283) * r.r : r.x1 + (r.x2 - r.x1) * u, y = r.r ? r.y + Math.sin(u * 6.283) * r.r : r.y1 + (r.y2 - r.y1) * u; if (safe(x, y)) pen = false; else { pen ? g.lineTo(x, y) : g.moveTo(x, y); pen = true; } } g.stroke(); } g.setLineDash([]); g.lineWidth = ln;
  for (const w of m.wells || []) for (const q of [30, 62, 100]) { g.strokeStyle = `rgba(225,240,230,${.8 - q / 150})`; g.beginPath(); g.arc(w.x, w.y, q, 0, 7); g.stroke(); }
  m.suns.forEach((q, i) => { const p = pos(q), R = q.storm ? 24 : RULES.radius[q.titan ? 4 : q.z] * 1.15; g.beginPath(); g.arc(p.x, p.y, R, 0, 7); if (q.storm) { g.fillStyle = '#cfeeff'; g.fill(); g.strokeStyle = 'rgba(207,238,255,.3)'; g.beginPath(); g.arc(p.x, p.y, q.reach || RULES.stormReach, 0, 7); g.stroke(); } else if (q.o != null && cols[q.o]) { g.fillStyle = cols[q.o]; g.fill(); } else { g.fillStyle = q.tide ? '#2c4a52' : 'rgba(10,34,36,.85)'; g.fill(); g.strokeStyle = 'rgba(215,235,225,.85)'; g.stroke(); }
    if (goal && goal.suns && goal.suns.includes(i)) { g.strokeStyle = '#fff3d6'; g.lineWidth = ln * 1.4; g.setLineDash([ln * 4, ln * 3]); g.beginPath(); g.arc(p.x, p.y, R + ln * 6, 0, 7); g.stroke(); g.setLineDash([]); g.lineWidth = ln; } });
}

// ---- rooms -------------------------------------------------------------------------------------------
const meCard = () => ({ name: Lobby.name(D.name), color: D.color, wing: D.wing, token: D.token });
let attempt = 0, lastRoom = null, againT = 0;
function dropRoom() { attempt++; clearTimeout(againT); lastRoom = null; if (room) { if (lobby) room.all({ k: 'bye' }); room.close(); } room = null; lobby = null; lobbyView = null; }
/** Host: a built-in map by id, or 'my:<id>' for one from the workshop. */
function chooseMap(k) { const own = /^my:/.test(k) && D.maps.find(m => 'my:' + m.id === k); lobby.set.custom = own ? Files.map(own) : null; lobby.set.home = 0; lobby.set.map = own || Maps.VERSUS.some(v => v.id === k) ? k : 'compass'; }
// A choice saved by 3.10 or older has one switch for all the powers.
function customMatch(map) { if (typeof map === 'string') { D.sky.map = map; Save.put(); } dropRoom(); if (match) leaveMatch(); if (!demo) startDemo(); lobby = new Lobby(meCard()); seat = 0; chooseMap(D.sky.map); Object.assign(lobby.set, { mode: D.sky.mode, cap: CAPS.includes(D.sky.most) ? D.sky.most : 5000 }); for (const p of PARTS) lobby.set[p[0]] = D.sky[p[0]] !== false; if (D.sky.powers === false) for (const p of POWERS) lobby.set[p.k] = false; const own = lobby.set.custom, seats = own ? Files.players(own) : 4; for (const b of D.sky.bots.filter(b => b != null).slice(0, seats - 1)) lobby.addBot(b); if (own && !lobby.seats[1]) lobby.addBot(1); pushLobby(); show('lobby'); }
/** Host: tell everyone who is here and what is chosen. */
function pushLobby() {
  if (!lobby) return; lobbyView = lobby.view(); if (room) { lobby.seats.forEach((s, i) => { if (s && s.id) room.send(s.id, { k: 'lobby', v: lobbyView, you: i }); }); if (room.info) room.info(lobby.count()); }
  if (!match && screen === 'lobby') show('lobby');
}
async function host(kind) {
  dropRoom(); const my = attempt; show('wait', kind === 'lan' ? 'Starting a LAN game' : 'Opening a room');
  try {
    const link = kind === 'lan' ? await Net.hostLan(Lobby.name(D.name)) : await Net.hostRoom(); if (my !== attempt) return link.close();
    room = link; lobby = new Lobby(meCard()); seat = 0; link.onmsg = hostHears; link.onleave = hostLoses; pushLobby(); show('lobby');
  } catch (e) { if (my === attempt) show('online', e.message); }
}
// Everyone says "still here" every two seconds. Nine seconds of silence means the connection is
// dead, however alive it claims to be: phones that lock or lose Wi-Fi rarely say goodbye.
const heard = new Map(); let hostHeard = 0, beatRun = 0; const SILENCE = 9000;
setInterval(() => {
  const now = Date.now(), slept = now - beatRun > 5000; beatRun = now; if (!room) { heard.clear(); return; }
  if (slept) { for (const k of heard.keys()) heard.set(k, now); hostHeard = now; }     // it was us who slept
  if (lobby) { room.all({ k: 'p' }); for (const [id, t] of heard) if (now - t > SILENCE) { heard.delete(id); room.kick(id); hostLoses(id); } }
  else { room.send({ k: 'p' }); if (now - hostHeard > SILENCE) { hostHeard = now; guestLoses(); } }
}, 2000);
addEventListener('pagehide', () => { if (room) { if (lobby) room.all({ k: 'bye' }); else room.send({ k: 'bye' }); } });
function hostHears(id, m) {
  if (!m || typeof m !== 'object' || !lobby) return; heard.set(id, Date.now()); if (m.k === 'p') return; if (m.k === 'bye') { heard.delete(id); room.kick(id); return hostLoses(id); } const i = lobby.seatOf(id), s = lobby.seats[i];
  if (m.k === 'hi') {
    if (i >= 0) return; if (m.v !== Net.VERSION) { room.send(id, { k: 'no', why: 'You and the host have different versions of the game.' }); return room.kick(id); }
    // Someone coming back: their seat is empty, or we have not noticed yet that the old connection died.
    const back = m.me && m.me.token ? lobby.seats.findIndex(x => x && !x.host && x.token === m.me.token && (x.away || m.again)) : -1;
    if (back >= 0) { const q = lobby.seats[back], old = q.id; q.id = id; q.away = false; if (old) room.kick(old); pushLobby(); if (match && match.role === 'host') { const slot = match.slots.findIndex(x => x.token === q.token); if (slot >= 0) { match.slots[slot].id = id; match.setBot(slot, null); room.send(id, { k: 'go', me: slot, s: wire(startInfo), late: true }); match.wantCopy.add(id); toast(q.name + ' is back', slot); } } return; }
    if (lobby.addPerson(id, m.me || {}) < 0) { room.send(id, { k: 'no', why: 'This game is full.' }); return room.kick(id); } Snd.play('select'); return pushLobby();
  }
  if (i < 0) return;
  if (m.k === 'o' && match && match.role === 'host') { const slot = match.slots.findIndex(x => x.id === id); if (slot >= 0) match.orderFrom(slot, m.o); }
  else if (m.k === 'copy?' && match && match.role === 'host') match.wantCopy.add(id);
  else if (m.k === 'ready') { s.ready = !!m.v; pushLobby(); }
  else if (m.k === 'color') { s.color = lobby.color(m.v | 0, i); pushLobby(); }
  else if (m.k === 'team') { s.team = s.team ? 0 : 1; pushLobby(); }
}
function hostLoses(id) {
  heard.delete(id); if (!lobby) return; const i = lobby.seatOf(id); if (i < 0) return; const s = lobby.seats[i], slot = match && match.role === 'host' && match.slots.findIndex(x => x.id === id);
  if (match && match.role === 'host' && slot >= 0 && match.sim.over < 0) { s.away = true; s.id = null; match.slots[slot].id = null; match.setBot(slot, 1); toast(s.name + ' lost connection. A bot plays on', slot); } else lobby.seats[i] = null; pushLobby();
}
let startInfo = null; const wire = s => ({ ...s, slots: s.slots.map(({ id, token, ...r }) => r) });
function startMatch() {
  if (!lobby || lobby.problem()) return; startInfo = lobby.start(); const online = !!room;
  if (!online) { D.sky = { map: lobby.set.map, mode: lobby.set.mode, most: lobby.set.cap, ...Object.fromEntries(PARTS.map(p => [p[0], lobby.set[p[0]]])), bots: [1, 2, 3].map(i => lobby.seats[i] ? lobby.seats[i].level : null) }; Save.put(); }
  lobby.playing = true; pushLobby(); if (online) startInfo.slots.forEach((s, i) => { if (s.id) room.send(s.id, { k: 'go', me: i, s: wire(startInfo) }); });
  begin({ role: online ? 'host' : 'solo', me: 0, link: room, ...startInfo, map: JSON.parse(JSON.stringify(startInfo.map)) });
}
function toLobby() { leaveMatch(); if (lobby) { lobby.playing = false; lobby.set.seed = Math.floor(Math.random() * 1e6); lobby.seats.forEach((s, i) => { if (s && s.away) lobby.seats[i] = null; else if (s && !s.bot && !s.host) s.ready = false; }); startDemo(); pushLobby(); show('lobby'); } else if (room) { startDemo(); show('lobby'); } else show('home'); }

async function join(kind, where, again) {
  if (!again) { dropRoom(); show('wait', 'Joining'); } const my = attempt;
  try {
    const link = kind === 'lan' ? await Net.joinLan(where) : await Net.joinRoom(where); if (my !== attempt) return link.close();
    room = link; lobby = null; lastRoom = { kind, where, tries: 0 }; hostHeard = Date.now(); link.onmsg = guestHears; link.onclose = guestLoses; link.send({ k: 'hi', v: Net.VERSION, me: meCard(), again: !!again });
  } catch (e) { if (my !== attempt) return; if (again) return guestLoses(); show('online', e.message); }
}
function guestHears(m) {
  hostHeard = Date.now(); if (!m || typeof m !== 'object') return;
  switch (m.k) {
    case 'lobby': lobbyView = m.v; if (m.v.set.custom) try { m.v.set.custom = Files.map(m.v.set.custom); } catch (e) { m.v.set.custom = null; } seat = m.you; if (!match && screen !== 'settings') show('lobby'); break;
    case 'no': { const w = String(m.why || 'The host turned you away.'); dropRoom(); if (match) leaveMatch(); show('online', w); break; }
    case 'go': begin({ role: 'client', me: m.me, link: room, ...m.s }); if (m.late) toast('Reconnected'); break;
    case 't': case 'copy': if (match && match.role === 'client') match.hear(m); break;
    case 'bye': { room.onclose = () => { }; const w = 'The host closed the game.'; if (match && match.sim.over < 0) { room = null; lobbyView = null; lastRoom = null; match.goSolo(); toast('The host left. Bots play on'); } else { dropRoom(); if (match) leaveMatch(); show('online', w); } break; }
  }
}
/** Lost the host: try to get back in for a while, then play on alone. */
function guestLoses() {
  if (room) room.close(); room = null; const r = lastRoom; if (!r) return; const mid = match && match.role === 'client' && match.sim.over < 0;
  if (mid && r.tries++ < 4) { if (r.tries === 1) toast('Connection lost. Trying to get back in'); const n = r.tries; againT = setTimeout(async () => { await join(r.kind, r.where, true); if (lastRoom && room) lastRoom.tries = n; }, 1500); return; }
  lastRoom = null; lobbyView = null; if (mid) { match.goSolo(); toast('Could not reconnect. Bots play on'); } else { if (match) leaveMatch(); show('online', 'The connection to the host was lost.'); }
}

// ---- buttons ----------------------------------------------------------------------------------------------
const ACT = {
  home() { dropRoom(); show('home'); }, campaign() { dropRoom(); show('campaign'); }, brief(b) { show('brief', b.k); }, level(b) { playLevel(b.k); }, custom() { customMatch(); }, place(b) { lobby.set.home = +b.v; pushLobby(); }, online() { dropRoom(); show('online'); }, help() { show('help'); }, lessons() { dropRoom(); show('lessons'); }, teach(b) { dropRoom(); Tutorial.start(+b.v); }, skiplesson() { Tutorial.skip(); }, licenses() { show('licenses'); }, settings(b) { show('settings', b.from); },
  pause() { show('pause'); }, resume() { if (match) match.paused = false; show(''); }, leave() { dropRoom(); if (match) leaveMatch(); show('online'); }, cancel() { dropRoom(); show('online'); }, tolobby: toLobby, again() { startMatch(); },
  hostroom() { host('room'); }, hostlan() { host('lan'); }, joinlan(b) { join('lan', b.v); },
  addbot() { lobby.addBot(1); pushLobby(); }, unseat(b) { const s = lobby.seats[+b.v]; if (s && s.id && room) { room.send(s.id, { k: 'no', why: 'The host removed you from the game.' }); room.kick(s.id); } lobby.seats[+b.v] = null; pushLobby(); },
  start: startMatch, ready() { room && room.send({ k: 'ready', v: !lobbyView.seats[seat].ready }); }, reroll() { lobby.set.seed = Math.floor(Math.random() * 1e6); pushLobby(); },
  team(b) { if (lobby) { const s = lobby.seats[+b.v]; s.team = s.team ? 0 : 1; pushLobby(); } else room.send({ k: 'team' }); }, teams(b) { lobby.set.teams = !!b.v; pushLobby(); }, mspeed(b) { lobby.set.speed = +b.v; pushLobby(); },
  mycolor() { const used = new Set(lobbyView.seats.filter((s, i) => s && i !== seat).map(s => s.color)); let c = lobbyView.seats[seat].color; do c = (c + 1) % 6; while (used.has(c)); D.color = c; Save.put(); if (lobby) { lobby.seats[0].color = c; pushLobby(); } else room.send({ k: 'color', v: c }); },
  copylink() { const l = location.origin + location.pathname + '#' + room.code, b = $('copylink'); (navigator.clipboard ? navigator.clipboard.writeText(l) : Promise.reject()).then(() => b.textContent = 'Copied', () => b.textContent = l); },
  voyage() { dropRoom(); show('voyage'); }, vstart() { D.run = Voyage.fresh(); Save.put(); show('voyage'); }, vboon(b) { Voyage.take(D.run, b.v); Save.put(); Snd.play('attuned'); show('voyage'); },
  vgo(b) { const o = Voyage.offers(D.run)[+b.v], g = Voyage.sky(D.run, o); dropRoom(); begin({ role: 'solo', me: 0, slots: dress(g.seats), map: g.map, cfg: { ...g.cfg, seed: newSeed() }, speed: D.speed, sky: g.sky }); voyage = o; hud(); },
  vquit() { D.run.lanterns--; D.run.tries++; Save.put(); show('voyage'); }, vend(b, el) { if (el.dataset.sure) { D.run.lanterns = 0; Save.put(); show('voyage'); } else { el.dataset.sure = 1; el.textContent = 'Tap again to end it here'; } },
  color(b) { D.color = +b.v; Save.put(); press2(b); }, wing(b) { D.wing = +b.v; Save.put(); press2(b); }, speed(b) { D.speed = +b.v; Save.put(); press2(b); if (match && match.role === 'solo') { match.speed = D.speed; beatLen = BEAT / TPS / D.speed; } },
  fps(b) { D.fps = b.v; Save.put(); press2(b); applyQuality(); }, showfps(b) { D.showFps = !!b.v; $('fps').hidden = !D.showFps; Save.put(); press2(b); },
  quality(b) { D.quality = b.v; Save.put(); press2(b); applyQuality(); }, select(b) { D.select = b.v; Save.put(); press2(b); }, counts(b) { D.counts = !!b.v; Save.put(); press2(b); }, emblems(b) { D.emblems = !!b.v; Save.put(); press2(b); }, vibe(b) { D.buzz = !!b.v; Save.put(); press2(b); }, wipe(b, el) { if (el.dataset.sure) { Save.wipe(); show('settings'); note('Progress reset'); } else { el.dataset.sure = 1; el.textContent = 'Tap again to erase all medals'; } },
};
Object.assign(SCREENS, Workshop.screens); Object.assign(ACT, Workshop.acts, Updates.acts);
/** A short message that is not part of a match. */
function note(t) { const d = document.createElement('div'); d.textContent = t; $('toasts').textContent = ''; $('toasts').append(d); setTimeout(() => d.remove(), 3500); }
/** After an import: everything that settings change outside the settings screen. */
function applySettings() { Snd.setVol(D.music, D.sfx); $('fps').hidden = !D.showFps; applyQuality(); }
function press2(b) { const el = b.el; if (el.type === 'checkbox') return; for (const x of el.parentElement.querySelectorAll('button')) x.setAttribute('aria-pressed', x === el); }
function applyQuality() { Gfx.setPace({ only60: D.fps === '60' }); Gfx.fixQuality(D.quality === 'auto' ? 0 : +D.quality); }
$('ui').addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (!b || b.disabled) return; Snd.play('tap'); ACT[b.dataset.do]({ ...b.dataset, el: b }, b); });
$('ui').addEventListener('input', e => { const t = e.target; if (t.id === 'name') { D.name = t.value; Save.put(); } if (t.id === 'music' || t.id === 'sfx') { D[t.id] = +t.value; Save.put(); Snd.setVol(D.music, D.sfx); if (t.id === 'sfx') Snd.play('tap'); } });
$('ui').addEventListener('change', e => { const t = e.target, c = t.dataset.ch; if (t.dataset.on) { Snd.play('tap'); return ACT[t.dataset.on]({ v: t.checked ? '1' : '', el: t }); } if (!c || !lobby) return; if (c === 'botlevel') lobby.seats[+t.dataset.v].level = +t.value; if (c === 'map') chooseMap(t.value); if (c === 'mode') lobby.set.mode = t.value; if (c === 'cap') lobby.set.cap = +t.value; if (c === 'part') lobby.set[t.dataset.v] = t.checked; pushLobby(); });
$('ui').addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'joinform') { const c = Net.cleanCode($('code').value); if (c.length === Net.CODE_LEN) join('room', c); else $('msg').textContent = 'Room codes are five letters long.'; } if (e.target.id === 'lanform' && $('ip').value.trim()) join('lan', $('ip').value); });

// ---- in-match display ----------------------------------------------------------------------------------------
function buildHud() {
  $('score').innerHTML = `<div class="names">${match.slots.map((_, i) => `<span style="--c:${Gfx.HEX[colors[i]]}"><i></i> </span>`).join('')}</div><div class="strip">${match.slots.map((_, i) => `<i style="--c:${Gfx.HEX[colors[i]]}"></i>`).join('')}</div>`;
  $('pause').innerHTML = icon('pause'); $('toedit').innerHTML = icon('pencil');
  // One glass of charge in three equal steps. A power needs the glass filled up to and including its own part, and uses that much.
  $('powers').innerHTML = `<div class="charge" role="meter" aria-label="Charge" aria-valuemin="0" aria-valuemax="${match.sim.full}"><i></i><i class="lit"></i><u></u></div><div class="pws">${POWERS.filter(p => p.cost() <= match.sim.full).map(p => match.sim.can(p.k) ? `<button class="pw" data-p="${p.k}">${icon(p.k)}<b>${p.n}</b></button>` : '<i class="pw none"></i>').join('')}</div>`; $('powers').hidden = !match.sim.full; $('powers').style.setProperty('--n', match.sim.full / RULES.step); hud();
}
/** The level in the glass, and which powers it has reached. */
function charge(me) {
  const c = me.charge, box = $('powers').firstChild, arm = aiming && POWERS.find(p => p.k === aiming), lack = !arm && lacking && performance.now() - lackAt < 2200 ? lacking : null; if (!box) return;
  // The rim: all the charge there is. Tinted: the same, and more so for whole steps, which can be spent. Striped: what an armed power will take, or what one tapped too early still needs.
  const say = [c, arm ? c - arm.cost() : c, lack ? Math.max(c, lack.cost()) : c, Math.floor(c / RULES.step + 1e-6) * RULES.step].map(v => (Math.max(0, v) / match.sim.full).toFixed(3)).join();
  if (box.say !== say) { box.say = say; const v = say.split(','); ['--c', '--from', '--to', '--lit'].forEach((k, i) => box.style.setProperty(k, v[i])); box.setAttribute('aria-valuenow', Math.floor(c)); } box.classList.toggle('lack', !!lack);
  POWERS.forEach((p, i) => {
    if (!match.sim.can(p.k)) return; const b = $('powers').lastChild.children[i], can = c >= p.cost(), live = p.k === 'gust' && me.gust > 0 ? Math.ceil(me.gust / (RULES.gustBeats * BEAT) * 100) : 0;
    if (b.can !== can) { if (can && b.can === false) { b.classList.remove('ready'); void b.offsetWidth; b.classList.add('ready'); } b.can = can; b.classList.toggle('can', can); b.setAttribute('aria-label', `${p.n}, takes ${i + 1} of 3 steps of charge, ${can ? 'ready' : 'not ready yet'}`); }
    if (b.live !== live) { b.live = live; b.classList.toggle('live', live > 0); b.style.setProperty('--g', live); } b.classList.toggle('on', aiming === p.k);
  });
}
/** Tapped too early: show the stretch that is missing and how long it will take, instead of doing nothing. */
let lacking = null, lackAt = 0, lackSay = '';
function tooLittle(p) {
  const s = match.sim, me = match.me, held = s.figs.filter(f => f.own >= 0 && f.own === s.team[me]).length, rate = (RULES.chargePerBeat * s.mod[me].charge + RULES.chargePerFigure * held) * TPS / BEAT * (match.speed || 1), n = Math.max(1, Math.ceil((p.cost() - s.pl[me].charge) / rate));
  lacking = p; lackAt = performance.now(); lackSay = `${p.n} is ready in ${n} second${n === 1 ? '' : 's'}`; const b = $('powers').querySelector(`[data-p=${p.k}]`); b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); Snd.play('tap'); hud();
}
/** Change text only when it differs, so the page is not laid out again for nothing. */
function put(el, t) { if (el.nodeValue !== t) el.nodeValue = t; }
function hud() {
  $('toedit').hidden = !Workshop.playing;
  const m = match; if (!m) return; const s = m.sim, dom = m.cfg.mode === 'dominion';
  const N = $('score').firstChild.children, B = $('score').lastChild.children; let all = 0, at = 0; for (const p of s.pl) all += dom ? p.score + .5 : p.units + 1;
  s.pl.forEach((p, i) => {
    put(N[i].lastChild, name(i) + ' ' + (dom ? Math.floor(p.score) + '%' : p.units)); if (N[i].classList.contains('out') !== p.out) N[i].classList.toggle('out', p.out);
    const w = (dom ? p.score + .5 : p.units + 1) / all; B[i].style.transform = `translateX(${(at * 100).toFixed(2)}%) scaleX(${Math.max(.001, w - .004).toFixed(4)})`; at += w;
  });
  goalLine(m, s);
  if (aiming && !input && performance.now() - aimedAt > 8000) { aiming = null; view.aim = null; }
  if (m.me >= 0 && s.full) charge(s.pl[m.me]);
  flockLine(); tellHint(); ringNews();
}
/** What there is to do, and how far along it is. */
function goalLine(m, s) {
  const g = s.goal, el = $('goal'); let t = '', u = -1; const clock = b => { const q = Math.max(0, Math.ceil((b * BEAT - s.tick) / TPS)); return Math.floor(q / 60) + ':' + String(q % 60).padStart(2, '0'); };
  if (g && s.over < 0) {
    if (g.k === 'hold') { t = `Keep the marked ${g.suns.length > 1 ? 'suns' : 'sun'} lit: ` + clock(g.beats); u = s.tick / BEAT / g.beats; } if (g.k === 'survive') { t = 'Hold out: ' + clock(g.beats); u = s.tick / BEAT / g.beats; }
    if (g.k === 'light') { t = `${s.suns.filter(q => q.kind === KIND.SUN && q.owner !== 0).length} suns left to light: ${clock(g.beats)}`; u = 1 - s.tick / BEAT / g.beats; }
    if (g.k === 'comets') t = `First to ${g.n} comets: ` + s.pl.map((p, i) => `${name(i)} ${p.comets}`).join(', ');
    if (g.k === 'take') { const q = s.suns[g.suns[0]]; if (q.titan) { t = q.sleep ? 'The titan sleeps' : 'Take the titan'; u = q.hp / q.titan; } else t = g.suns.length > 1 ? `Take the marked suns: ${g.suns.filter(i => s.suns[i].owner >= 0 && s.ally(s.suns[i].owner, 0)).length} of ${g.suns.length}` : 'Take the marked sun'; }
  }
  if (el.dataset.t !== t) { el.dataset.t = t; el.firstChild.textContent = t; } el.hidden = !t; el.lastChild.hidden = u < 0; el.lastChild.firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, u)).toFixed(3)})`;
}
$('hud').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !match) return; if (b.dataset.coach) { Snd.play('tap'); return b.dataset.coach === 'skip' ? Tutorial.skip() : Tutorial.next(); } if (b.id === 'pause') show('pause'); if (b.id === 'flock') { dropFlock(); Snd.play('tap'); } if (b.dataset.a) ringPick(b.dataset.a, b); });
$('toedit').addEventListener('click', () => ACT.edback());
$('powers').addEventListener('pointerdown', e => { const b = e.target.closest('.pw'); if (b) { e.preventDefault(); usePower(b.dataset.p, e); } });
/* A power never takes the controls over. Drag it from its button, or tap the button and then tap a place. Any drag
 * on the sky is a command as always, and puts an unused power away. So does waiting. */
function disarm() { if (!aiming) return; aiming = null; view.aim = null; if (match) hud(); }
/** Your sun, or a friend's, under this point or close to it. */
function veilAt(x, y) { const s = match.sim, ours = i => i >= 0 && s.suns[i].owner >= 0 && s.ally(s.suns[i].owner, match.me), i = sunAt(x, y); if (i >= 0) return ours(i) ? i : -1; let b = -1, bd = 64; for (const q of s.suns) if (!q.gone && ours(q.i)) { const p = Gfx.toScreen(q.x, q.y), d = Math.hypot(p.x - x, p.y - y) - q.r * Gfx.cam.s; if (d < bd) { bd = d; b = q.i; } } return b; }
/** Use the armed power here, if it can be used here. It is put away either way. */
function fire(x, y) { const k = aiming, w = Gfx.toWorld(x, y), i = k === 'veil' ? veilAt(x, y) : -1; disarm(); if (k === 'flare') { match.order('flare', Math.round(w.x), Math.round(w.y)); return true; } if (i < 0) return false; match.order('veil', i); return true; }
function usePower(k, e) {
  if (!match || match.me < 0 || !match.sim.can(k)) return; closeRing(); const p = POWERS.find(p => p.k === k); if (match.sim.pl[match.me].charge < p.cost()) return tooLittle(p);
  if (k === 'gust') { match.order('gust'); aiming = null; } else if (aiming === k) aiming = null; else { aiming = k; aimedAt = performance.now(); if (e && e.pointerId != null) input = { mode: 'power', id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }; Snd.play('select'); }
  view.aim = null; hud();
}
// Numbers on suns: the owner's birds (or what an unlit sun still needs), and visitors above. Drawn by Gfx.
const labels = []; let labelTick = 0;
function setLabels() {
  const m = match; if (!m || !D.counts) { view.labels = null; return; } view.labels = labels; if (labelTick++ % 6) return; const s = m.sim, me = m.me; labels.length = s.suns.length;
  s.suns.forEach((q, i) => {
    const l = labels[i] || (labels[i] = { t: '', up: [] }); l.t = ''; l.up.length = 0; if (q.gone || q.kind === KIND.STORM) return;
    const mine = q.owner >= 0 && me >= 0 && s.ally(q.owner, me), hid = m.map.fog && me >= 0 && !mine && !s.count(i, me) && !s.suns.some(z => z.owner >= 0 && s.ally(z.owner, me) && Math.hypot(z.x - q.x, z.y - q.y) < 270);
    l.t = q.owner < 0 ? String(q.need - q.claim) : hid ? '?' : String(s.count(i, q.owner)); if (hid) return;
    for (let p = 0; p < s.np; p++) { const c = s.count(i, p); if (p !== q.owner && c > 1) l.up.push([String(c), p]); }
  });
}
/* A tapped sun gets one small round button beside it, on whichever side has room. That opens the choices as round buttons
 * around the sun: four paths to pick from, or the next step and Collapse. What they do is told in the line at the bottom,
 * for a path while it is held. A drag that begins on one of these buttons is meant for the sky and goes there. */
let ringTip = '', ringSaid = '', ringHeld = null;
function openRing(i, full) {
  closeRing(); const m = match, s = m && m.sim.suns[i]; if (!s || s.owner !== m.me || s.kind !== KIND.SUN || s.fall || !Tutorial.rings) return;
  const A = ATTS[s.att], j = s.job, plain = m.cfg.attune === false, up = !j && m.sim.canUp(s), falls = !j && m.sim.canFall(s), cost = k => m.sim.upCost(m.me, s, k), L = []; ringSun = i; sel.clear(); sel.add(i);
  if (!full) {
    if (!s.titan && (j || up || falls)) L.push({ a: up && plain && !falls ? 'up0' : 'open', ic: A ? A.i : j && j.k ? ATTS[j.k].i : 'grow', t: j ? 'Upgrading' : up ? 'Upgrade' : 'Collapse', n: !up ? 0 : A || plain ? cost(s.att) : Math.min(cost(1), cost(2), cost(3), cost(4)), c: up || j ? 'mini' : 'mini idle' });
    if (s.stream >= 0) L.push({ a: 'nostream', ic: 'stream', t: 'Stop stream', c: 'mini idle' });
  } else if (j) L.push({ a: 'stop', ic: 'x', t: 'Cancel' });
  else {
    if (up && plain) { L.push({ a: 'up0', ic: 'grow', t: 'Grow', n: cost(0) }); ringSaid = 'A bigger sun hatches faster'; }
    else if (up && A) { L.push({ a: 'up' + s.att, ic: A.i, t: `${A.n} ${ROMAN[s.tier + 1]}`, n: cost(s.att) }); ringSaid = `${A.n} ${ROMAN[s.tier + 1]}: ${A.up[s.tier]}`; }
    else if (up) { ATTS.slice(1).forEach((a, k) => L.push({ a: 'up' + (k + 1), ic: a.i, t: a.n, n: cost(k + 1), tip: `${a.n}: ${a.d}` })); ringSaid = 'Pick a path for good. Hold one to see what it does'; }
    else if (A) ringSaid = `${A.n} ${ROMAN[s.tier]}: ${A.up[s.tier - 1]}`;
    if (falls) L.push({ a: 'collapse', ic: 'collapse', t: 'Collapse', c: 'bad' });
  }
  if (!L.length) return; const el = $('ring'), at = full ? around(s, L.length) : beside(i, L.length);
  el.innerHTML = L.map((l, k) => `<button data-a="${l.a}" class="${l.c || ''}${full && at[k][1] < -30 ? ' high' : ''}"${l.n ? ` data-n="${l.n}"` : ''}${l.tip ? ` data-tip="${l.tip}"` : ''} style="left:${at[k][0]}px;top:${at[k][1]}px" aria-label="${l.tip || l.t}${l.n ? `, ${l.n} birds` : ''}">${icon(l.ic)}${full ? `<span>${l.t}${l.n ? `<em>${l.n}</em>` : ''}</span>` : ''}</button>`).join('');
  const xs = at.map(a => a[0]), ys = at.map(a => a[1]); el.box = full ? [Math.min(...xs) - 34, Math.max(...xs) + 34, Math.min(...ys.map(y => y - (y < -30 ? 62 : 28))), Math.max(...ys.map(y => y + (y < -30 ? 28 : 62)))] : [Math.min(...xs) - 22, Math.max(...xs) + 22, Math.min(...ys) - 22, Math.max(...ys) + 22]; ringNews(); placeRing(); tellHint();
}
/** The part of the screen that is free of bars and powers. */
function clearArea() { const z = Gfx.size, tall = z.H > z.W, bare = !match.sim.full; return { l: 6, r: z.W - (tall || bare ? 6 : 82), t: 46, b: z.H - (tall && !bare ? 86 : 6) }; }
/** Places for n small buttons: the sides of this sun that are clearest of other suns, since those are what gets tapped next. */
function beside(i, n) {
  const S = match.sim.suns, s = S[i], p = Gfx.toScreen(s.x, s.y), z = clearArea(), R = Math.max(42, s.r * Gfx.cam.s * 2 + 22), all = [];
  for (let k = 0; k < 8; k++) {
    const a = -Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 4, x = Math.cos(a) * R, y = Math.sin(a) * R, X = p.x + x, Y = p.y + y; let free = 60;
    S.forEach((q, o) => { if (o === i || q.gone) return; const c = Gfx.toScreen(q.x, q.y); free = Math.min(free, Math.hypot(c.x - X, c.y - Y) - q.r * Gfx.cam.s - 20); });
    if (X < z.l + 22 || X > z.r - 22 || Y < z.t + 22 || Y > z.b - 22) free -= 200; all.push({ at: [Math.round(x), Math.round(y)], v: Math.min(free, 34) - k * 1.5 });
  }
  all.sort((a, b) => b.v - a.v); const L = [all[0].at]; for (const q of all) if (L.length < n && L.every(o => Math.hypot(o[0] - q.at[0], o[1] - q.at[1]) > 46)) L.push(q.at); while (L.length < n) L.push([L[0][0], L[0][1] + 48]); return L;
}
/** Places for the choices: all the way round, or fanned out towards the middle when the sun is near an edge. */
function around(s, n) {
  const z = clearArea(), p = Gfx.toScreen(s.x, s.y), sr = s.r * Gfx.cam.s * 2; let R = Math.max(72, sr + 32), at;
  if (p.x > z.l + R + 34 && p.x < z.r - R - 34 && p.y > z.t + R + 62 && p.y < z.b - R - 62) at = k => -Math.PI / 2 + (n < 3 ? (k - (n - 1) / 2) * 1.35 : k / n * 6.2832);
  else { const h = z.b - z.t, span = p.y > z.t + h * .25 && p.y < z.t + h * .7 ? 2.5 : 3, mid = Math.atan2(z.t + h * .45 - p.y, ((z.l + z.r) / 2 - p.x) * .8 || .01); if (n > 1) R = Math.max(R, 80 * (n - 1) / span); at = k => mid + (n < 2 ? 0 : (k / (n - 1) - .5) * Math.min(span, 80 * (n - 1) / R)); }
  return Array.from({ length: n }, (_, k) => [Math.round(Math.cos(at(k)) * R), Math.round(Math.sin(at(k)) * R)]);
}
/** The rim of a button is as full as the birds here would make its price. An upgrade can start before that: new birds finish
 *  it, and while they do, the rim shows how much is paid. */
function ringNews() {
  if (ringSun < 0) return; const j = match.sim.suns[ringSun].job, now = match.sim.count(ringSun, match.me);
  for (const b of $('ring').children) { const n = +b.dataset.n, v = n ? now / n : j && /open|stop/.test(b.dataset.a) ? j.got / j.need : -1; if (v < 0) continue; b.style.setProperty('--p', Math.min(100, Math.round(v * 100)) + '%'); b.classList.toggle('can', v >= 1); }
  if (j) ringSaid = $('ring').querySelector('[data-a=stop]') ? `${Math.max(0, j.need - j.got)} birds to go` : '';
}
/** Keep the buttons at their sun while the view moves, and on the screen. */
function placeRing() {
  const b = $('ring').box; if (ringSun < 0 || !match || !b || !$('ring').firstChild) return; const s = match.sim.suns[ringSun], p = Gfx.toScreen(s.x, s.y), z = clearArea();
  $('ring').style.transform = `translate(${Math.round(Math.max(z.l - b[0], Math.min(z.r - b[1], p.x)))}px,${Math.round(Math.max(z.t - b[2], Math.min(z.b - b[3], p.y)))}px)`;
}
function closeRing() { ringSun = -1; sel.clear(); $('ring').textContent = ''; ringTip = ringSaid = ''; }
$('ring').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b) return; ringHeld = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), shiftKey: e.shiftKey }; ringTip = b.dataset.tip || ''; tellHint(); });
$('ring').addEventListener('pointerover', e => { const b = e.target.closest('button'); if (e.pointerType === 'mouse' && b) { ringTip = b.dataset.tip || ''; tellHint(); } });
$('ring').addEventListener('contextmenu', e => e.preventDefault());
/** A finger that began on a button and moves on was after the sky behind it. */
function letThrough(e) {
  const h = ringHeld; if (!h || h.id !== e.pointerId || !e.buttons || Math.hypot(e.clientX - h.x, e.clientY - h.y) < 12) return;
  ringHeld = null; touch({ pointerId: h.id, clientX: h.x, clientY: h.y, button: 0, shiftKey: h.shiftKey, preventDefault() { } }); closeRing();
}
function ringPick(a, b) { const i = ringSun, h = ringHeld; ringHeld = null; if (i < 0 || h && b.dataset.tip && performance.now() - h.t > 450) return; Snd.play('select'); if (a === 'open') return openRing(i, true);
  if (a === 'collapse') { b.dataset.a = 'sure'; b.classList.add('sure'); b.querySelector('span').textContent = 'Sure?'; b.setAttribute('aria-label', 'Tap again to collapse'); ringSaid = 'Tap again to collapse. No birds come back'; tellHint(); return; } if (a === 'stop') match.order('stop', i); else if (a === 'sure') match.order('collapse', i); else if (a === 'nostream') match.order('stream', [i], -1); else match.order('up', i, +a.slice(2)); closeRing(); dropFlock(); }

// ---- touch and mouse --------------------------------------------------------------------------------------------
const mineAt = i => match && match.me >= 0 && i >= 0 && !match.sim.suns[i].gone && (match.sim.suns[i].owner === match.me || match.sim.count(i, match.me) > 0);
function sunAt(x, y) { const w = Gfx.toWorld(x, y); let b = -1, bd = 1e9; for (const s of match.sim.suns) { if (s.gone || s.kind === KIND.STORM) continue; const d = Math.hypot(s.x - w.x, s.y - w.y), r = Math.max(s.r * 1.5, 30 / Gfx.cam.s); if (d < r && d / r < bd) { bd = d / r; b = s.i; } } return b; }
/* Selecting is about birds, not suns. A zone drawn on the sky picks up every one of your birds inside it,
 * circling or in flight, and the next sun you tap is where exactly those birds go. Dragging from a sun is
 * the quick way to send everything that circles it. */
const pickable = (s, i) => s.own[i] === match.me && !s.feed[i] && !(s.tgt[i] < 0 && s.suns[s.home[i]].titan && s.suns[s.home[i]].owner === match.me);
/** Fill `into` with the numbers of the birds a test picks out. */
function pickBirds(into, test) { const s = match.sim; for (let i = 0; i < s.n; i++) if (pickable(s, i) && test(i, s)) into.add(s.id[i]); return into; }
/** Forget birds that are gone, and say how many are left. `not`: do not count those circling this sun. */
function flockSize(not = -1) { if (!flock.size || !match) return 0; const s = match.sim, live = new Set(); let n = 0; for (let i = 0; i < s.n; i++) if (flock.has(s.id[i]) && pickable(s, i)) { live.add(s.id[i]); if (!(s.tgt[i] < 0 && s.home[i] === not)) n++; } if (live.size !== flock.size) { flock.clear(); for (const id of live) flock.add(id); } return n; }
function dropFlock() { flock.clear(); flockLine(); }
function flockLine() { const n = flockSize(), el = $('flock'), t = String(n); if (el.dataset.t !== t) { el.dataset.t = t; el.firstChild.innerHTML = `${n}<b> ${n === 1 ? 'bird' : 'birds'}</b>`; el.setAttribute('aria-label', n + ' selected. Let go'); el.hidden = !n; } }
function selectAll() { disarm(); flock.clear(); pickBirds(flock, () => true); if (flock.size) Snd.play('select'); flockLine(); if (Tutorial.on) Tutorial.did('all'); }
/** The birds circling these suns. */
function selectAt(suns) { flock.clear(); pickBirds(flock, (i, s) => s.tgt[i] < 0 && suns.has(s.home[i])); if (flock.size) Snd.play('select'); flockLine(); }
/** The circle stretches from where the press began to where the pointer is now: those two are opposite edges. */
const circleOf = I => { const a = I.path[0], w = Gfx.toWorld(I.x, I.y); return { x: (a.x + w.x) / 2, y: (a.y + w.y) / 2, r: Math.hypot(w.x - a.x, w.y - a.y) / 2 }; };
const inZone = I => {
  if (I.zone === 'circle') { const a = circleOf(I); return (i, s) => (s.x[i] - a.x) * (s.x[i] - a.x) + (s.y[i] - a.y) * (s.y[i] - a.y) < a.r * a.r; }
  const P = I.path; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  return (i, s) => { const x = s.x[i], y = s.y[i]; if (x < x0 || x > x1 || y < y0 || y > y1) return false; if (I.zone === 'box') return true; let inside = false; for (let a = 0, b = P.length - 1; a < P.length; b = a++) if ((P[a].y > y) !== (P[b].y > y) && x < (P[b].x - P[a].x) * (y - P[a].y) / (P[b].y - P[a].y) + P[a].x) inside = !inside; return inside; };
};
/** Send the selected birds. Holding also makes a stream from the suns they were circling. */
function sendFlock(to, stream) {
  if (to < 0 || !flockSize()) return dropFlock(); const s = match.sim, from = new Set(); for (let i = 0; i < s.n; i++) if (s.tgt[i] < 0 && flock.has(s.id[i]) && s.suns[s.home[i]].owner === match.me && s.home[i] !== to) from.add(s.home[i]);
  match.order('move', Sim.pack(flock), to); if (stream && from.size) { match.order('stream', [...from], to); toast('Stream set'); } zoned = true; buzz(8); closeRing(); dropFlock();
}
/** Send everything that circles these suns. */
function give(from, to, stream) {
  const f = [...from].filter(i => i !== to && mineAt(i)); if (!f.length || to < 0) return; match.order('go', f, to, 1);
  if (stream) { match.order('stream', f, to); toast('Stream set'); } else { const cut = f.filter(i => match.sim.suns[i].stream >= 0 && match.sim.suns[i].stream !== to); if (cut.length) match.order('stream', cut, -1); }
  buzz(8); dropFlock(); closeRing();
}
const cv = $('sky');
cv.addEventListener('pointerdown', touch);
function touch(e) {
  Snd.wake(); if (!match || screen) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { } press.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (press.size === 2) { input = { mode: 'pinch', at: performance.now() }; view.drag = view.lasso = view.aim = null; return; } if (press.size > 2) { if (press.size === 3 && input && input.mode === 'pinch' && performance.now() - input.at < 260) { closeRing(); selectAll(); } return; }      // three fingers: everything
  if (e.button === 1 || (e.button === 2 && !flock.size)) { input = { mode: 'pan', id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
  const x = e.clientX, y = e.clientY, i = sunAt(x, y);
  if (e.button === 2) { if (i >= 0) sendFlock(i, false); return; }
  if (match.me < 0) return; const base = { id: e.pointerId, x, y, sx: x, sy: y, at: performance.now(), hov: i, hovAt: performance.now(), path: [] };
  // On one of your suns: a tap picks its birds (or brings the selected ones here), a drag sends. On another sun: the selected birds go there.
  if (mineAt(i)) input = { ...base, mode: 'order', start: i, src: new Set([i]), come: flockSize(i) > 0, part: flock.size > 0 && partOf(i) };
  else if (i >= 0 && flockSize()) input = { ...base, mode: 'target' };
  else input = { ...base, mode: 'lasso', zone: D.select, add: e.shiftKey ? new Set(flock) : null, path: [Gfx.toWorld(x, y)] };
  if (aiming) { input.arm = true; aimAt(x, y); }       // a tap will place the power, a drag will not
}
/** Are some of the birds circling this sun selected? Then a drag from it takes only the selected ones. */
function partOf(i) { const s = match.sim; for (let k = 0; k < s.n; k++) if (s.tgt[k] < 0 && s.home[k] === i && flock.has(s.id[k])) return true; return false; }
function aimAt(x, y) { const w = Gfx.toWorld(x, y), c = view.colorOf(match.me); if (aiming === 'flare') view.aim = { x: w.x, y: w.y, r: RULES.flareRadius * match.sim.mod[match.me].flare, col: c }; else { const s = match.sim.suns[veilAt(x, y)]; view.aim = s ? { x: s.x, y: s.y, r: s.r + RULES.veilRadius, col: c } : { x: w.x, y: w.y, r: 26, col: [.8, .9, .9] }; } }
addEventListener('pointermove', e => {
  letThrough(e); if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY }; if (!match) return;
  if (press.has(e.pointerId)) {
    const p = press.get(e.pointerId); if (input && input.mode === 'pinch' && press.size === 2) { const [a, b] = [...press.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; p.x = e.clientX; p.y = e.clientY; const d1 = Math.hypot(a.x - b.x, a.y - b.y), nx = (a.x + b.x) / 2, ny = (a.y + b.y) / 2; if (d0 > 10) Gfx.zoomAt(d1 / d0, nx, ny); Gfx.pan(nx - mx, ny - my); return; } p.x = e.clientX; p.y = e.clientY;
  }
  const I = input; if (!I || (I.id !== e.pointerId)) { if (aiming && !I && e.pointerType === 'mouse') aimAt(e.clientX, e.clientY); return; }
  if (I.mode === 'pan') { Gfx.pan(e.clientX - I.x, e.clientY - I.y); I.x = e.clientX; I.y = e.clientY; return; }
  I.x = e.clientX; I.y = e.clientY; if (I.mode === 'power') { if (Math.hypot(I.x - I.sx, I.y - I.sy) > 24) I.on = true; if (I.on && aiming) aimAt(I.x, I.y); return; }
  if (I.arm) { if (Math.hypot(I.x - I.sx, I.y - I.sy) <= 12) return; I.arm = false; disarm(); }
  if (I.mode === 'lasso' && I.zone === 'circle') { I.moved = Math.hypot(I.x - I.sx, I.y - I.sy) > 8; return; }
  if (I.mode === 'lasso' && I.zone === 'box') { I.path = Math.hypot(I.x - I.sx, I.y - I.sy) > 8 ? [[I.sx, I.sy], [I.x, I.sy], [I.x, I.y], [I.sx, I.y], [I.sx, I.sy]].map(c => Gfx.toWorld(c[0], c[1])) : []; return; }
  if (I.mode === 'lasso') { const w = Gfx.toWorld(I.x, I.y), l = I.path[I.path.length - 1]; if (Math.hypot(w.x - l.x, w.y - l.y) > 9 / Gfx.cam.s) I.path.push(w); return; }
  const h = sunAt(I.x, I.y); if (h !== I.hov) { if (I.mode === 'order') { if (I.hov >= 0 && mineAt(I.hov)) I.src.add(I.hov); if (h >= 0) { Snd.play('select'); buzz(4); } } I.hov = h; I.hovAt = performance.now(); I.moved = true; }
});
function lift(e) {
  press.delete(e.pointerId); const I = input; if (!I || !match) return; if (I.mode === 'pinch') { if (!press.size) input = null; return; } if (I.id !== e.pointerId) return; input = null; view.drag = view.lasso = view.zone = view.tally = null; view.flock = flock;
  if (e.type === 'pointercancel' || screen) { view.aim = null; return; } const hold = performance.now() - I.hovAt > 520;
  if (I.mode === 'power') { if (!I.on || !aiming) return; const over = document.elementFromPoint(I.x, I.y); if (over && over.closest('#powers')) return disarm(); fire(I.x, I.y); return; }
  if (I.arm && aiming) { if (fire(I.x, I.y) || I.hov < 0) return; }      // a rival's sun can't be veiled: then the tap means what it always does
  if (I.mode === 'target') { if (I.hov >= 0) sendFlock(I.hov, hold); return; }
  if (I.mode === 'order') {
    if (I.moved && I.hov >= 0) { const f = new Set(I.src); f.delete(I.hov); if (I.part && I.hov !== I.start) { f.delete(I.start); const to = I.hov; sendFlock(to, hold); if (f.size) give(f, to, hold); return; } if (f.size) return give(f, I.hov, hold); }
    if (I.moved && I.hov < 0) { closeRing(); return selectAt(I.src); }
    const now = performance.now(), again = lastTap.i === I.start && now - lastTap.t < 320; if (again) { closeRing(); lastTap.t = 0; return selectAll(); } if (I.come) return sendFlock(I.start, hold);
    lastTap = { i: I.start, t: now }; if (ringSun === I.start) { closeRing(); return dropFlock(); } selectAt(new Set([I.start])); openRing(I.start); return;
  }
  if (I.mode === 'lasso') {
    closeRing(); const drawn = I.zone === 'circle' ? I.moved : I.path.length > 3; if (!drawn) return dropFlock(); flock.clear(); if (I.add) for (const id of I.add) flock.add(id); pickBirds(flock, inZone(I)); if (flock.size) { Snd.play('select'); buzz(6); } flockLine(); if (Tutorial.on) Tutorial.did('zone');
  }
}
addEventListener('pointerup', lift); addEventListener('pointercancel', lift); cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { if (!match || screen) return; e.preventDefault(); Gfx.zoomAt(Math.exp(-e.deltaY * .0013), e.clientX, e.clientY); }, { passive: false });
addEventListener('pointerdown', () => Snd.wake(), true);
addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input,select,textarea')) return; Snd.wake(); if (Editor.key(e)) return; const k = e.key.toLowerCase(); if (k === 'escape') return goBack(); if (!match || screen || e.repeat) return;
  if (k === 'q') usePower('gust'); if (k === 'w') usePower('veil'); if (k === 'e') usePower('flare'); if (k === ' ' && document.activeElement.tagName !== 'BUTTON' || k === 'a') { e.preventDefault(); selectAll(); }
});
function goBack() { if (Editor.on) return Editor.back() ? undefined : Editor.leave(); if (aiming) return disarm(); if (match && !screen) { if (ringSun >= 0 || flock.size) { closeRing(); dropFlock(); return; } return show('pause'); } if (screen === 'home') { const N = Net.native(); if (N && N.exit) N.exit(); return; } const b = document.querySelector('#ui [data-do=resume],#ui .back,#ui [data-do=cancel],#ui [data-do=campaign],#ui [data-do=voyage],#ui [data-do=tolobby],#ui [data-do=edback],#ui [data-do=home]'); if (b) b.click(); }
window.HELION_back = goBack; window.HELION_pause = () => { Snd.sleep(); letGo(); if (match && match.role === 'solo' && !screen) show('pause'); }; window.HELION_resume = () => { if (!document.hidden) Snd.wake(); };
/** Fingers that were down when the game was put away never say that they left. */
function letGo() { Editor.letGo(); press.clear(); input = null; view.drag = view.lasso = view.zone = view.tally = null; view.flock = flock; }
document.addEventListener('visibilitychange', () => { keepTicking(); lookForGames(); if (document.hidden) stayOn(false); tellRoom(); if (!document.hidden) { if (Snd._ac()) Snd.wake(); } else { letGo(); Snd.sleep(); if (Editor.on) Editor.store(); if (match && match.role === 'solo' && !screen) show('pause'); } });

// ---- every frame ---------------------------------------------------------------------------------------------------
function layout() { if (Editor.on) return Editor.layout(); if (Tutorial.on) { const tall = innerHeight > innerWidth, bare = !match.sim.full; return Gfx.setPad({ t: tall ? 150 : 74, b: tall && !bare ? 92 : 10, l: 10, r: tall || bare ? 10 : 80 }); } const p = innerHeight > innerWidth, side = innerWidth > innerHeight * 1.2, bare = !!match && !match.sim.full; Gfx.setPad(demo && !match ? { t: 0, b: 0, l: 0, r: 0 } : p ? { t: 78, b: bare ? 12 : 92, l: 6, r: 6 } : { t: 50, b: 8, l: 14, r: bare ? 14 : side ? 80 : 76 }); }
const peeked = new Set(); let peek = 0;
/** What is being drawn or dragged right now, for the renderer. */
function overlays() {
  view.drag = view.lasso = view.zone = view.tally = null; view.flock = flock; const I = input, m = match; if (!I || !m || I.arm) return; const now = performance.now();
  if (I.mode === 'lasso') {
    if (I.zone === 'circle') { if (!I.moved) return; view.zone = circleOf(I); } else { view.lasso = I.path; if (I.path.length < 4) return; }
    if (peek++ % 3 === 0) { peeked.clear(); if (I.add) for (const id of I.add) peeked.add(id); pickBirds(peeked, inZone(I)); } view.flock = peeked; let x = 0, top = 1e9, low = -1e9; if (view.zone) { x = view.zone.x; top = view.zone.y - view.zone.r; low = view.zone.y + view.zone.r; } else { let l = 1e9, r = -1e9; for (const p of I.path) { l = Math.min(l, p.x); r = Math.max(r, p.x); top = Math.min(top, p.y); low = Math.max(low, p.y); } x = (l + r) / 2; }
    const above = Gfx.toScreen(x, top).y > 84; view.tally = { x, y: above ? top : low, up: above ? -20 : 20, n: peeked.size }; return;      // on the edge of the zone, clear of the numbers on the suns
  }
  if (I.mode !== 'order' && I.mode !== 'target') return; const some = I.mode === 'target' || (I.come && !I.moved) || (I.part && I.moved); if (!some && !I.moved) return;
  const s = m.sim, w = Gfx.toWorld(I.x, I.y), to = I.hov >= 0 && !(I.moved && I.src && I.src.size === 1 && I.src.has(I.hov)) ? s.suns[I.hov] : null, end = to || { x: w.x, y: w.y, r: 0 }, col = view.colorOf(m.me), from = [];
  // one line from every group of selected birds, wherever it is, and one from every sun dragged through
  if (some) { const G = new Map(); for (let i = 0; i < s.n; i++) if (flock.has(s.id[i])) { const k = s.tgt[i] < 0 ? s.home[i] : 1000 + s.home[i] * 100 + s.tgt[i], g = G.get(k) || { x: 0, y: 0, n: 0, sun: s.tgt[i] < 0 ? s.suns[s.home[i]] : null }; g.x += s.x[i]; g.y += s.y[i]; g.n++; G.set(k, g); } for (const g of [...G.values()].sort((a, b) => b.n - a.n).slice(0, 16)) if (g.sun !== to) from.push(g.sun || { x: g.x / g.n, y: g.y / g.n, r: 12 }); }
  if (I.src && I.moved) for (const i of I.src) if ((!to || i !== to.i) && !(some && i === I.start)) from.push(s.suns[i]);
  view.drag = { col, lines: from.map(a => { const L = Math.hypot(end.x - a.x, end.y - a.y) || 1, u = Math.min(1, a.r * 1.4 / L), v = Math.max(u, 1 - (end.r ? end.r * 1.7 : 4) / L); return { x1: a.x + (end.x - a.x) * u, y1: a.y + (end.y - a.y) * u, x2: a.x + (end.x - a.x) * v, y2: a.y + (end.y - a.y) * v }; }), tip: to ? { x: to.x, y: to.y, r: to.r * 2 + 6, hold: Math.max(0, Math.min(1, (now - I.hovAt - 140) / 380)) } : null };
}
let lastT = 0, hudT = 0, drift = 0, skip = 0, owed = 0, drawnAt = 0;
/** How long this picture may stand, in ms. Drawing takes nearly all the power the game uses, so it stops where nobody
  * can see it: behind a full menu, which lets hardly anything through. A running match is always drawn at the full rate.
  * The home screen and the pause menu are too while they are in use, then at 60, and an idle pause or editor stands still. */
const STILL = 1000; let openedAt = 0, idleAfter = 5000;
function restFor(m, t) {
  if (view.covered && !Editor.on) return t - Math.max(openedAt, sizedAt) > 500 ? STILL : 0;
  const idle = t - wokeAt; if (match && !m.paused && !Editor.on || idle < idleAfter) return 0;
  return (Editor.on || m.paused) && idle > idleAfter * 3 ? STILL : 15;
}
let sizedAt = 0; addEventListener('resize', () => { sizedAt = performance.now(); });
for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'resize', 'visibilitychange']) addEventListener(e, () => { wokeAt = performance.now(); }, { capture: true, passive: true });
function frame(t) {
  requestAnimationFrame(frame); if (Gfx.every > 1 && (skip ^= 1)) return;
  const raw = (t - lastT) / 1000; lastT = t; if (raw <= 0) return;
  if (Editor.on) { const rest = restFor(null, t); if (t - drawnAt >= rest) { Editor.draw(Math.min(.1, (t - drawnAt) / 1000), rest ? 0 : raw); drawnAt = t; } stayOn(false); return; }
  const m = cur(); if (!m) return;
  // Frame times arrive a little early or late although the screen itself is regular. Step by whole
  // screen refreshes and pay the difference back slowly, so movement is as even as the screen.
  const beat = Gfx.every / Gfx.hz, n = Math.max(1, Math.round(raw / beat)); let dt = Math.min(.25, raw);
  if (raw < .1 && Math.abs(raw - n * beat) < beat * .35) { drift += raw - n * beat; const pay = drift * .1; drift -= pay; dt = n * beat + pay; } else drift = 0;
  const rest = restFor(m, t); if (match || rest !== STILL) m.update(dt); owed = rest === STILL ? 0 : Math.min(.25, owed + dt);
  if (t - drawnAt >= rest) {
    view.alpha = m.paused ? 1 : m.alpha; view.beat = Math.exp(-(performance.now() - beatAt) / 190); view.raw = rest ? 0 : raw; view.emblems = D.emblems; overlays(); setLabels();
    Gfx.draw(m.sim, view, owed); owed = 0; drawnAt = t; if (ringSun >= 0) placeRing();
  }
  if (Tutorial.on) Tutorial.frame(t);
  if (t - hudT > 250) { hudT = t; if (match) hud(); tellRoom(); stayOn(!!room || !!match && !match.paused && match.sim.over < 0); if (D.showFps) $('fps').textContent = !rest ? Gfx.stats : rest === STILL ? 'Sky at rest, to save power' : '60 fps, to save power'; }
}
/** Time the screen before anything is drawn, then start. The app knows its screen's rate already. */
function measure(go) {
  const N = Net.native(); let known = 0; try { known = N && N.hz ? N.hz() : 0; } catch (e) { } if (known) return go(known);
  const d = []; let p = 0; const f = t => { if (p) d.push(t - p); p = t; if (d.length < 26) return requestAnimationFrame(f); d.sort((a, b) => a - b); go(1000 / d[Math.floor(d.length * .4)]); }; requestAnimationFrame(f);
}
/** The app stops this page completely while it is out of sight, unless we are in a room: then the others need us. */
let saidRoom = false; function tellRoom() { const on = !!room; if (on === saidRoom) return; saidRoom = on; const N = Net.native(); if (N && N.inRoom) try { N.inRoom(on); } catch (e) { } }
// A hidden tab gets no frames, but a host must keep the match going for everyone else. Only then is there a clock for it, and
// not for ever: a room that was forgotten would keep the phone and its Wi-Fi busy all night.
const AWAY = 5 * 60000; let ticker = null, awaySince = 0, awayMax = AWAY;
function leaveForgotten() { if (match) leaveMatch(); dropRoom(); keepTicking(); tellRoom(); show('online', 'You were away for more than five minutes, so you left the room.'); }
function keepTicking() {
  const need = document.hidden && !!room; if (need === !!ticker) return; awaySince = Date.now(); if (!need) { ticker.terminate(); ticker = null; return; }
  try { ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }))); let last = performance.now(); ticker.onmessage = () => { const n = performance.now(), d = (n - last) / 1000; last = n; if (document.hidden && match && match.role !== 'solo') match.update(d); if (room && Date.now() - awaySince > awayMax) leaveForgotten(); }; } catch (e) { ticker = null; }
}

if (!Gfx.init(cv)) open('<div class="screen modal"><div class="panel"><h2>Helion needs WebGL 2</h2><p class="note">This browser or device does not support it. An up-to-date Chrome, Firefox or Safari will.</p></div></div>', 'nogl');
else {
  Snd.setVol(D.music, D.sfx); addEventListener('resize', () => { Gfx.resize(); layout(); closeRing(); if (screen === 'lobby') show('lobby'); }); Save.ready.then(() => { Snd.setVol(D.music, D.sfx); $('fps').hidden = !D.showFps; if (!screen) show('home'); Updates.auto(); });
  Save.ready.then(() => measure(hz => { Gfx.setPace({ hz, only60: D.fps === '60', rung: D.rung, onRung: r => { D.rung = r; Save.put(); }, ask: () => { const N = Net.native(); try { return N && N.rate ? N.rate() : 0; } catch (e) { return 0; } } }); applyQuality(); requestAnimationFrame(frame); }));
  Save.ready.then(() => { const code = Net.cleanCode(location.hash.slice(1)); if (Net.canRooms() && code.length === Net.CODE_LEN && location.hash.length === Net.CODE_LEN + 1) join('room', code); else if (Net.onLanPage()) join('lan', location.host); });
}
window.HELION = { get match() { return match; }, get lobby() { return lobby; }, get room() { return room; }, get demo() { return demo; }, get screen() { return screen; }, set idleAfter(ms) { idleAfter = ms; }, set awayMax(ms) { awayMax = ms; }, get selected() { return [...flock]; }, pack: Sim.pack, get editor() { return Editor; }, Gfx, Snd, Files, Skies, Tutorial, Workshop, show, Maps, Campaign, sunAt, Save, begin };
