/* match.js - runs one match and keeps every device in step.
 *
 * Time is cut into turns of 3 ticks. The host collects everyone's orders and
 * sends each finished turn out; every device then plays the same turns through
 * its own copy of the sim. A slow phone falls behind and catches up without
 * holding anyone else back. Every two seconds the host adds a checksum; if a
 * device disagrees it asks for a full copy and carries on from there.
 *
 * role: 'solo' | 'host' | 'client'
 */
class Match {
  constructor(o) {
    this.role = o.role; this.me = o.me; this.slots = o.slots; this.link = o.link || null; this.hooks = o.hooks || {};
    this.map = o.map; this.cfg = o.cfg; this.speed = o.speed || 1;
    this.sim = new Sim(o.map, o.slots.map(s => ({ team: s.team, wild: s.wild, mod: s.mod })), o.cfg);
    this.bots = new Map(); if (this.role !== 'client') o.slots.forEach((s, i) => { if (s.bot) this.bots.set(i, new Bots.Bot(i, s.level)); });
    this.queue = []; this.turn = 0; this.turns = []; this.acc = 0; this.paused = false; this.ended = false; this.alpha = 0;
    this.wantCopy = new Set(); this.waiting = 0; this.hist = []; this.resyncs = 0; this.asked = 0;
  }
  /** An order from the person at this device. */
  order(...c) {
    if (this.me < 0 || this.sim.over >= 0) return; const o = [this.me, ...c];
    if (this.role === 'client') this.link.send({ k: 'o', o: c }); else this.queue.push(o);
  }
  /** Host: an order from another device. The slot is ours to fill in, not theirs. */
  orderFrom(slot, c) { if (Array.isArray(c) && c.length < 6 && typeof c[0] === 'string' && c.every(v => typeof v !== 'string' || v.length <= 20000) && this.queue.length < 400) this.queue.push([slot, ...c]); }
  setBot(slot, level) { if (level == null) this.bots.delete(slot); else this.bots.set(slot, new Bots.Bot(slot, level)); }

  update(dt) {
    if (this.paused && this.role === 'solo') return;
    const len = 1 / TPS / this.speed;
    if (this.role === 'client') {
      const left = this.turns.length * 3 + (this.sub || 0); let rate = 1 + Math.max(-.25, Math.min(1, (left - 4) * .06)); if (left > 45) rate = 8;
      this.acc += Math.min(dt, .5) * rate; let guard = 0;
      while (this.acc >= len && guard++ < 60) { if (!this._clientTick()) { this.acc = Math.min(this.acc, len); this.waiting += dt; break; } this.waiting = 0; this.acc -= len; }
    } else {
      this.acc += Math.min(dt, this.role === 'host' ? 3 : .1); let guard = 0;
      while (this.acc >= len && guard++ < 120) { this._hostTick(); this.acc -= len; }
    }
    this.alpha = Math.max(0, Math.min(1, this.acc / len));
  }
  _hostTick() {
    let c = null;
    if (this.role === 'solo') { c = this.queue; this.queue = []; }
    else if (this.sim.tick % 3 === 0) {
      if (this.wantCopy.size) { const s = { k: 'copy', n: this.turn, s: this.sim.save() }; for (const id of this.wantCopy) this.link.send(id, s); this.wantCopy.clear(); }
      c = this.queue; this.queue = []; const m = { k: 't', n: this.turn, c }; if (this.turn % 20 === 0) m.h = this.sim.hash();
      this.link.all(m); this.turn++;
    }
    this._step(c);
    if (this.sim.over < 0) for (const b of this.bots.values()) this.queue.push(...b.think(this.sim));
  }
  /** Client: messages about the match. */
  hear(m) {
    if (m.k === 't') { if (m.n >= this.turn + this.turns.length || !this.turns.length) this.turns.push(m); }
    else if (m.k === 'copy') { this.sim.load(m.s); this.turn = m.n; this.sub = 0; this.turns = this.turns.filter(t => t.n >= m.n); this.asked = 0; this.hooks.copied && this.hooks.copied(); }
  }
  _clientTick() {
    if (this.sub > 0) { this.sub--; this._step(null); return true; }
    while (this.turns.length && this.turns[0].n < this.turn) this.turns.shift();
    const t = this.turns[0]; if (!t) return false;
    const lost = t.n > this.turn || (t.h != null && t.h !== this.sim.hash());
    if (lost && Date.now() - this.asked > 3000) { this.asked = Date.now(); this.resyncs++; this.link.send({ k: 'copy?' }); }
    if (t.n > this.turn) return false;
    this.turns.shift(); this.turn++; this.sub = 2; this._step(t.c); return true;
  }
  /** The host is gone: keep playing here, with bots in the empty seats. */
  goSolo() { this.role = 'solo'; this.link = null; this.turns = []; this.sub = 0; this.slots.forEach((s, i) => { if (i !== this.me) this.bots.set(i, new Bots.Bot(i, s.bot ? s.level : 1)); }); }
  _step(c) {
    const s = this.sim; s.step(c);
    if (s.tick % (BEAT * 3) === 1) this.hist.push(s.pl.map(p => p.units));
    this.hooks.events && this.hooks.events(s.ev, s);
    if (s.over >= 0 && !this.ended) { this.ended = true; this.hooks.over && this.hooks.over(s.over); }
  }
}

