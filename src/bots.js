/* bots.js - computer players.
 *
 * Bots play by the same rules as people: they look at the same sky and answer
 * with the same orders. They run only on the host, so a bot's thinking never
 * needs to match between devices. A rival is chosen by how weak and close it
 * is, never by whether a person is behind it.
 */
const Bots = (() => {
  const LEVELS = [
    { name: 'Easy',   wait: 95, margin: 1.7,  keep: 16, noise: .55, grow: .3, powers: false, dodge: false, push: .5 },
    { name: 'Normal', wait: 55, margin: 1.35, keep: 10, noise: .28, grow: .6,  powers: false, dodge: false, push: .75 },
    { name: 'Hard',   wait: 30, margin: 1.2,  keep: 6,  noise: .1,  grow: 1,   powers: true,  dodge: true,  push: .9 },
    { name: 'Master', wait: 16, margin: 1.12, keep: 3,  noise: 0,   grow: 1, powers: true, dodge: true,  push: 1 },
  ];

  // Suns have no limit, but past about this many birds a bot thinks it is time to use them.
  const PLENTY = [0, 100, 190, 300];

  class Bot {
    constructor(p, level) { this.p = p; this.L = LEVELS[Math.max(0, Math.min(3, level))]; this.next = 20 + p * 7 + Math.random() * 20; this.last = 0; this.want = []; this.plans = ['gust', 'veil', 'flare']; this.plan = ''; this.choose(); }
    /** Bots save up for one power at a time, as people do. With a full glass they use whatever helps now. */
    choose() { this.plan = this.plans[Math.floor(Math.random() * this.plans.length)] || ''; }

    /** Returns a list of orders, usually empty. */
    think(sim) {
      const L = this.L, p = this.p, out = [], full = PLENTY.map(n => Math.min(n, sim.cap * .12 / CROWD));
      if (sim.tick < this.next || sim.pl[p].out || sim.over >= 0) return out;
      this.next = sim.tick + L.wait * (.75 + Math.random() * .5);
      if (this.plans.some(k => !sim.can(k))) { this.plans = this.plans.filter(k => sim.can(k)); this.choose(); }

      // --- look around --- (counting in flocks of CROWD birds, as maps do)
      const S = sim.suns, n = S.length, inFoe = new Float64Array(n), inMine = new Float64Array(n), foeAt = new Float64Array(n), own = new Float64Array(n), close = new Float64Array(n);
      for (let i = 0; i < sim.n; i++) {
        const o = sim.own[i], t = sim.tgt[i], hp = sim.hp[i], friend = sim.ally(o, p);
        if (t >= 0 && !sim.feed[i]) { (friend ? inMine : inFoe)[t] += hp / CROWD; if (!friend && Math.hypot(sim.x[i] - S[t].x, sim.y[i] - S[t].y) < 210) close[t] += hp / CROWD; }
        else if (t < 0) { if (friend) { if (o === p) own[sim.home[i]] += hp / CROWD; } else foeAt[sim.home[i]] += hp / CROWD; }
      }
      const mine = S.filter(s => s.owner === p), bases = S.filter(s => own[s.i] > 0 && !s.gone && !s.titan);
      if (!bases.length) return out;
      const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      const enemies = S.filter(s => s.kind === KIND.SUN && s.owner >= 0 && !sim.ally(s.owner, p));
      const front = s => { let m = 1e9; for (const e of enemies) m = Math.min(m, D(s, e)); return m; };
      const spare = new Float64Array(n);
      for (const s of bases) {
        const danger = s.owner === p ? Math.max(0, inFoe[s.i] * 1.15 - inMine[s.i] - s.hp / CROWD * .5) : 0;
        spare[s.i] = Math.max(0, own[s.i] - danger - (s.owner === p && front(s) < 420 ? L.keep : 2));
        if (s.job) spare[s.i] = Math.max(0, spare[s.i] - (s.job.need - s.job.got) / CROWD);
      }
      // Don't fly into a storm ring that is about to pass.
      if (L.dodge && this.stormy(sim)) return out;

      // --- defend ---
      for (const s of S) if (sim.ally(s.owner, p) && inFoe[s.i] > 0) {
        let lack = inFoe[s.i] * 1.1 - (sim.count(s.i, s.owner) / CROWD + inMine[s.i] + s.hp / CROWD * .6);
        if (lack <= 0) continue;
        // A veil is worth it when a sun would fall, and only once they are almost there: seen early, they just turn back. Still call for help.
        const held = sim.count(s.i, s.owner) / CROWD + inMine[s.i] + s.hp / CROWD;
        if (L.powers && !s.shield && inFoe[s.i] > 12 && inFoe[s.i] > held * 1.25 && close[s.i] > inFoe[s.i] * .4 && sim.pl[p].charge >= RULES.veilCost && this.plans.includes('veil')) { out.push([p, 'veil', s.i]); this.choose(); }
        for (const b of bases.filter(b => b !== s && spare[b.i] > 4).sort((a, b) => D(a, s) - D(b, s))) {
          if (lack <= 0 || D(b, s) > 620) break;
          const k = Math.min(spare[b.i], lack * 1.2); out.push([p, 'go', [b.i], s.i, k / own[b.i]]); spare[b.i] -= k; lack -= k;
        }
      }
      if (L.powers) this.flare(sim, out);
      // --- a rival raised a veil: waiting at its edge costs birds, so pull back and come again ---
      if (L.dodge) for (const s of S) if (s.shield > 3 * BEAT && inMine[s.i] > 5 && !sim.ally(s.owner, p)) {
        const ids = []; for (let i = 0; i < sim.n; i++) if (sim.own[i] === p && sim.tgt[i] === s.i && Math.hypot(sim.x[i] - s.x, sim.y[i] - s.y) < s.r + RULES.veilRadius + 60) ids.push(sim.id[i]);
        const back = mine.slice().sort((a, b) => D(a, s) - D(b, s))[0]; if (back && ids.length > 5 * CROWD) out.push([p, 'move', Sim.pack(ids), back.i]);
      }

      // --- pick the best target ---
      let best = null;
      const tightFigs = sim.figs.map(g => ({ g, left: g.s.filter(i => !sim.ally(S[i].owner, p)) }));
      for (const t of S) {
        if (t.gone || t.kind === KIND.STORM || sim.ally(t.owner, p) || t.shield) continue;
        const from = bases.filter(b => b !== t && spare[b.i] >= 3).sort((a, b) => D(a, t) - D(b, t)); if (!from.length) continue;
        const d = D(from[0], t);
        let cost, value;
        if (t.owner < 0) {
          const other = t.by >= 0 && !sim.ally(t.by, p);
          cost = (t.need + (other ? t.claim : -t.claim)) / CROWD + inFoe[t.i] * .8 - inMine[t.i];
          value = t.kind === KIND.COMET ? 46 : 26 + t.size * 14 + (t.att ? 10 : 0);
          if (t.kind === KIND.COMET && d > 420) continue;
        } else {
          const birds = Math.max(foeAt[t.i], sim.count(t.i, t.owner) / CROWD);
          let help = 0; for (const e of enemies) if (e !== t && D(e, t) < 380) help += sim.count(e.i, e.owner) / CROWD;
          cost = birds + t.hp / CROWD + help * .4 * L.push + RULES.rate[t.level] / CROWD * d / 85 + (t.att === ATT.WARD ? 12 + t.tier * 12 : 0) + inFoe[t.i] * .6 - inMine[t.i];
          value = 34 + t.level * 18 + t.tier * 6; if (t.sleep) cost -= t.hp / CROWD * .5;
        }
        if (sim.goal && sim.goal.suns && sim.goal.suns.includes(t.i)) value *= 1.7;
        if (sim.goal && sim.goal.k === 'comets' && t.kind === KIND.COMET) value *= 2.5;
        for (const f of tightFigs) if (f.left.includes(t.i)) value += 26 / f.left.length;
        if (cost <= 0) continue;
        if (sim.map.reefs) for (const r of sim.map.reefs) if (this.crosses(r, from[0], t)) cost /= 1 - r.loss;
        if (L.dodge) { const risk = this.risk(sim, from[0], t, d); if (risk > 9) continue; cost *= risk; }
        const score = value / (cost + 8 + d * .055) * (1 + (Math.random() - .5) * L.noise);
        if (!best || score > best.score) best = { t, cost, score, from };
      }

      // --- grow first: birds spent on a bigger sun come back many times over ---
      const lit = best && best.t.owner < 0 && best.score > .62;
      const calm = mine.filter(s => !s.job && inFoe[s.i] < 6);
      if (!lit && Math.random() < L.grow) {
        // Big suns first, and suns already on a path before new ones.
        const g = calm.filter(s => sim.canUp(s)).sort((a, b) => (b.size - a.size) || (sim.upsOf(a) && !sim.upsOf(b) ? -1 : sim.upsOf(b) && !sim.upsOf(a) ? 1 : own[b.i] - own[a.i]))[0];
        if (g) {
          const w = this.want[g.i], k = g.att || (this.want[g.i] = w || this.path(front(g), g)), cost = sim.upCost(p, g, k) / CROWD;
          if (own[g.i] + inMine[g.i] >= cost * .6) { out.push([p, 'up', g.i, k]); this.want[g.i] = 0; return out; }
          // Too few birds there: call in the neighbours.
          let lack = cost - own[g.i] - inMine[g.i]; const pool = bases.filter(b => b !== g && spare[b.i] > 6 && D(b, g) < 700).sort((a, b) => D(a, g) - D(b, g));
          if (pool.reduce((a, b) => a + spare[b.i], 0) >= lack * .7) {
            for (const b of pool) { if (lack <= 0) break; const k = Math.min(spare[b.i], lack); out.push([p, 'go', [b.i], g.i, k / own[b.i]]); lack -= k; }
            return out;
          }
        }
      }
      // --- attack ---
      if (best) {
        const all = S.reduce((a, s) => a + (s.titan ? 0 : own[s.i]), 0), room = mine.reduce((a, s) => a + (full[s.level] || 0), 0);
        // The longer the sky stays quiet and the fuller the roosts, the bolder a bot gets.
        const ripe = all >= room * .72, bold = Math.min(1, (sim.tick - this.last) / (TPS * 45));
        const need = best.cost * (ripe ? 1.02 : L.margin) * (1 - .4 * bold * L.push) + 2; let got = 0; const use = [];
        if (best.t.owner >= 0 && !ripe && best.score < .35 - .25 * bold) best.from = [];   // not worth it yet
        for (const b of best.from) { if (got >= need) break; const k = Math.min(spare[b.i], Math.ceil(need - got)); use.push([b, k]); got += k; }
        if (got >= need || (ripe && got > all * .55 && Math.random() < L.push * .6)) {
          this.last = sim.tick;
          for (const [b, k] of use) out.push([p, 'go', [b.i], best.t.i, Math.min(1, k / own[b.i])]);
          if (L.powers && (this.plan === 'gust' || (sim.pl[p].charge >= sim.full && this.plans.includes('gust'))) && got > 40 && best.t.owner >= 0 && sim.pl[p].charge >= RULES.gustCost) { out.push([p, 'gust']); this.choose(); }
          return out;
        }
      }
      // --- otherwise move birds from quiet suns toward the front ---
      if (enemies.length && mine.length > 1) {
        const f = mine.filter(s => !s.titan).sort((a, b) => front(a) - front(b)), post = f[0];
        for (const s of f.slice(1)) if (!s.job && own[s.i] > full[s.level] * .7 && spare[s.i] > 10 && own[post.i] < full[post.level] * 1.6) out.push([p, 'go', [s.i], post.i, .8]);
      }
      return out;
    }

    /** Which path a sun should take: shooters and strong birds where rivals are near, nests and fast flocks behind. */
    path(near, s) { if (this.paths) return this.paths[Math.floor(Math.random() * this.paths.length)]; return near < 430 ? (Math.random() < .5 ? ATT.WARD : ATT.ANVIL) : (Math.random() < .75 ? ATT.BROOD : ATT.GALE); }

    crosses(r, a, b) {
      let x, y;
      if (r.r) { const ia = Math.hypot(a.x - r.x, a.y - r.y) < r.r, ib = Math.hypot(b.x - r.x, b.y - r.y) < r.r; if (ia === ib) return false; let lo = 0, hi = 1; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if ((Math.hypot(a.x + (b.x - a.x) * m - r.x, a.y + (b.y - a.y) * m - r.y) < r.r) === ia) lo = m; else hi = m; } x = a.x + (b.x - a.x) * lo; y = a.y + (b.y - a.y) * lo; }
      else { const d = (b.x - a.x) * (r.y2 - r.y1) - (b.y - a.y) * (r.x2 - r.x1); if (Math.abs(d) < 1e-6) return false; const u = ((r.x1 - a.x) * (r.y2 - r.y1) - (r.y1 - a.y) * (r.x2 - r.x1)) / d, v = ((r.x1 - a.x) * (b.y - a.y) - (r.y1 - a.y) * (b.x - a.x)) / d; if (u < 0 || u > 1 || v < 0 || v > 1) return false; x = a.x + (b.x - a.x) * u; y = a.y + (b.y - a.y) * u; }
      return !(r.gaps || []).some(g => Math.hypot(x - g[0], y - g[1]) < g[2]);
    }
    /** How much dearer a flight gets by passing a well or a storm star. 99 = do not go now. */
    risk(sim, a, b, d) {
      const gap = w => { const u = Math.max(0, Math.min(1, ((w.x - a.x) * (b.x - a.x) + (w.y - a.y) * (b.y - a.y)) / (d * d))); return Math.hypot(a.x + (b.x - a.x) * u - w.x, a.y + (b.y - a.y) * u - w.y); };
      let r = 1;
      for (const w of sim.map.wells || []) { const g = gap(w); if (g < 60) return 99; if (g < 150) r *= 1.5; }
      for (const s of sim.suns) if (s.kind === KIND.STORM && gap(s) < s.reach) {
        const left = s.every - (sim.tick / BEAT - s.off + s.every) % s.every; if (left * 83 < d) return sim.pl[this.p].units > 260 * CROWD ? 1.6 : 99;
      }
      return r;
    }
    stormy(sim) {
      const b = sim.tick / BEAT;
      return sim.suns.some(s => s.kind === KIND.STORM && s.reach > 300 && s.every - ((b - s.off + s.every) % s.every) < 3) || sim.rings.some(r => r.max > 300 && r.r < 250 && !sim.ally(r.own, this.p));
    }
    /** Drop a flare where it will burn far more rival birds than friends, if that is a fair part of all the rivals have. */
    flare(sim, out) {
      const p = this.p, lead = RULES.flareDelay / TPS, R = RULES.flareRadius * sim.mod[p].flare;
      if (sim.pl[p].charge < RULES.flareCost || !this.plans.includes('flare') || this.plan !== 'flare' && Math.random() < .8) return;
      const A = [], F = [], at = [];
      for (let i = 0; i < sim.n; i++) { const fly = sim.tgt[i] >= 0 ? lead : 0; (sim.ally(sim.own[i], p) ? F : A).push([sim.x[i] + sim.vx[i] * fly, sim.y[i] + sim.vy[i] * fly]); }
      if (!A.length) return;
      for (const s of sim.suns) if (s.owner >= 0) at.push([s.x, s.y]);
      // Also a little to the side of a rival bird, to leave friends out of it.
      for (let k = 0; k < 36; k++) { const a = A[Math.floor(Math.random() * A.length)], t = Math.random() * 6.283, d = k % 2 * R * .7; at.push([a[0] + Math.cos(t) * d, a[1] + Math.sin(t) * d]); }
      const near = (L, c) => { let n = 0; for (const a of L) { const x = a[0] - c[0], y = a[1] - c[1]; if (x * x + y * y < R * R) n++; } return n; };
      let best = null, most = Math.max(25 * CROWD, A.length * .2);
      for (const c of at) { let n = near(A, c); if (n < most) continue; n -= near(F, c) * 1.2; for (const s of sim.suns) if (s.owner >= 0 && sim.ally(s.owner, p) && Math.hypot(s.x - c[0], s.y - c[1]) < R) n -= s.hp * RULES.flareScorch; if (n >= most) { most = n; best = c; } }
      if (best) { out.push([p, 'flare', Math.round(best[0]), Math.round(best[1])]); this.choose(); }
    }


  }
  return { Bot, LEVELS };
})();
