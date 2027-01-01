/* sim.js - the game rules.
 *
 * Runs at a fixed 30 ticks a second and knows nothing about drawing, sound or
 * the network. In multiplayer every device runs its own copy and only the
 * players' orders are sent around, so given the same map, seed and orders this
 * file MUST produce exactly the same result everywhere. That means:
 *   - only + - * / and Math.sqrt / floor / abs / min / max / imul on numbers
 *     (Math.sin, cos, atan2, pow... differ slightly between browsers),
 *   - randomness only through this.rnd(),
 *   - no Date, no Math.random, no reading of anything outside the sim.
 */
const TPS = 30;          // ticks per second at normal speed
const BEAT = 24;         // ticks per beat; suns hatch birds on the beat
const MAX_UNITS = 20000; // for the whole match: four players at the highest limit
const MAX_PLAYERS = 4;

/* Birds per bird. Maps, campaign levels and the bots' judgement count in flocks of this many, so that how full the sky
 * gets can be changed here without touching a single map. */
const CROWD = 2;

const ATT = { NONE: 0, BROOD: 1, WARD: 2, GALE: 3, ANVIL: 4 };
const KIND = { SUN: 0, COMET: 1, STORM: 2 };

// Everything worth tweaking for balance lives here.
const RULES = {
  radius: [0, 23, 31, 41, 62],    // by sun size; size and level 4 are titans
  need: [0, 32, 56, 88],          // birds to light an unlit sun, by size
  hp: [0, 60, 120, 200, 800],      // by level
  rate: [0, 1.7, 3, 4.6, 5.4], // birds per beat, by level
  // Birds for a sun's first, second and third upgrade, by path. The greedy paths cost more and leave a sun easier to take.
  upCost: [[90, 160, 240], [120, 220, 320], [70, 130, 200], [80, 140, 220], [100, 190, 280]],    // 0: matches without paths
  pathHp: [1, 0.7, 1.35, 1, 1],
  fallTime: 30,                   // collapsing a sun: ticks until it bursts
  figureBonus: 1.3,               // hatching, when you hold a whole figure
  // What the four paths do at each step. Step 0 is a sun without a path.
  broodRate: [1, 1.5, 2, 2], nearRate: 1.3, nearReach: 300,       // III: your other suns this close hatch faster
  anvilRate: [1, 0.75, 1, 1], forge: 16,                          // III: this many resting birds get armour each beat
  galeStrike: 2, galeAll: 1.3,                                    // II: how hard its birds hit a sun. III: how much faster every bird you have flies
  orbitSpeed: 78, speed: 104, galeSpeed: 185, gustMul: 2,
  wardRange: [0, 190, 235, 235], wardWait: [0, 34, 28, 26], wardKills: [0, 6, 13, 15], wardSlow: 0.5,   // III: rivals in reach fly this fast
  // Charge fills three equal steps. Gust takes one, veil two, flare all three. It comes with time alone, about 20 seconds
  // a step, so it can be planned with; a constellation adds a third and a comet is worth one step.
  step: 30, chargePerBeat: 1.2, chargePerFigure: 0.4,
  gustCost: 30, gustBeats: 6,
  veilCost: 60, veilBeats: 10, veilRadius: 46, veilBurn: 400,      // a rival bird waiting at the edge loses a life every so many ticks
  flareCost: 90, flareRadius: 130, flareDelay: 36, flareSpare: 4, flareScorch: 0.25,      // one bird in four gets away, so no single flare ends a match; suns lose this part of their health
  cometNeed: 48, cometGift: 60, cometCharge: 30,
  stormReach: 330, stormSpeed: 5.2,   // px per tick
  wellReach: 200, wellMouth: 24,
  titanGuard: 260,                // birds around a titan; they never leave it
  playerCap: 5000,                // birds per player; a match can choose another limit (cfg.cap). Suns have no limit
  nightBeat: 600, nightRate: 1.5,     // the long night: after 8 minutes the leader hatches faster, so no match drags on
};

/** What a player is a little better at than others. Used by Migration's boons; everyone starts with these. */
const PLAIN = { rate: 1, speed: 1, tough: 0, cost: 1, charge: 1, flare: 1, veil: 1, mend: 1, ward: 0, recruit: 0, hardy: 0, start: 0, suns: 0, early: 0 };

/** Sine of t turns. A rational approximation, so it is identical everywhere. */
function dsin(t) {
  t -= Math.floor(t);
  const neg = t >= 0.5, z = (neg ? t - 0.5 : t) * 2, q = z * (1 - z);
  const v = 16 * q / (5 - 4 * q);
  return neg ? -v : v;
}
function dcos(t) { return dsin(t + 0.25); }

class Sim {
  /**
   * map: see maps.js.   players: [{ team, wild, mod }]   cfg: { seed, cap, mode: 'conquest' | 'dominion', goal }
   * cfg can also switch parts of the game off: { figures: false }, { attune: false }, { powers: false },
   * or single powers: { gust: false }, { veil: false }, { flare: false }
   * wild: a flock without suns, sent in waves by the map. It puts suns out instead of taking them.
   * goal (single player, always about player 0's team):
   *   { k:'take', suns }          own all of these                { k:'hold', suns, beats }  keep them until time is up
   *   { k:'survive', beats }      still have a sun by then         { k:'comets', n }          be first to catch n
   *   { k:'light', beats }        light every sun in time, with the birds you have
   */
  constructor(map, players, cfg) {
    this.map = map; this.cfg = cfg || {};
    this.seed = (this.cfg.seed | 0) || 1;
    this.np = players.length;
    this.team = players.map((p, i) => (p.team == null ? i : p.team));
    this.cap = Math.max(100, Math.min(MAX_UNITS / MAX_PLAYERS, this.cfg.cap | 0 || RULES.playerCap));
    this.tick = 0;
    this.over = -1;                 // winning team once decided
    this.ev = [];                   // things that happened this tick, for drawing and sound
    this.figs = (this.cfg.figures === false ? [] : map.figs || []).map(f => ({ n: f.n, s: f.s, own: -1 }));
    this.rings = [];                // storm rings in flight
    this.flares = [];               // flares about to land
    this.pl = players.map(() => ({ charge: 0, gust: 0, out: false, kills: 0, lost: 0, score: 0, units: 0, suns: 0, comets: 0, joined: 0 }));
    this.full = Math.max(0, ...['gust', 'veil', 'flare'].filter(k => this.can(k)).map(k => RULES[k + 'Cost']));   // the glass is as big as the dearest power there is
    this.wild = players.map(p => !!p.wild); this.mod = players.map(p => ({ ...PLAIN, ...(p.mod || {}) })); this.goal = this.cfg.goal || null;

    const f = n => new Float64Array(n);
    const N = MAX_UNITS;
    this.n = 0;
    this.x = f(N); this.y = f(N); this.px = f(N); this.py = f(N);
    this.vx = f(N); this.vy = f(N); this.pvx = f(N); this.pvy = f(N);   // p...: last tick's, for smooth drawing
    this.id = new Int32Array(N); this.nextId = 1;   // every bird's own number, so orders can name exactly which ones
    this.ph = f(N);                        // 0..1, gives each bird its own habits
    this.own = new Uint8Array(N); this.hp = new Uint8Array(N); this.fast = new Uint8Array(N);
    this.home = new Int16Array(N);         // sun it circles, or came from
    this.tgt = new Int16Array(N);          // sun it flies to, -1 while circling
    this.way = new Int8Array(N);           // gate it means to pass through, -1 for none
    this.feed = new Uint8Array(N);         // 1 while diving into its own sun

    this.suns = (map.suns || []).map((s, i) => this._makeSun(s, i));
    for (const c of map.comets || []) this.suns.push(this._makeComet(c));
    this.cnt = new Int32Array(this.suns.length * MAX_PLAYERS);  // circling birds per sun and player

    // boons that give a head start: nearby suns already lit, and extra birds
    for (let p = 0; p < this.np; p++) for (let k = 0; k < this.mod[p].suns; k++) {
      const h = this.suns.find(s => s.owner === p); let b = null, bd = 1e18;
      for (const s of this.suns) if (h && s.owner < 0 && s.kind === KIND.SUN) { const d = (s.x - h.x) * (s.x - h.x) + (s.y - h.y) * (s.y - h.y); if (d < bd) { bd = d; b = s; } }
      if (b) { b.owner = p; b.level = 1; b.hp = this.hpOf(b); b.start = 8 * CROWD; }
    }
    { const got = new Set(); for (const s of this.suns) if (s.owner >= 0 && !got.has(s.owner)) { got.add(s.owner); s.start += this.mod[s.owner].start * CROWD; } }
    for (const s of this.suns) if (s.owner >= 0) {
      for (let k = 0; k < (s.start || 0); k++) this._spawn(s.i, s.owner);
    }
    this._recount();
  }

