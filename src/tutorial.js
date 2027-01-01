/* tutorial.js - five short lessons on small live maps.
 *
 * Nothing here is a film: every step waits until the player has really done it. A hand shows the gesture until
 * then, the suns it is about are marked, and after something else a line says what to do differently.
 *
 * A step:
 *   say     what to do, or a function that says it
 *   hand    the gesture to show: { k: 'drag' | 'zone' | 'tap' | 'twice', at: [points], hold }, or a function.
 *           A point is a sun's number, { x, y } on the map, or a CSS selector for a button
 *   mark    suns to put a ring around
 *   start   set the scene       keep   called ten times a second, so that nobody can get stuck
 *   done    true once it is done. s: the sim, T: what was done since the step began (see heard and did)
 *   lost    true if it can't be done any more: one step back
 *   no      said after an attempt that did not do it
 *   next    a label: wait for that button instead
 */
const Tutorial = (() => {
  let at = -1, step = 0, T = {}, since = 0, wonAt = 0, triedAt = 0, noAt = 0, checkAt = 0, said = '';
  const S = () => match.sim, sun = i => S().suns[i], now = () => performance.now();

  // ---- setting the scene ----
  /** See to it that at least n of player p's birds circle sun i. */
  const birds = (i, n, p = 0) => { const s = S(); let k = n - s.count(i, p); if (k > 0) { while (k-- > 0) s._spawn(i, p); s._recount(); } };
  /** Hand sun i to player p, as new. */
  const give = (i, p, level = 1) => { const q = sun(i); q.owner = p; q.level = level; q.hp = S().hpOf(q); q.claim = 0; q.by = -1; q.shield = 0; S()._recount(); };
  const order = (...c) => match.queue.push(c), slow = v => { match.speed = v; };
  const flying = (p, to = -1) => { const s = S(); let n = 0; for (let i = 0; i < s.n; i++) if (s.own[i] === p && s.tgt[i] >= 0 && !s.feed[i] && (to < 0 || s.tgt[i] === to)) n++; return n; };
  const secs = () => (now() - since) / 1000, zone = () => ({ box: 'square', circle: 'circle', free: 'loop' })[D.select];
  const tap = p => ({ k: 'tap', at: [p] }), drag = (...p) => ({ k: 'drag', at: p });
  /** How far the birds on their way from sun a to sun b have come, 0 to 1, or -1 if there are none. */
  const way = (a, b) => { const s = S(), p = sun(a), q = sun(b), d = Math.hypot(q.x - p.x, q.y - p.y); let n = 0, u = 0; for (let i = 0; i < s.n; i++) if (s.own[i] === 0 && s.tgt[i] === b) { n++; u += Math.hypot(s.x[i] - p.x, s.y[i] - p.y) / d; } return n ? u / n : -1; };
  /** A zone around your birds on their way to sun `to`, begun where there is no sun. */
  const aroundFlock = to => {
    const s = S(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < s.n; i++) if (s.own[i] === 0 && s.tgt[i] === to) { x0 = Math.min(x0, s.x[i]); x1 = Math.max(x1, s.x[i]); y0 = Math.min(y0, s.y[i]); y1 = Math.max(y1, s.y[i]); } if (x0 > x1) return null;
    x0 -= 30; x1 += 30; y0 -= 40; y1 += 40; const free = [[x0, y0, x1, y1], [x1, y0, x0, y1], [x0, y1, x1, y0], [x1, y1, x0, y0]].find(c => { const p = Gfx.toScreen(c[0], c[1]); return sunAt(p.x, p.y) < 0; }) || [x0, y0, x1, y1]; return { k: 'zone', at: [{ x: free[0], y: free[1] }, { x: free[2], y: free[3] }] };
  };
  /** The next tap on the way to an upgrade: the sun, its small button, then the choice. */
  const upgrade = i => $('ring').querySelector('[data-a^=up]') ? tap('#ring [data-a^=up]') : ringSun === i && $('ring').querySelector('[data-a=open]') ? tap('#ring [data-a=open]') : tap(i);
  const raid = n => { birds(2, n + 6, 1); order(1, 'go', [2], 0, n / S().count(2, 1)); };

  const LESSONS = [
    { n: 'Send your birds', i: 'send', about: 'Light suns, send from several at once, and set up a stream',
      map: { w: 1200, h: 640, suns: [{ x: 240, y: 320, z: 2, o: 0, n: 24 }, { x: 600, y: 170, z: 1 }, { x: 600, y: 470, z: 1 }, { x: 960, y: 320, z: 2 }] },
      steps: [
        { say: 'This sun is yours. Drag from it to the dark sun, then let go', hand: drag(0, 1), mark: [1], keep: () => birds(0, 40), done: (s, T) => T.sent, no: 'Start on your own sun and keep your finger down until you are over the other one' },
        { say: 'Your birds dive in to light it. The number shows how many it still needs', mark: [1], keep: () => { if (!flying(0)) birds(0, 40); }, hand: () => flying(0) ? null : drag(0, 1), done: () => sun(1).owner === 0 },
        { say: 'Lit, and it hatches birds of its own now. Light this one too', hand: drag(0, 2), mark: [2], keep: () => birds(0, 36), done: () => sun(2).owner === 0, no: 'Drag from one of your suns to the marked one' },
        { say: 'You can send from several suns in one go. Start on one, pull through the other, and let go on the far sun', hand: drag(1, 2, 3), mark: [3], start: () => { birds(1, 24); birds(2, 24); }, keep: () => { birds(1, 16); birds(2, 16); }, done: (s, T) => T.from >= 2, no: 'Cross two of your suns in the same drag before you let go' },
        { say: 'Big suns need more birds. Keep sending until it is lit', hand: () => flying(0, 3) ? null : drag(0, 3), mark: [3], keep: () => { birds(0, 40); }, done: () => sun(3).owner === 0 },
        { say: 'One last trick: drag to a sun and hold still there for a moment. That sets up a stream', hand: { k: 'drag', at: [0, 3], hold: 1 }, mark: [3], keep: () => birds(0, 20), done: s => s.suns.some(q => q.owner === 0 && q.stream >= 0), no: 'Hold still over the far sun until its ring has filled, then let go' },
        { say: 'Now every bird that hatches here flies over by itself', done: () => secs() > 4 }
      ] },
    { n: 'Choose your birds', i: 'zone', about: 'Select some, turn them around in the air, or take them all',
      map: { w: 1200, h: 640, suns: [{ x: 260, y: 320, z: 3, o: 0, n: 40 }, { x: 640, y: 150, z: 1 }, { x: 640, y: 490, z: 1 }, { x: 980, y: 320, z: 2 }] },
      steps: [
        { say: () => `You don't have to send everyone. Start on empty sky and draw a ${zone()} over some of your birds`, hand: { k: 'zone', at: [{ x: 110, y: 170 }, { x: 262, y: 455 }] }, keep: () => birds(0, 60), done: (s, T) => T.zone && flock.size > 0, no: 'Start on the empty sky, not on a sun, and pull until some birds are inside' },
        { say: 'Only the bright ones are selected. Tap a sun to send just those', hand: tap(1), mark: [1, 2], done: (s, T) => T.sent, lost: () => !flock.size, no: 'Tap one of the marked suns' },
        { say: 'Birds can change their mind in the air. First send a flock to the far sun', hand: () => flying(0, 3) > 8 ? null : drag(0, 3), mark: [3], start: () => birds(0, 50), keep: () => { if (!flying(0, 3)) birds(0, 40); }, done: () => flying(0, 3) > 8 && way(0, 3) > .36 },
        { say: () => `Time is slowed down for you. Draw a ${zone()} over the birds in the air`, hand: () => aroundFlock(3), start: () => slow(.2), done: (s, T) => T.zone && flock.size > 0 && T.air, lost: () => flying(0, 3) < 4, no: 'Draw around the birds that are on their way' },
        { say: 'Got them. Now tap the marked sun, and they turn on the spot', hand: tap(2), mark: [2], done: (s, T) => T.sent && T.to !== 3, lost: () => !flock.size, no: 'Tap the marked sun' },
        { say: 'In a hurry? Tap your sun twice to select every bird you have', hand: { k: 'twice', at: [0] }, start: () => { slow(1); birds(0, 50); }, keep: () => birds(0, 30), done: (s, T) => T.all, no: 'Two quick taps on your sun' },
        { say: 'All of them. Tap the far sun and send the whole flock', hand: tap(3), mark: [3], done: (s, T) => T.sent, lost: () => !flock.size }
      ] },
    { n: 'Upgrade a sun', i: 'grow', about: 'Four paths, and what each does in a real match', rival: 1,
      map: { w: 1200, h: 640, suns: [{ x: 340, y: 330, z: 3, o: 0, n: 75 }, { x: 680, y: 330, z: 1 }, { x: 1020, y: 330, z: 1, o: 1, n: 12 }] },
      steps: [
        { say: 'Birds can also make a sun stronger. Tap yours', hand: tap(0), keep: () => birds(0, 150), done: () => ringSun === 0, no: 'A short tap, without pulling' },
        { say: 'Tap the small button beside it', hand: tap('#ring .mini'), done: () => !!$('ring').querySelector('[data-a=up1]'), lost: () => ringSun < 0 },
        { say: 'Four paths, and the choice is for good. Hold one to read what it does, then tap the one you like', done: () => !!sun(0).job, lost: () => ringSun < 0 },
        { say: 'Birds dive in until the price is paid', keep: () => birds(0, 30), done: () => sun(0).tier > 0, lost: () => !sun(0).job && !sun(0).tier },
        { say: () => [0, 'Brood hatches half as many birds again. Put them to use and light the next sun', 'Ward shoots at rivals that come close. Here come some, so watch', 'Birds from a Gale fly fast. Send some and see', 'Birds of an Anvil take two hits. Here come some rivals, so watch'][sun(0).att],
          hand: () => sun(0).att % 2 && !flying(0) ? drag(0, 1) : null, start: () => { birds(0, 60); if (!(sun(0).att % 2)) raid(24); }, keep: () => { if (sun(0).att % 2) birds(0, 50); },
          done: (s, T) => sun(0).att % 2 ? T.sent && secs() > 3 && (sun(0).att === 3 || sun(1).owner === 0) : secs() > 3 && !flying(1) },
        { say: 'It grew as well, and it has room for more. Upgrade it once again', hand: () => sun(0).job ? null : upgrade(0), keep: () => birds(0, sun(0).job ? 60 : 180), done: () => sun(0).tier > 1, no: 'Tap your sun, the small button, then the path' },
        { say: 'The same menu has Collapse. It takes the path away so that you can pick another, but the birds you spent are gone', next: 'Got it' }
      ] },
    { n: 'Use your powers', i: 'flare', about: 'Gust, Veil and Flare, and the bar that pays for them', rival: 1, powers: 1,
      map: { w: 1200, h: 640, suns: [{ x: 220, y: 380, z: 3, o: 0, n: 30 }, { x: 560, y: 170, z: 1, o: 0, n: 3 }, { x: 980, y: 300, z: 3, o: 1, n: 30 }, { x: 760, y: 540, z: 2 }] },
      steps: [
        { say: 'This bar fills by itself. One third is enough for Gust. Send a flock to the marked sun first', hand: drag(0, 3), mark: [3], start: () => { S().pl[0].charge = RULES.gustCost; }, keep: () => birds(0, 40), done: () => flying(0, 3) > 8 },
        { say: 'Now tap Gust, and all your birds fly twice as fast for a while', hand: tap('#powers [data-p=gust]'), start: () => slow(.35), keep: s => { s.pl[0].charge = Math.max(s.pl[0].charge, RULES.gustCost); }, done: (s, T) => T.gust },
        { say: 'There they go', start: () => slow(1), done: () => secs() > 2.5 },
        { say: 'Rivals are heading for your small sun! Tap Veil, then tap that sun', mark: [1], start: s => { s.pl[0].charge = RULES.veilCost; give(1, 0); birds(2, 60, 1); order(1, 'go', [2], 1, .7); slow(.2); }, hand: () => aiming === 'veil' ? tap(1) : tap('#powers [data-p=veil]'),
          keep: s => { s.pl[0].charge = Math.max(s.pl[0].charge, RULES.veilCost); if (sun(1).owner !== 0) give(1, 0); if (secs() > 2 && !flying(1)) { birds(2, 60, 1); order(1, 'go', [2], 1, .7); } }, done: (s, T) => T.veil, no: 'Tap Veil on the bar, then the marked sun' },
        { say: 'Nothing gets through a Veil, and rivals who wait at its edge slowly burn', start: () => slow(1), done: () => secs() > 3 && !flying(1) || secs() > 9 },
        { say: 'A full bar buys a Flare. Drag it from the bar onto the rival birds', mark: [2], start: s => { s.pl[0].charge = RULES.flareCost; birds(2, 70, 1); }, hand: () => aiming === 'flare' ? tap(2) : drag('#powers [data-p=flare]', 2), keep: s => { s.pl[0].charge = RULES.flareCost; birds(2, 50, 1); }, done: (s, T) => T.aim && Math.hypot(T.aim[0] - sun(2).x, T.aim[1] - sun(2).y) < 170, no: 'Put your finger on Flare, pull it onto the rival sun and let go' },
        { say: 'It lands a second later and burns most birds in the circle, yours too, so keep clear', done: (s, T) => T.flare && secs() > 3.5 || secs() > 7 },
        { say: 'Flare takes the whole bar, Veil two thirds and Gust one. Spending early or saving up is your choice', next: 'Got it' }
      ] },
    { n: 'Win a match', i: 'check', about: 'Hold a constellation and beat a real rival', rival: 1, powers: 1,
      map: { w: 1300, h: 700, suns: [{ x: 230, y: 350, z: 3, o: 0, n: 32 }, { x: 460, y: 150, z: 1 }, { x: 460, y: 550, z: 1 }, { x: 740, y: 350, z: 2 }, { x: 1100, y: 350, z: 2, o: 1, n: 14 }], figs: [{ n: 'The Kite', s: [1, 0, 2] }] },
      steps: [
        { say: 'The dashed lines join a constellation. Light the two suns on it', mark: [1, 2], hand: () => drag(0, sun(1).owner === 0 ? 2 : 1), keep: () => birds(0, 24), done: s => s.figs[0].own === 0 },
        { say: 'Yours. Its suns hatch faster for as long as you hold all of them', done: () => secs() > 4 },
        { say: () => flying(0, 4) || sun(4).hp < 100 ? 'Your birds and your rival\'s take each other out, one for one. Keep them coming' : 'Now your rival. Gather your birds and take the marked sun. When it has no suns or birds left, you win', mark: [4], start: () => { S().mod[1].rate = .55; match.setBot(1, 0); }, hand: () => flock.size ? tap(4) : flying(0, 4) ? null : { k: 'twice', at: [0] }, done: () => S().over === 0 }
      ] },
  ];

  // ---- running it ----
  function begin_(k) {
    const L = LESSONS[k], rival = L.rival; leaveMatch();
    begin({ role: 'solo', me: 0, slots: dress([{ team: 0 }, ...(rival ? [{ team: 1, bot: true, level: 0 }] : [])]), map: JSON.parse(JSON.stringify({ name: L.n, figs: [], ...L.map })), cfg: { seed: 11 + k, mode: 'conquest', powers: !!L.powers }, speed: 1, sky: k % 3 });
    match.bots.clear(); if (rival) match.sim.mod[1].rate = 0; if (k < LESSONS.length - 1) match.sim._verdict = () => { };      // a lesson ends when its steps are done, not when somebody runs out of suns
    at = k; for (const e of ['hud', 'toasts']) $(e).classList.add('school'); $('coach').hidden = false; layout(); Gfx.resetCam && Gfx.resetCam(); toast(`${k + 1}. ${L.n}`); enter(0);
  }
  const cur_ = () => LESSONS[at].steps[step];
  function enter(k) { step = k; T = {}; since = now(); wonAt = triedAt = noAt = 0; const s = cur_(); if (s.start) s.start(S()); view.goal = s.mark || null; write(); }
  function write() {
    const L = LESSONS[at], s = cur_(), no = noAt && now() - noAt < 5000 && s.no, t = no || (typeof s.say === 'function' ? s.say() : s.say), key = [at, step, t, !!wonAt].join('|'); if (key === said) return; said = key; const el = $('coach');
    el.classList.toggle('won', !!wonAt); el.classList.toggle('no', !!no); el.innerHTML = `${icon(wonAt ? 'check' : L.i)}<div><p>${esc(t)}</p><ol aria-hidden="true">${L.steps.map((_, i) => `<li class="${i < step || i === step && wonAt ? 'on' : i === step ? 'now' : ''}"></li>`).join('')}</ol></div>${s.next && !wonAt ? `<button class="btn go" data-coach="next">${s.next}</button>` : '<button class="note" data-coach="skip">Skip</button>'}`;
  }
  function win() { wonAt = now(); noAt = 0; view.goal = null; if (!cur_().next) { Snd.play('attuned'); buzz(12); } write(); }
  /** On to the next lesson. D.taught: a bit for every lesson that was finished, not skipped. */
  function finish(skipped) { if (skipped) D.untaught = true; else D.taught = (D.taught || 0) | 1 << at; Save.put(); if (at + 1 < LESSONS.length) begin_(at + 1); else { leaveMatch(); $('toasts').textContent = ''; show(skipped ? 'lessons' : 'taught'); } }
  function check_() {
    if (match.paused) return; const s = cur_();
    if (wonAt) { if (now() - wonAt > (S().over >= 0 ? 1800 : 750)) { if (step + 1 < LESSONS[at].steps.length) enter(step + 1); else finish(); } return; }
    if (s.keep) s.keep(S()); if (s.done && s.done(S(), T)) return win();
    if (s.lost && secs() > .6 && s.lost(S(), T)) { let k = step - 1; while (k > 0 && LESSONS[at].steps[k].lost) k--; return enter(k); }
    if (triedAt && now() - triedAt > 700) { triedAt = 0; if (s.no) noAt = now(); } write();
  }
  /** What happened in the match, as the sim tells it. */
  function heard(ev) {
    for (const e of ev) {
      if (e[0] === 'send' && e[1] === 0) { T.sent = true; T.to = e[3]; if (T.tick !== S().tick) { T.tick = S().tick; T.n = 0; } T.from = Math.max(T.from || 0, ++T.n); }
      if ((e[0] === 'gust' || e[0] === 'veil' || e[0] === 'flare') && e[1] === 0) T[e[0]] = true; if (e[0] === 'aim' && e[1] === 0) T.aim = [e[2], e[3]];
    }
  }
  /** What the player did that the sim does not know about: 'zone', 'all'. */
  function did(what) { T[what] = true; if (what === 'zone') { const s = S(); T.air = false; for (let i = 0; i < s.n; i++) if (s.tgt[i] >= 0 && flock.has(s.id[i])) T.air = true; } }

  // ---- the hand ----
  let idleFrom = 0, out = false;      // out: the hand is on the screen. An svg has no `hidden` of its own, only the attribute
  const showHand = v => { if (out !== v) { out = v; $('hand').toggleAttribute('hidden', !v); } };
  const place = p => { if (typeof p === 'number') p = sun(p); else if (typeof p === 'string') { const e = document.querySelector(p); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; } return Gfx.toScreen(p.x, p.y); };
  const ease = u => u < .5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u), clamp = u => Math.max(0, Math.min(1, u));
  /** The gesture of this step, with its points on the screen. Null while there is nothing to do but watch. */
  function gesture() { const s = cur_(), h = wonAt ? null : typeof s.hand === 'function' ? s.hand() : s.hand, P = h && h.at.map(place); return h && !P.some(p => !p) ? { ...h, P } : null; }
  function hand(t) {
    const el = $('hand'), h = wonAt || input || press.size || match.paused || t - idleFrom < (T.touched ? 1800 : 500) ? null : gesture(), P = h && h.P;
    if (!h) { showHand(false); el.t0 = 0; return; } if (!out || !el.t0) { showHand(true); el.t0 = t; }
    const taps = h.k === 'tap' ? 1 : h.k === 'twice' ? 2 : 0, loop = h.k === 'zone' && D.select === 'free', hold = h.hold ? 900 : 150, go = 1150, len = taps ? 1500 : 400 + go + hold + 650, u = (t - el.t0) % len, g = el.children[1], line = el.children[0], ring = el.children[2];
    let p = P[0], path = '', down, full = 0;
    if (taps) down = u > 450 && u < 600 || taps > 1 && u > 760 && u < 910;
    else {
      const k = ease(clamp((u - 400) / go)); down = u > 350 && u < 400 + go + hold; if (h.hold) full = clamp((u - 400 - go) / hold);
      if (loop) { const a = P[0], b = P[1], X = (a.x + b.x) / 2, Y = (a.y + b.y) / 2, rx = Math.abs(a.x - b.x) / 2, ry = Math.abs(a.y - b.y) / 2, on = v => ({ x: X - Math.cos(v * 6.28) * rx, y: Y - Math.sin(v * 6.28) * ry }); p = on(k); if (down) path = 'M' + Array.from({ length: 25 }, (_, i) => { const q = on(k * i / 24); return q.x.toFixed(1) + ' ' + q.y.toFixed(1); }).join('L'); }
      else {
        const L = P.slice(1).map((q, i) => Math.hypot(q.x - P[i].x, q.y - P[i].y)), all = L.reduce((a, b) => a + b, 0); let left = k * all, i = 0; while (i < L.length - 1 && left > L[i]) left -= L[i++]; const v = L[i] ? left / L[i] : 1, a = P[i], b = P[i + 1]; p = { x: a.x + (b.x - a.x) * v, y: a.y + (b.y - a.y) * v };
        if (down) { const o = P[0], r = Math.hypot(p.x - o.x, p.y - o.y) / 2, mx = (p.x + o.x) / 2, my = (p.y + o.y) / 2; path = h.k === "drag" ? "M" + [...P.slice(0, i + 1), p].map(q => q.x.toFixed(1) + ' ' + q.y.toFixed(1)).join('L') : D.select === 'circle' ? `M${mx - r} ${my}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0` : `M${o.x} ${o.y}H${p.x}V${p.y}H${o.x}Z`; }
      }
    }
    line.setAttribute('d', path); line.classList.toggle('zone', h.k === 'zone'); g.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${down ? 1.75 : 2})`); el.style.opacity = Math.min(1, u / 220, (len - u) / 260).toFixed(2);
    ring.setAttribute('cx', p.x); ring.setAttribute('cy', p.y); ring.setAttribute('r', down ? 24 : 0); ring.setAttribute('stroke-dasharray', full ? `${(full * 150.8).toFixed(1)} 200` : 'none');
  }
  function frame(t) { if (at < 0 || !match) return; if (screen) return showHand(false); if (t - checkAt > 100) { checkAt = t; check_(); if (at < 0 || !match) return; } hand(t); }
  addEventListener('pointerdown', () => { if (at >= 0) { T.touched = true; idleFrom = performance.now(); } }, true);
  addEventListener('pointerup', e => { if (at < 0 || !match || screen) return; idleFrom = performance.now(); if (!wonAt && !(e.target.closest && e.target.closest('#coach,#pause'))) triedAt = now(); }, true);

  return {
    LESSONS, heard, did, frame, gesture, start: begin_,
    get on() { return at >= 0; }, get lesson() { return at; }, get step() { return step; },
    /** Upgrades are kept out of the way until their lesson. */
    get rings() { return at < 0 || at > 1; },
    stop() { if (at < 0) return; at = -1; said = ''; for (const e of ['hud', 'toasts']) $(e).classList.remove('school'); $('coach').hidden = true; showHand(false); },
    skip() { finish(true); }, next: win, get all() { return (D.taught || 0) === (1 << LESSONS.length) - 1; },
    /** Somebody who has neither played nor been here yet. */
    get due() { return !D.taught && !D.untaught && !Object.keys(D.done).length; }, over(won) { if (won) return; note('That one got away. Try again'); setTimeout(() => { if (at === LESSONS.length - 1 && match) begin_(at); }, 1600); },
  };
})();