/* Lobby - who sits where, kept by the host and copied to everyone.
 * Four seats; each is empty, a person or a bot with its own skill. */
class Lobby {
  constructor(me) { this.seats = [null, null, null, null]; this.set = { map: 'compass', seed: Math.floor(Math.random() * 1e6), mode: 'conquest', teams: false, speed: 1, cap: 5000, figures: true, attune: true, gust: true, veil: true, flare: true }; this.playing = false; this.seats[0] = { ...me, host: true, ready: true, team: 0 }; }
  free() { return this.seats.findIndex(s => !s); }
  color(want, but) { const used = new Set(this.seats.filter((s, i) => s && i !== but).map(s => s.color)); if (want >= 0 && want < 6 && !used.has(want)) return want; for (let i = 0; i < 6; i++) if (!used.has(i)) return i; return 0; }
  addBot(level) { const i = this.free(); if (i < 0) return -1; const names = ['Vega', 'Rigel', 'Altair', 'Deneb', 'Mira', 'Castor', 'Spica', 'Electra'].filter(n => !this.seats.some(s => s && s.name === n)); this.seats[i] = { bot: true, name: names[Math.floor(Math.random() * names.length)], level, color: this.color(-1, i), wing: Math.floor(Math.random() * 6), team: i % 2, ready: true }; return i; }
  /** Seat a person; if the room is full of bots, one makes way. */
  addPerson(id, p) {
    let i = this.free(); if (i < 0) for (let k = 3; k > 0; k--) if (this.seats[k].bot) { i = k; break; } if (i < 0) return -1; this.seats[i] = null;
    this.seats[i] = { id, token: String(p.token || '').slice(0, 40), name: Lobby.name(p.name), color: this.color(p.color | 0, i), wing: Math.max(0, Math.min(5, p.wing | 0)), team: i % 2, ready: false }; return i;
  }
  /** The chosen map: one of the built-in ones by name, or a player's own in set.custom. */
  static mapOf(set, n) { return set.custom ? Files.seat(Files.map(set.custom), set.home | 0) : Maps.make(set.map, Math.max(2, n), set.seed); }
  static skyOf(set) { return set.custom ? set.custom.sky || 0 : Maps.skyOf(set.map, set.seed); }
  static name(n) { return String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14) || 'Player'; }
  seatOf(id) { return this.seats.findIndex(s => s && s.id === id); }
  count() { return this.seats.filter(Boolean).length; }
  /** Why the match cannot start yet, or ''. */
  problem() {
    const s = this.seats.filter(Boolean); if (s.length < 2) return 'Add a bot or wait for a friend to join.';
    if (this.set.teams && new Set(s.map(x => x.team)).size < 2) return 'Put someone on the other team.';
    if (this.set.custom && s.length > Files.players(this.set.custom)) return `This map has room for ${Files.players(this.set.custom)} players.`;
    const slow = s.filter(x => !x.ready && !x.bot); return slow.length ? 'Waiting for ' + slow.map(x => x.name).join(', ') + ' to be ready.' : '';
  }
  view() { return { seats: this.seats.map(s => s && { name: s.name, bot: !!s.bot, host: !!s.host, level: s.level, color: s.color, wing: s.wing, team: s.team, ready: !!s.ready, away: !!s.away }), set: this.set, playing: this.playing }; }
  /** Everything a device needs to start the same match. */
  start() {
    const seats = this.seats.filter(Boolean), slots = seats.map((s, i) => ({ name: s.name, bot: !!s.bot, level: s.level, color: s.color, wing: s.wing, team: this.set.teams ? s.team : i, id: s.id, token: s.token, host: !!s.host }));
    return { slots, map: Lobby.mapOf(this.set, slots.length), cfg: { seed: Math.floor(Math.random() * 2e9) + 1, mode: this.set.mode, cap: this.set.cap, figures: this.set.figures, attune: this.set.attune, gust: this.set.gust, veil: this.set.veil, flare: this.set.flare }, speed: this.set.speed, sky: Lobby.skyOf(this.set) };
  }
}