  _makeSun(s, i) {
    const size = s.titan ? 4 : s.z || 1, owner = s.o == null || s.o >= this.np ? -1 : s.o;
    const level = owner >= 0 ? (s.titan ? 4 : Math.min(size, s.l || 1)) : 0, att = this.cfg.attune === false ? 0 : s.a || 0, titan = (s.titan || 0) * CROWD;
    const o = {
      i, kind: s.storm ? KIND.STORM : KIND.SUN, x: s.x, y: s.y, r: s.storm ? 24 : RULES.radius[size],
      dx: 0, dy: 0, size, level, owner, hp: owner >= 0 ? titan || Math.ceil(RULES.hp[level] * RULES.pathHp[att]) : 0,
      need: s.need ? s.need * CROWD : RULES.need[Math.min(3, size)], claim: 0, by: -1,
      fall: 0,                          // ticks left while it collapses
      att, tier: att ? (titan ? 1 : Math.max(1, Math.min(size, s.u || level - 1))) : 0,   // its path, and how far along: 0 to 3
      acc: 0, cool: 0, shield: 0, stream: -1, streamBy: -1,
      job: null, start: (s.n == null ? 20 : s.n) * CROWD,
      every: s.storm || s.pulse || 0, off: s.off || 0, reach: s.reach || RULES.stormReach,
      titan,              // a titan's full health; 0 for ordinary suns
      tide: s.tide ? { ...s.tide } : null, sleep: s.tide ? s.tide.o >= s.tide.p / 2 : false, orb: s.orb ? { ...s.orb } : null, gone: false,
    };
    if (o.orb) this._placeOrbiting(o);
    return o;
  }
  _makeComet(c) {
    const o = this._makeSun({ x: c.x1, y: c.y1, z: 1, need: RULES.cometNeed / CROWD }, this.suns ? this.suns.length : 0);
    o.i = this.suns.length; o.kind = KIND.COMET; o.r = 15; o.gone = true; o.path = { ...c };
    return o;
  }
  _placeOrbiting(s) {
    const a = s.orb.a + s.orb.w * this.tick / TPS;   // turns
    const x = s.orb.x + dcos(a) * s.orb.r, y = s.orb.y + dsin(a) * s.orb.r;
    s.dx = x - s.x; s.dy = y - s.y; s.x = x; s.y = y;
  }

  rnd() {
    let t = (this.seed = (this.seed + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** A sun's full health. */
  hpOf(s) { return s.titan || Math.ceil(RULES.hp[s.level] * RULES.pathHp[s.att]); }
  /** A sun has room for as many upgrades as its size. The first one picks a path; each also makes it a level bigger while it can grow.
   *  In matches without paths a sun just grows. */
  upsOf(s) { return this.cfg.attune === false ? s.level - 1 : s.tier; }
  roomOf(s) { return this.cfg.attune === false ? s.size - 1 : Math.min(3, s.size); }
  canUp(s) { return !s.titan && s.owner >= 0 && s.kind === KIND.SUN && this.upsOf(s) < this.roomOf(s); }
  /** Anything that has upgrades can be collapsed, down to a plain sun of level 1. What they cost is gone. */
  canFall(s) { return !s.titan && s.owner >= 0 && s.kind === KIND.SUN && !s.fall && (this.cfg.attune === false ? s.level > 1 : s.tier > 0); }
  upCost(p, s, path) { const k = this.upsOf(s); return Math.ceil(RULES.upCost[this.cfg.attune === false ? 0 : s.att || path | 0][k] * this.mod[p].cost * (k === 0 && this.mod[p].early ? 0.5 : 1)); }
  ally(a, b) { return a >= 0 && b >= 0 && this.team[a] === this.team[b]; }

  // ---- birds ---------------------------------------------------------------
  _spawn(si, p) {
    if (this.n >= MAX_UNITS) return -1;
    const s = this.suns[si], i = this.n++, a = this.rnd(), c = dcos(a), d = dsin(a);
    this.x[i] = this.px[i] = s.x + c * s.r * 0.7; this.y[i] = this.py[i] = s.y + d * s.r * 0.7;
    this.vx[i] = this.pvx[i] = c * 120; this.vy[i] = this.pvy[i] = d * 120;
    this.ph[i] = this.rnd(); this.own[i] = p; this.hp[i] = (s.att === ATT.ANVIL && this.ally(s.owner, p)) || (this.mod[p].tough > 0 && this.rnd() < this.mod[p].tough) ? 2 : 1;
    this.id[i] = this.nextId++; this.fast[i] = 0; this.home[i] = si; this.tgt[i] = -1; this.way[i] = -1; this.feed[i] = 0;
    return i;
  }
  _swapRemove(i) {
    const j = --this.n; if (i === j) return;
    for (const k of Sim.FIELDS) this[k][i] = this[k][j];
  }
  _recount() {
    this.cnt.fill(0);
    for (const p of this.pl) { p.units = 0; p.suns = 0; }
    for (let i = 0; i < this.n; i++) {
      this.pl[this.own[i]].units++;
      if (this.tgt[i] < 0) this.cnt[this.home[i] * MAX_PLAYERS + this.own[i]]++;
    }
    for (const s of this.suns) if (s.owner >= 0) this.pl[s.owner].suns++;
  }
  count(si, p) { return this.cnt[si * MAX_PLAYERS + p]; }

  /** Straight flight or through a gate, whichever is shorter. */
  _route(x, y, t) {
    const g = this.map.gates; if (!g) return -1;
    const d = (a, b, c, e) => Math.sqrt((a - c) * (a - c) + (b - e) * (b - e));
    let best = d(x, y, t.x, t.y) * 0.92, w = -1;
    for (let k = 0; k < g.length; k++) for (let e = 0; e < 2; e++) {
      const a = g[k], ix = a[e * 2], iy = a[e * 2 + 1], ox = a[2 - e * 2], oy = a[3 - e * 2];
      const c = d(x, y, ix, iy) + d(ox, oy, t.x, t.y);
      if (c < best) { best = c; w = k * 2 + e; }
    }
    return w;
  }

  /** Send `num` of player p's birds circling sun `from` to sun `to`. */
  _send(p, from, to, num, feed) {
    const s = this.suns[from], t = this.suns[to]; if (!s || !t || t.gone || (s.titan && s.owner === p)) return 0;   // a titan's guard stays home
    const w = feed ? -1 : this._route(s.x, s.y, t);
    let c = 0;
    for (let i = 0; i < this.n && c < num; i++) {
      if (this.own[i] !== p || this.home[i] !== from || this.tgt[i] >= 0) continue;
      this.tgt[i] = to; this.way[i] = w; this.feed[i] = feed ? 1 : 0;
      this.fast[i] = feed ? 0 : this._wind(s, p);
      c++;
    }
    this.cnt[from * MAX_PLAYERS + p] -= c;
    return c;
  }

  /** Birds setting out from a friendly Gale. 1: fast, 2: fast and strikes hard. */
  _wind(s, p) { return s.att === ATT.GALE && this.ally(s.owner, p) ? (s.tier > 1 ? 2 : 1) : 0; }

  /** Whether a power can be used in this match. */
  can(k) { return this.cfg.powers !== false && this.cfg[k] !== false; }

  // ---- orders --------------------------------------------------------------
  /** Orders are small arrays: [player, kind, ...]. Bad or stale ones are ignored. */
  order(c) {
    const p = c[0], me = this.pl[p], me2 = this.mod[p]; if (!me || me.out || this.over >= 0) return;
    const S = this.suns, sun = i => (Number.isInteger(i) && S[i] && !S[i].gone ? S[i] : null);
    switch (c[1]) {
      case 'go': {                       // [p,'go',[from...],to,fraction]
        const t = sun(c[3]); if (!t || t.kind === KIND.STORM || !Array.isArray(c[2])) return;
        let total = 0; const fr = Math.max(0, Math.min(1, +c[4] || 0));
        for (const f of c[2].slice(0, 64)) if (f !== c[3] && sun(f)) {
          const k = this._send(p, f, c[3], Math.ceil(this.count(f, p) * fr), false);
          if (k) this.ev.push(['send', p, f, c[3], k]);
          total += k;
        }
        return;
      }
      case 'move': {                     // [p,'move',birds,to]  these very birds, circling or in flight. birds: see Sim.pack
        const t = sun(c[3]), want = Sim.unpack(c[2]); if (!t || t.kind === KIND.STORM || !want) return; let k = 0;
        for (let i = 0; i < this.n; i++) {
          if (this.own[i] !== p || this.feed[i] || !want.has(this.id[i])) continue; const s = S[this.home[i]], rests = this.tgt[i] < 0;
          if (rests ? s === t || (s.titan && s.owner === p) : this.tgt[i] === t.i) continue;      // already there, or a titan's guard
          if (rests) { this.cnt[s.i * MAX_PLAYERS + p]--; this.fast[i] = this._wind(s, p); }
          this.tgt[i] = t.i; this.way[i] = rests ? this._route(s.x, s.y, t) : this._route(this.x[i], this.y[i], t); k++;
        }
        if (k) this.ev.push(['send', p, -1, t.i, k]);
        return;
      }
      case 'stream': {                   // [p,'stream',[from...],to]  to = -1 stops it
        if (!Array.isArray(c[2])) return;
        for (const f of c[2].slice(0, 64)) {
          const s = sun(f); if (!s || s.owner !== p) continue;
          const t = sun(c[3]);
          s.stream = t && t.kind === KIND.SUN && c[3] !== f ? c[3] : -1;
        }
        return;
      }
      case 'up': {                       // [p,'up',sun,path]  the next upgrade. The path counts only for the first: it is for good
        const s = sun(c[2]); if (!s || s.owner !== p || s.job || s.fall || !this.canUp(s)) return;
        const k = this.cfg.attune === false ? 0 : s.att || c[3] | 0; if (this.cfg.attune !== false && !(k >= 1 && k <= 4)) return;
        s.job = { k, need: this.upCost(p, s, k), got: 0 }; this._pull(s); return;
      }
      case 'stop': {                     // [p,'stop',sun]  cancel an upgrade
        const s = sun(c[2]); if (!s || s.owner !== p) return;
        this._unfeed(s); return;
      }
      case 'collapse': {                 // [p,'collapse',sun]  it caves in, and bursts a second later
        const s = sun(c[2]); if (!s || s.owner !== p || !this.canFall(s)) return;
        this._unfeed(s); s.fall = RULES.fallTime; this.ev.push(['fall', s.i, p]); return;
      }
      case 'flare': {                    // [p,'flare',x,y]
        if (!this.can('flare') || me.charge < RULES.flareCost || !isFinite(c[2]) || !isFinite(c[3])) return;
        me.charge -= RULES.flareCost;
        this.flares.push({ p, x: +c[2], y: +c[3], t: RULES.flareDelay, r: RULES.flareRadius * me2.flare });
        this.ev.push(['aim', p, +c[2], +c[3]]); return;
      }
      case 'veil': {                     // [p,'veil',sun]
        const s = sun(c[2]); if (!s || !this.ally(s.owner, p) || !this.can('veil') || me.charge < RULES.veilCost) return;
        me.charge -= RULES.veilCost; s.shield = Math.round(RULES.veilBeats * me2.veil) * BEAT;
        this.ev.push(['veil', p, s.i]); return;
      }
      case 'gust': {                     // [p,'gust']
        if (!this.can('gust') || me.charge < RULES.gustCost) return;
        me.charge -= RULES.gustCost; me.gust = RULES.gustBeats * BEAT;
        this.ev.push(['gust', p]); return;
      }
    }
  }
  /** Drop a sun's job. Birds on their way into it go back to circling. */
  _unfeed(s) { s.job = null; for (let i = 0; i < this.n; i++) if (this.feed[i] && this.tgt[i] === s.i) { this.tgt[i] = -1; this.feed[i] = 0; this.home[i] = s.i; this.cnt[s.i * MAX_PLAYERS + this.own[i]]++; } }
  /** The end of a collapse: a plain sun again, and the birds around it thrown out in all directions. */
  _burst(s) {
    s.att = s.tier = 0; s.level = 1; s.hp = Math.min(s.hp, this.hpOf(s)); s.acc = 0;
    for (let i = 0; i < this.n; i++) if (this.home[i] === s.i && this.tgt[i] < 0) { const dx = this.x[i] - s.x, dy = this.y[i] - s.y, d = Math.sqrt(dx * dx + dy * dy) || 1; this.vx[i] += dx / d * 320; this.vy[i] += dy / d * 320; }
    this.ev.push(['collapse', s.i, s.owner]);
  }
  /** Send circling birds into their own sun until its job is paid for. */
  _pull(s) {
    let inb = 0;
    for (let i = 0; i < this.n; i++) if (this.feed[i] && this.tgt[i] === s.i) inb++;
    const want = s.job.need - s.job.got - inb;
    if (want > 0) this._send(s.owner, s.i, s.i, want, true);
  }

  // ---- one tick --------------------------------------------------------------
  step(orders) {
    this.ev.length = 0;
    if (orders) for (const c of orders) this.order(c);
    this.tick++;
    const beat = this.tick % BEAT === 0;
    for (const s of this.suns) {
      if (s.orb) this._placeOrbiting(s);
      if (s.shield) s.shield--;
      if (s.fall && --s.fall === 0) this._burst(s);
      if (s.kind === KIND.COMET) this._comet(s);
    }
    for (const p of this.pl) if (p.gust) p.gust--;
    if (beat) this._beat();
    this._move();
    this._fight();
    this._wards();
    this._hazards();
    this._joiners();
    this._sweep();
    this._recount();
    if (beat) { this._figures(); this._verdict(); }
  }

  _beat() {
    const b = this.tick / BEAT, S = this.suns;
    this.ev.push(['beat', b]);
    // The long night: from here on, the team holding the most suns hatches faster.
    let lead = -1;
    if (b >= RULES.nightBeat) {
      if (b === RULES.nightBeat) this.ev.push(['night']);
      const c = [0, 0, 0, 0]; for (const s of S) if (s.owner >= 0) c[this.team[s.owner]]++;
      const m = Math.max(...c); if (c.filter(v => v === m).length === 1) lead = c.indexOf(m);
    }
    this.lead = lead;
    if (this.map.waves) this._wave(b, this.map.waves);
    const nests = S.filter(s => s.att === ATT.BROOD && s.tier > 2 && s.owner >= 0);
    for (const s of S) {
      if (s.every && b % s.every === s.off && (s.kind === KIND.STORM || (s.titan && s.owner >= 0))) {
        this.rings.push({ x: s.x, y: s.y, r: s.r, max: s.reach, own: s.titan ? s.owner : -1 }); this.ev.push(['storm', s.i]);
      }
      if (s.tide) { const z = (b + s.tide.o) % s.tide.p >= s.tide.p / 2; if (z !== s.sleep) { s.sleep = z; this.ev.push(['tide', s.i, z]); } }
      if (s.owner < 0 || s.kind !== KIND.SUN) {
        // An abandoned claim fades away again.
        if (s.kind === KIND.SUN && s.claim > 0 && b % 4 === 0) s.claim--;
        continue;
      }
      const p = s.owner;
      // Damaged suns mend themselves, faster with birds around to spare.
      if (s.hp < this.hpOf(s)) s.hp = Math.min(this.hpOf(s), s.hp + (this.count(s.i, p) > 8 * CROWD ? 2 : 1) * CROWD * this.mod[p].mend);
      let rate = s.sleep || s.fall || this.map.still ? 0 : RULES.rate[s.level] * this.mod[p].rate;
      if (s.att === ATT.BROOD) rate *= RULES.broodRate[s.tier];
      if (s.att === ATT.ANVIL) { rate *= RULES.anvilRate[s.tier]; if (s.tier > 2) this._forge(s); }
      if (nests.some(q => q !== s && this.ally(q.owner, p) && !q.sleep && (q.x - s.x) * (q.x - s.x) + (q.y - s.y) * (q.y - s.y) < RULES.nearReach * RULES.nearReach)) rate *= RULES.nearRate;
      if (s.fig) rate *= RULES.figureBonus;
      if (lead >= 0 && this.team[p] === lead) rate *= RULES.nightRate;
      s.acc += rate;
      while (s.acc >= 1) {
        s.acc--;
        if (this.pl[p].units < this.cap && !(s.titan && this.count(s.i, p) >= RULES.titanGuard)) {
          if (this._spawn(s.i, p) >= 0) { this.cnt[s.i * MAX_PLAYERS + p]++; this.pl[p].units++; }
        }
      }
      if (s.job) this._pull(s);
      else if (s.stream >= 0 && b % 2 === 0) {
        const extra = this.count(s.i, p) - 4;
        if (extra >= 2) this._send(p, s.i, s.stream, extra, false);
      }
    }
    this.pl.forEach((p, i) => { if (!p.out) p.charge = Math.min(this.full, p.charge + RULES.chargePerBeat * this.mod[i].charge); });
  }

  /** An Anvil III gives armour to birds resting there, a few each beat. */
  _forge(s) {
    let k = RULES.forge;
    for (let i = 0; i < this.n && k > 0; i++) if (this.home[i] === s.i && this.tgt[i] < 0 && this.hp[i] === 1 && this.ally(this.own[i], s.owner)) { this.hp[i] = 2; k--; }
  }

  /** Wild flocks come in from the edge of the map, more each time, and go for the nearest lit sun. */
  _wave(b, w) {
    if (b < w.first || (b - w.first) % w.every || (w.last && b > w.last)) return;
    const p = this.wild.indexOf(true); if (p < 0) return;
    const k = (b - w.first) / w.every, n = Math.min(w.max || 400, w.n + w.add * k) * CROWD, at = w.all ? w.from : [w.from[k % w.from.length]];
    for (const [x, y] of at) {
      const t = this._prey(x, y, p); if (t < 0) return;
      for (let i = 0; i < n && this.n < MAX_UNITS; i++) {
        const j = this._spawn(t, p), a = this.rnd(), d = 20 + this.rnd() * 60;
        this.x[j] = this.px[j] = x + dcos(a) * d; this.y[j] = this.py[j] = y + dsin(a) * d; this.vx[j] = this.vy[j] = 0; this.tgt[j] = t; this.hp[j] = w.tough ? 2 : 1;
      }
      this.ev.push(['wave', x, y]);
    }
  }
  _prey(x, y, p) { let b = -1, bd = 1e18; for (const s of this.suns) if (s.kind === KIND.SUN && s.owner >= 0 && !this.ally(s.owner, p)) { const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y); if (d < bd) { bd = d; b = s.i; } } return b; }
  /** Does this bird come to grief in a reef between its last place and this one? */
  _reefed(i) {
    for (const r of this.map.reefs) {
      const ax = this.px[i], ay = this.py[i], bx = this.x[i], by = this.y[i]; let hit;
      if (r.r) { const a = (ax - r.x) * (ax - r.x) + (ay - r.y) * (ay - r.y) < r.r * r.r, b = (bx - r.x) * (bx - r.x) + (by - r.y) * (by - r.y) < r.r * r.r; hit = a !== b; }
      else {
        const ex = r.x2 - r.x1, ey = r.y2 - r.y1, a = (ax - r.x1) * -ey + (ay - r.y1) * ex > 0, b = (bx - r.x1) * -ey + (by - r.y1) * ex > 0;
        if (a !== b) { const u = ((bx - r.x1) * ex + (by - r.y1) * ey) / (ex * ex + ey * ey); hit = u >= 0 && u <= 1; }
      }
      if (!hit) continue;
      if ((r.gaps || []).some(g => (bx - g[0]) * (bx - g[0]) + (by - g[1]) * (by - g[1]) < g[2] * g[2])) continue;
      let luck = this.ph[i] * 13.7 + this.tick * 0.0137; luck -= Math.floor(luck);
      if (luck < r.loss * (1 - this.mod[this.own[i]].hardy)) return true;
    }
    return false;
  }

  _move() {
    const { x, y, px, py, vx, vy, ph, own, home, tgt, way, feed, fast, hp } = this;
    const S = this.suns, map = this.map, dt = 1 / TPS, tt = this.tick / TPS;
    const cur = map.currents || [], wells = map.wells || [], gates = map.gates, reefs = map.reefs, anyWild = this.wild.includes(true);
    const thorns = S.filter(s => s.att === ATT.WARD && s.tier > 2 && s.owner >= 0 && !s.sleep);     // Wards that slow rivals down
    const lift = this.pl.map((_, p) => S.some(s => s.att === ATT.GALE && s.tier > 2 && s.owner === p) ? RULES.galeAll : 1);     // a Gale III carries the whole flock
    for (let i = 0; i < this.n; i++) {
      px[i] = x[i]; py[i] = y[i]; this.pvx[i] = vx[i]; this.pvy[i] = vy[i];
      let ti = tgt[i], ax, ay, k;
      if (anyWild && this.wild[own[i]] && (ti < 0 || S[ti].owner < 0)) { ti = tgt[i] = this._prey(x[i], y[i], own[i]); way[i] = -1; if (ti < 0) { hp[i] = 0; continue; } }
      if (ti >= 0 && S[ti].gone) { this._goHome(i); ti = tgt[i]; if (!hp[i]) continue; }
      if (ti < 0) {
        // Circling: ride with the sun, keep to a personal lane, bob in and out.
        const s = S[home[i]];
        x[i] += s.dx; y[i] += s.dy;
        const dx = x[i] - s.x, dy = y[i] - s.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        const lane = (s.fall ? 0.3 + 0.7 * s.fall / RULES.fallTime : 1) * (s.r + 13 + ph[i] * (16 + s.size * 9 + Math.min(110, Math.sqrt(Math.max(0, this.cnt[home[i] * MAX_PLAYERS + own[i]])) * 2.1)) + 5 * dsin(tt * 0.31 + ph[i] * 7));
        const w = RULES.orbitSpeed * (0.85 + 0.3 * ph[i]), pull = Math.max(-2, Math.min(2, (lane - d) * 0.06));
        ax = (-dy / d + dx / d * pull) * w; ay = (dx / d + dy / d * pull) * w; k = 0.12;
      } else {
        const t = S[ti]; let gx = t.x, gy = t.y;
        const wy = way[i];
        if (wy >= 0) { const g = gates[wy >> 1], e = wy & 1; gx = g[e * 2]; gy = g[e * 2 + 1]; }
        const dx = gx - x[i], dy = gy - y[i], d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (wy >= 0 && d < 24) {
          const g = gates[wy >> 1], e = wy & 1;
          x[i] = px[i] = g[2 - e * 2] + dx * 0.6; y[i] = py[i] = g[3 - e * 2] + dy * 0.6; way[i] = -1;
          if (i % 6 === 0) this.ev.push(['gate', own[i], x[i], y[i]]);
          continue;
        }
        if (wy < 0) {
          const friendly = this.ally(t.owner, own[i]);
          if (feed[i]) { if (d < t.r * 0.8) { this._feed(i, t); continue; } }
          else if (friendly && t.kind === KIND.SUN) {
            if (d < t.r + 34) { home[i] = ti; tgt[i] = -1; fast[i] = 0; }
          } else if (t.shield && d < t.r + RULES.veilRadius) {
            // A veil cannot be crossed: slide around its edge, which slowly burns whoever waits there.
            if ((this.tick + i) % RULES.veilBurn === 0 && --hp[i] === 0) { this.ev.push(['clash', x[i], y[i], own[i], t.owner]); this._killed(i, t.owner); continue; }
            const out = t.r + RULES.veilRadius;
            x[i] = t.x - dx / d * out; y[i] = t.y - dy / d * out;
            vx[i] = -dy / d * 60; vy[i] = dx / d * 60; continue;
          } else if (d < t.r + 2) { this._hit(i, t); continue; }
        }
        let sp = fast[i] ? RULES.galeSpeed : RULES.speed;
        if (feed[i]) sp = 130; else { sp *= this.mod[own[i]].speed * lift[own[i]]; if (this.pl[own[i]].gust) sp *= RULES.gustMul;
          for (const w of thorns) if (!this.ally(w.owner, own[i])) { const R = this.wardReach(w); if ((w.x - x[i]) * (w.x - x[i]) + (w.y - y[i]) * (w.y - y[i]) < R * R) { sp *= RULES.wardSlow; break; } } }
        // The flock breathes: each bird sways across its line of flight.
        const near = Math.min(1, d / 140), sway = near * (0.55 * dsin(tt * 0.42 + ph[i] * 0.35) + (ph[i] - 0.5) * 0.7 * dsin(tt * 0.23 + ph[i] * 3));
        ax = (dx / d - dy / d * sway) * sp; ay = (dy / d + dx / d * sway) * sp; k = 0.14;
        for (const c of cur) {
          const ex = c.x2 - c.x1, ey = c.y2 - c.y1, L = Math.sqrt(ex * ex + ey * ey);
          const u = ((x[i] - c.x1) * ex + (y[i] - c.y1) * ey) / L; if (u < 0 || u > L) continue;
          const side = ((x[i] - c.x1) * -ey + (y[i] - c.y1) * ex) / L;
          if (side < c.w && side > -c.w) { x[i] += ex / L * 72 * dt; y[i] += ey / L * 72 * dt; }
        }
      }
      vx[i] += (ax - vx[i]) * k; vy[i] += (ay - vy[i]) * k;
      for (const w of wells) {
        if (ti < 0) break;
        const dx = w.x - x[i], dy = w.y - y[i], d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (d < RULES.wellMouth && ph[i] >= this.mod[own[i]].hardy) { hp[i] = 0; this.pl[own[i]].lost++; this.ev.push(['well', own[i], x[i], y[i]]); break; }
        if (d < RULES.wellReach) { const g = (1 - d / RULES.wellReach) * 11; vx[i] += dx / d * g; vy[i] += dy / d * g; }
      }
      x[i] += vx[i] * dt; y[i] += vy[i] * dt;
      if (reefs && ti >= 0 && hp[i] && this._reefed(i)) { hp[i] = 0; this.pl[own[i]].lost++; this.ev.push(['burn', own[i], x[i], y[i]]); }
    }
  }
  /** Its target vanished: fly to the closest friendly sun. */
  _goHome(i) {
    let best = 1e18, b = -1;
    for (const s of this.suns) if (s.kind === KIND.SUN && this.ally(s.owner, this.own[i])) {
      const dx = s.x - this.x[i], dy = s.y - this.y[i], d = dx * dx + dy * dy;
      if (d < best) { best = d; b = s.i; }
    }
    this.way[i] = -1; this.feed[i] = 0;
    if (b < 0) this.hp[i] = 0; else this.tgt[i] = b;
  }
  /** A bird dives into its own sun: mend it first, then pay for the job. */
  _feed(i, s) {
    if (s.owner !== this.own[i]) { this.feed[i] = 0; return; }
    if (!s.job) { this.tgt[i] = -1; this.feed[i] = 0; this.home[i] = s.i; return; }
    this.hp[i] = 0;
    if (s.hp < this.hpOf(s)) { s.hp++; this.ev.push(['fed', s.i, 0]); return; }
    s.job.got++; this.ev.push(['fed', s.i, s.job.got / s.job.need]);
    if (s.job.got < s.job.need) return;
    if (s.job.k) { s.att = s.job.k; s.tier++; } if (s.level < s.size) s.level++; s.hp = this.hpOf(s);
    this.ev.push([s.job.k ? 'attuned' : 'grown', s.i, s.owner]);
    s.job = null;
    for (let j = 0; j < this.n; j++) if (this.feed[j] && this.tgt[j] === s.i) { this.tgt[j] = -1; this.feed[j] = 0; }
  }
  /** A bird strikes a sun that is not on its side. */
  _hit(i, s) {
    const p = this.own[i]; let pow = this.hp[i] * (this.fast[i] === 2 ? RULES.galeStrike : 1);
    this.hp[i] = 0;
    if (s.kind === KIND.STORM) return;
    if (s.owner < 0) {
      if (s.by >= 0 && !this.ally(s.by, p) && s.claim > 0) { s.claim -= pow; if (s.claim <= 0) { s.claim = 0; s.by = -1; } }
      else { s.by = p; s.claim += pow; }
      this.ev.push(['claim', s.i, p, s.claim / s.need, this.x[i], this.y[i]]);
      if (s.claim >= s.need) this._capture(s, p, Math.max(1, Math.min(3, s.size, s.tier)));      // one that comes upgraded is as big as its steps
      return;
    }
    if (s.sleep) pow *= 2;              // a sleeping sun is an easy one
    s.hp -= pow; this.ev.push(['strike', s.i, p, this.x[i], this.y[i]]);
    if (s.hp <= 0) this._capture(s, p, Math.max(1, s.level - 1));
  }
  _capture(s, p, level) {
    const was = s.owner;
    if (s.kind === KIND.COMET) {
      // Comets are a prize, not a home: birds and charge, then it burns out.
      s.gone = true; this.pl[p].comets++; this.pl[p].charge = Math.min(this.full, this.pl[p].charge + RULES.cometCharge);
      for (let k = 0; k < RULES.cometGift; k++) { const j = this._spawn(s.i, p); if (j >= 0) this._goHome(j); }
      this.ev.push(['comet', s.i, p]); return;
    }
    if (s.titan) { s.titan = 0; s.every = 0; s.size = 3; this.ev.push(['titan', s.i, p]); }
    if (this.wild[p]) {                  // wild flocks only put suns out
      s.owner = -1; s.level = s.att = s.tier = s.fall = 0; s.hp = 0; s.claim = 0; s.by = -1; s.acc = 0; s.job = null; s.stream = -1; s.shield = 0; s.fig = false; this.ev.push(['snuffed', s.i, was]);
      for (let j = 0; j < this.n; j++) if (this.home[j] === s.i && this.own[j] !== p && (this.tgt[j] < 0 || this.feed[j])) { this.tgt[j] = s.i; this.feed[j] = 0; this.way[j] = -1; }
      return;
    }
    if (was >= 0) s.att = s.tier = 0;    // a captured sun forgets its path, so its new owner can choose
    s.owner = p; s.level = level; s.fall = 0; s.hp = Math.ceil(this.hpOf(s) * 0.4);
    s.claim = 0; s.by = -1; s.acc = 0; s.job = null; s.stream = -1; s.shield = 0; s.fig = false;
    this.ev.push(['capture', s.i, p, was]);
    // Birds still circling for the other side turn and fight for it.
    for (let j = 0; j < this.n; j++) if (this.home[j] === s.i && !this.ally(this.own[j], p) && (this.tgt[j] < 0 || this.feed[j])) {
      this.tgt[j] = s.i; this.feed[j] = 0; this.way[j] = -1;
    }
    for (const q of this.suns) if (q.stream === s.i && q.owner >= 0 && !this.ally(q.owner, p)) { /* streams keep pressing the attack */ }
  }

  /** Birds of rival teams that touch destroy each other, one for one. */
  _fight() {
    const C = 24, gw = Math.ceil((this.map.w + 400) / C), gh = Math.ceil((this.map.h + 400) / C), G = gw * gh;
    if (!this._head || this._head.length !== G) {
      this._head = new Int32Array(G); this._mask = new Uint8Array(G); this._next = new Int32Array(MAX_UNITS); this._cell = new Int32Array(MAX_UNITS); this._near = new Int16Array(G * 2);
    }
    const head = this._head, mask = this._mask, next = this._next, cell = this._cell;
    const { x, y, vx, vy, own, hp, tgt, feed } = this;
    const near = this._near, team = this.team; head.fill(-1); mask.fill(0); near.fill(-1);
    for (let i = 0; i < this.n; i++) {
      // Birds circling a veiled sun are out of reach, and reach nobody.
      if (!hp[i] || tgt[i] < 0 && this.home[i] >= 0 && this.suns[this.home[i]].shield && this.ally(this.suns[this.home[i]].owner, own[i])) { cell[i] = -1; continue; }
      const cx = Math.max(0, Math.min(gw - 1, Math.floor((x[i] + 200) / C))), cy = Math.max(0, Math.min(gh - 1, Math.floor((y[i] + 200) / C)));
      const c = cy * gw + cx; cell[i] = c; next[i] = head[c]; head[c] = i; mask[c] |= 1 << this.team[own[i]];
    }
    const slot = this.tick & 3;
    for (let i = 0; i < this.n; i++) {
      if (cell[i] < 0 || !hp[i]) continue;
      const look = (i & 3) === slot && !feed[i] ? 2 : 1;   // looking for rivals to chase is spread over 4 ticks
      const mine = 1 << team[own[i]], cx = cell[i] % gw, cy = (cell[i] - cx) / gw;
      // Which teams are around is the same for every bird in a cell. With no rival there, there is nothing to do.
      const at = cell[i] * 2 + look - 1; let who = near[at];
      if (who < 0) { who = 0; for (let gy = Math.max(0, cy - look); gy <= Math.min(gh - 1, cy + look); gy++) for (let gx = Math.max(0, cx - look); gx <= Math.min(gw - 1, cx + look); gx++) who |= mask[gy * gw + gx]; near[at] = who; }
      if (!(who & ~mine)) continue;
      let bd = 1e9, bj = -1;
      for (let gy = Math.max(0, cy - look); gy <= Math.min(gh - 1, cy + look); gy++)
        for (let gx = Math.max(0, cx - look); gx <= Math.min(gw - 1, cx + look); gx++) {
          const c = gy * gw + gx; if (!(mask[c] & ~mine)) continue;
          for (let j = head[c]; j >= 0; j = next[j]) {
            if (!hp[j] || team[own[j]] === team[own[i]]) continue;
            const dx = x[j] - x[i], dy = y[j] - y[i], d = dx * dx + dy * dy;
            if (d < bd) { bd = d; bj = j; }
          }
        }
      if (bj < 0) continue;
      if (bd < 100) {
        hp[i]--; hp[bj]--;
        this.ev.push(['clash', (x[i] + x[bj]) / 2, (y[i] + y[bj]) / 2, own[i], own[bj]]);
        if (!hp[i]) this._killed(i, own[bj]);
        if (!hp[bj]) this._killed(bj, own[i]);
      } else if (look === 2 && bd < 2500) {
        const d = Math.sqrt(bd), f = tgt[i] < 0 ? 62 : 26;
        vx[i] += (x[bj] - x[i]) / d * f; vy[i] += (y[bj] - y[i]) / d * f;
      }
    }
  }
  _killed(i, by) {
    this.pl[this.own[i]].lost++; const k = this.pl[by]; k.kills++;
    if (this.mod[by].recruit > 0 && this.rnd() < this.mod[by].recruit) k.joined++;
  }

  wardReach(s) { return RULES.wardRange[s.tier] * (1 + .15 * this.mod[s.owner].ward) * (s.titan ? 1.3 : 1); }
  _wards() {
    for (const s of this.suns) {
      if (s.att !== ATT.WARD || s.owner < 0 || s.sleep || s.fall) continue;
      if (s.cool > 0) { s.cool--; continue; }
      let left = RULES.wardKills[s.tier] + this.mod[s.owner].ward * CROWD, fx = s.x, fy = s.y; const reach = this.wardReach(s);
      const path = [];
      while (left-- > 0) {
        let bd = path.length ? 55 * 55 : reach * reach, b = -1;
        for (let i = 0; i < this.n; i++) {
          if (!this.hp[i] || this.ally(this.own[i], s.owner)) continue;
          const dx = this.x[i] - fx, dy = this.y[i] - fy, d = dx * dx + dy * dy;
          if (d < bd) { bd = d; b = i; }
        }
        if (b < 0) break;
        fx = this.x[b]; fy = this.y[b]; path.push(fx, fy);
        this.hp[b]--; if (!this.hp[b]) this._killed(b, s.owner);
      }
      if (path.length) { s.cool = RULES.wardWait[s.tier]; this.ev.push(['bolt', s.i, path]); }
    }
  }

  _hazards() {
    // Flares land after a short warning and burn whoever is there, the caster's own birds and suns too.
    for (let k = this.flares.length - 1; k >= 0; k--) {
      const f = this.flares[k]; if (--f.t > 0) continue;
      this.flares.splice(k, 1); this.ev.push(['flare', f.p, f.x, f.y, f.r]);
      const R = f.r * f.r, hit = this.pl.map(() => 0);
      for (const q of this.suns) if (q.owner >= 0 && !q.titan && (q.x - f.x) * (q.x - f.x) + (q.y - f.y) * (q.y - f.y) < R) q.hp = Math.ceil(q.hp * (1 - RULES.flareScorch));
      for (let i = 0; i < this.n; i++) if (this.hp[i]) {
        const o = this.own[i], dx = this.x[i] - f.x, dy = this.y[i] - f.y;
        if (dx * dx + dy * dy < R && ++hit[o] % RULES.flareSpare) { this.hp[i] = 0; if (this.ally(o, f.p)) this.pl[o].lost++; else this._killed(i, f.p); }
      }
    }
    // Storm rings burn every flock in the open; birds circling a sun are sheltered.
    for (let k = this.rings.length - 1; k >= 0; k--) {
      const g = this.rings[k]; g.r += RULES.stormSpeed;
      if (g.r > g.max) { this.rings.splice(k, 1); continue; }
      const a = (g.r - 7) * (g.r - 7), b = (g.r + 3) * (g.r + 3);
      for (let i = 0; i < this.n; i++) if (this.hp[i] && this.tgt[i] >= 0 && !this.feed[i] && !this.ally(this.own[i], g.own)) {
        const dx = this.x[i] - g.x, dy = this.y[i] - g.y, d = dx * dx + dy * dy;
        if (d > a && d < b && this.ph[i] >= this.mod[this.own[i]].hardy) { this.hp[i] = 0; this.pl[this.own[i]].lost++; this.ev.push(['burn', this.own[i], this.x[i], this.y[i]]); }
      }
    }
  }
  _comet(s) {
    const c = s.path, T = this.tick - c.first * BEAT; if (T < 0) return;
    const k = T % (c.every * BEAT), dur = c.last * BEAT;
    if (k === 0) { s.gone = false; s.claim = 0; s.by = -1; this.ev.push(['cometIn', s.i]); }
    if (s.gone) return;
    if (k >= dur) { s.gone = true; return; }
    const u = k / dur, x = c.x1 + (c.x2 - c.x1) * u, y = c.y1 + (c.y2 - c.y1) * u + dsin(u * 0.5) * (c.bow || 0);
    s.dx = x - s.x; s.dy = y - s.y; s.x = x; s.y = y;
  }

  /** Beaten rivals who changed sides turn up at one of your suns. */
  _joiners() {
    for (let p = 0; p < this.np; p++) while (this.pl[p].joined > 0) {
      this.pl[p].joined--; const m = this.suns.filter(s => s.owner === p); if (!m.length || this.pl[p].units >= this.cap) continue; this._spawn(m[Math.floor(this.rnd() * m.length)].i, p);
    }
  }
  _sweep() { for (let i = this.n - 1; i >= 0; i--) if (!this.hp[i]) this._swapRemove(i); }

  /** A figure pays out while one team holds every sun in it. */
  _figures() {
    for (let f = 0; f < this.figs.length; f++) {
      const g = this.figs[f]; let t = -1, ok = true, who = -1;
      for (const i of g.s) { const o = this.suns[i].owner; if (o < 0 || (t >= 0 && this.team[o] !== t)) { ok = false; break; } t = this.team[o]; who = o; }
      const own = ok ? t : -1;
      if (own !== g.own) { this.ev.push([ok ? 'figure' : 'unfigure', f, ok ? who : g.own]); g.own = own; }
      for (const i of g.s) this.suns[i].fig = ok;
      if (ok) for (let p = 0; p < this.np; p++) if (this.team[p] === t) this.pl[p].charge = Math.min(this.full, this.pl[p].charge + RULES.chargePerFigure);
    }
  }
  _verdict() {
    if (this.over >= 0) return;
    for (let p = 0; p < this.np; p++) {
      const q = this.pl[p];
      if (!q.out && !this.wild[p] && q.suns === 0 && q.units === 0) { q.out = true; this.ev.push(['out', p]); }
    }
    const alive = new Set(), all = new Set(); for (let p = 0; p < this.np; p++) if (!this.wild[p]) { all.add(this.team[p]); if (!this.pl[p].out) alive.add(this.team[p]); }
    if (alive.size === 1 && all.size > 1) this.over = [...alive][0];
    // The last birds took each other out: whoever beat the most wins, so that there is an end to it.
    if (alive.size === 0 && !this.goal) { let b = 0; for (let p = 1; p < this.np; p++) if (this.pl[p].kills > this.pl[b].kills) b = p; this.over = this.team[b]; }
    if (this.goal) this._goal(this.goal, this.team[0], alive);
    if (this.cfg.mode === 'dominion') {
      const all = this.suns.filter(s => s.kind === KIND.SUN).length, sum = {};
      for (let p = 0; p < this.np; p++) sum[this.team[p]] = (sum[this.team[p]] || 0) + this.pl[p].suns;
      for (let p = 0; p < this.np; p++) {
        this.pl[p].score = Math.min(100, this.pl[p].score + sum[this.team[p]] / all * 0.55);
        if (this.pl[p].score >= 100 && this.over < 0) this.over = this.team[p];
      }
    }
    if (this.over >= 0) this.ev.push(['over', this.over]);
  }

  _goal(g, me, alive) {
    const b = this.tick / BEAT, S = this.suns, mine = i => S[i].owner >= 0 && this.team[S[i].owner] === me, NOBODY = 9;
    if (!alive.has(me)) { this.over = alive.size ? [...alive][0] : NOBODY; return; }
    if (this.over >= 0) return;
    if (g.k === 'take' && g.suns.every(mine)) this.over = me;
    if (g.k === 'hold') { if (!g.suns.every(mine)) this.over = NOBODY; else if (b >= g.beats) this.over = me; }
    if (g.k === 'survive') { if (!S.some(s => s.owner >= 0 && this.team[s.owner] === me)) this.over = NOBODY; else if (b >= g.beats) this.over = me; }
    if (g.k === 'comets') for (let p = 0; p < this.np; p++) if (this.pl[p].comets >= g.n) { this.over = this.team[p]; break; }
    if (g.k === 'light') { if (S.every(s => s.kind !== KIND.SUN || mine(s.i))) this.over = me; else if (b >= g.beats || this.n === 0) this.over = NOBODY; }
  }

  // ---- sync ------------------------------------------------------------------
  hash() {
    let h = this.tick | 0; const mix = v => { h = (Math.imul(h, 31) + (v | 0)) | 0; };
    mix(this.n); mix(this.seed); mix(this.nextId);
    for (let i = 0; i < this.n; i++) { mix(this.id[i]); mix(this.x[i] * 64); mix(this.y[i] * 64); mix(this.tgt[i] * 8 + this.own[i]); }
    for (const s of this.suns) { mix(s.hp * 8); mix(s.owner * 16 + s.level); mix(s.att * 4 + s.tier); mix(s.fall); mix(s.claim); mix(s.x * 16); }
    return h;
  }
  save() {
    // Birds travel as packed bytes: a full match is far too long written out as numbers.
    const u = {}; for (const k of Sim.SENT) { const a = this[k], b = new Uint8Array(a.buffer, 0, this.n * a.BYTES_PER_ELEMENT); let s = ''; for (let i = 0; i < b.length; i += 8190) s += btoa(String.fromCharCode.apply(null, b.subarray(i, i + 8190))); u[k] = s; }
    return { t: this.tick, seed: this.seed, over: this.over, suns: this.suns, figs: this.figs, rings: this.rings, flares: this.flares, pl: this.pl, next: this.nextId, n: this.n, u };
  }
  load(o) {
    this.tick = o.t; this.seed = o.seed; this.over = o.over; this.suns = o.suns; this.figs = o.figs;
    this.rings = o.rings; this.flares = o.flares; this.pl = o.pl; this.nextId = o.next; this.n = o.n;
    for (const k of Sim.SENT) { const s = atob(o.u[k]), b = new Uint8Array(this[k].buffer); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); }
    this.px.set(this.x); this.py.set(this.y); this.pvx.set(this.vx); this.pvy.set(this.vy);
    this._recount();
  }
}
Sim.FIELDS = ['id', 'x', 'y', 'px', 'py', 'pvx', 'pvy', 'vx', 'vy', 'ph', 'own', 'hp', 'fast', 'home', 'tgt', 'way', 'feed'];
Sim.SENT = Sim.FIELDS.filter(k => k[0] !== 'p' || k === 'ph');   // last tick's places are only for drawing

/* A list of bird numbers as a short string, for orders. Sorted, and each one written as its distance
 * from the one before, five bits a letter: a flock of 2,500 is a few thousand letters. */
Sim.LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
Sim.pack = ids => {
  let out = '', last = 0; for (const id of [...ids].sort((a, b) => a - b)) { let d = id - last; last = id; do { const five = d % 32; d = Math.floor(d / 32); out += Sim.LETTERS[five + (d > 0 ? 32 : 0)]; } while (d > 0); }
  return out;
};
/** Back to a Set, or null if it is not such a list. */
Sim.unpack = s => {
  if (typeof s !== 'string' || !s || s.length > 20000) return null; const out = new Set(); let last = 0, d = 0, mul = 1;
  for (let i = 0; i < s.length; i++) { const v = Sim.LETTERS.indexOf(s[i]); if (v < 0 || mul > 2e9) return null; d += v % 32 * mul; if (v >= 32) mul *= 32; else { last += d; out.add(last); d = 0; mul = 1; } }
  return out;
};
