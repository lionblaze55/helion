/* snd.js - music and sound effects.
 *
 * The music is recorded (audio/*.mp3, composed by tools/music.py). Each match piece is two
 * recordings played in step: a calm one that is always there, and a battle one that this file
 * turns up as the fighting gets heavier. After a few rounds the next piece takes over.
 *
 * The effects are synthesised, and pick their pitch from the chord the music is on right then,
 * so clashes and captures always sound in tune.
 */
const Snd = (() => {
  let ac = null, out, mus, sfx, wet, vol = { music: .7, sfx: .8 }, last = {}, heat = 0;
  const hzOf = 73.42;     // notes are semitones above this D

  // ---- music -----------------------------------------------------------------
  const PIECES = ['longdark', 'ringfall', 'farshore', 'blacksun'];
  const FOR_SKY = [0, 1, 2, 1, 0, 3, 2, 3, 1];          // which piece a backdrop starts with
  const LOOP = 64, LEAD = 1, ROUNDS = 3;                // seconds in a loop, seconds of run-up in the file, loops before moving on
  const CHORDS = /*CHORDS*/{};                          // from audio/chords.json: ten chords per piece
  const data = k => { const e = document.getElementById('mp3-' + k); return e && e.textContent.trim(); };
  let now = null, want = '', loading = '', fury = 0;

  /** One recording as sound. Kept at 32 kHz, which is all it holds, to save a phone's memory. */
  async function decode(k) {
    const b = atob(data(k)), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; let c = ac; try { c = new O(2, 1, 32000); } catch (e) { }
    return new Promise((ok, no) => { const r = c.decodeAudioData(u.buffer, ok, no); if (r && r.catch) r.catch(no); });
  }
  function begin(name, calm, battle) {
    const t = ac.currentTime + .08, all = ac.createGain(); all.connect(mus); all.gain.setValueAtTime(0, t); all.gain.linearRampToValueAtTime(1, t + (now ? 5 : 3));
    const start = (buf, to) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = LEAD; s.loopEnd = LEAD + LOOP; s.connect(to); s.start(t, LEAD); return s; };
    const o = { name, t, all, low: ac.createGain(), nodes: [] }; o.low.connect(all); o.nodes.push(start(calm, o.low));
    // the battle sits behind a filter that opens with the fighting: far-off drums first, then all of it
    if (battle) { o.high = ac.createGain(); o.high.gain.value = 0; o.wall = ac.createBiquadFilter(); o.wall.type = 'lowpass'; o.wall.Q.value = .4; o.wall.frequency.value = 300; o.wall.connect(o.high); o.high.connect(all); o.nodes.push(start(battle, o.wall)); }
    if (now) { const q = now; q.all.gain.cancelScheduledValues(t); q.all.gain.setValueAtTime(q.all.gain.value, t); q.all.gain.linearRampToValueAtTime(0, t + 5); for (const n of q.nodes) n.stop(t + 5.2); }
    now = o;
  }
  /** Fetch and start whatever should be playing, unless it already is. */
  async function follow() {
    if (!ac || !want || loading || vol.music <= 0 || (now && now.name === want) || !data(want === 'drift' ? want : want + '-calm')) return; const k = loading = want;
    try { const [a, b] = await Promise.all(k === 'drift' ? [decode('drift')] : [decode(k + '-calm'), decode(k + '-battle')]); if (k === want) begin(k, a, b); } catch (e) { console.warn('music', e); want = want === k ? '' : want; }
    loading = ''; if (want && want !== k) follow();
  }
  /** Called on every beat: let the battle in or out, and move to the next piece in a quiet moment. */
  function tend() {
    heat *= .88; fury += (Math.min(1, heat * 1.25) - fury) * (heat > fury ? .30 : .045); if (!now || !ac) return; const t = ac.currentTime;
    if (now.high) { now.high.gain.setTargetAtTime(Math.pow(fury, .8) * .95, t, .5); now.wall.frequency.setTargetAtTime(260 * Math.pow(46, Math.min(1, fury * 1.35)), t, .6); now.low.gain.setTargetAtTime(1 - fury * .28, t, 1); }
    if (now.high && t - now.t > LOOP * ROUNDS && fury < .3 && want === now.name) { want = PIECES[(PIECES.indexOf(now.name) + 1) % PIECES.length]; follow(); }
  }
  /** The music for a backdrop, or for the menus with no number. */
  function setSky(i) { want = i == null ? 'drift' : PIECES[FOR_SKY[i % FOR_SKY.length]]; heat = fury = 0; follow(); }
  /** The five notes that fit the music at this moment. */
  function chord() { const c = now && CHORDS[now.name]; return c ? c[Math.floor(((ac.currentTime - now.t) % LOOP + LOOP) % LOOP / LOOP * c.length)] : [0, 7, 14, 17, 21]; }

  const pick = a => a[Math.floor(Math.random() * a.length)];
  const hz = n => hzOf * Math.pow(2, n / 12);

  /** Browsers only allow sound after a tap, so this is called from the first one. */
  function wake() {
    if (document.hidden || vol.music <= 0 && vol.sfx <= 0) return; if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    ac = new C({ latencyHint: 'balanced' });      // 'interactive' wakes the phone far more often, for a few thousandths of a second
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3.2; comp.attack.value = .006; comp.release.value = .25; comp.connect(ac.destination);
    out = ac.createGain(); out.gain.value = .9; out.connect(comp);
    mus = ac.createGain(); sfx = ac.createGain(); mus.connect(out); sfx.connect(out);
    const len = 2.8, ir = ac.createBuffer(2, ac.sampleRate * len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < d.length; i++) { const u = i / d.length; lp += ((Math.random() * 2 - 1) - lp) * (.55 - .47 * u); d[i] = lp * Math.pow(1 - u, 2.6); } }
    const rv = ac.createConvolver(); rv.buffer = ir; ac.onstatechange = () => { if (ac.state === 'running' && document.hidden) sleep(); }; wet = ac.createGain(); wet.gain.value = .55; wet.connect(rv); rv.connect(out); setVol(vol.music, vol.sfx); follow();
  }
  /** Off for real. A sound system that is left running, even silent, keeps a phone from sleeping. */
  function sleep() { if (ac) ac.suspend(); }
  function setVol(m, s) { vol.music = m; vol.sfx = s; if (ac) { mus.gain.setTargetAtTime(m * 1.5, ac.currentTime, .05); sfx.gain.value = s; if (m <= 0 && s <= 0) ac.suspend(); else if (!document.hidden) { wake(); follow(); } } }
  function to(node, bus, send) { node.connect(bus); if (send) { const g = ac.createGain(); g.gain.value = send * (bus === mus ? vol.music : vol.sfx); node.connect(g); g.connect(wet); } }

  /** One soft tone. o: type, a(ttack), d(ecay), v(olume), slide(to semitone), cut(off), send, bus, pan */
  function tone(n, t, o) {
    const g = ac.createGain(), osc = ac.createOscillator(); osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(hz(n), t);
    if (o.slide != null) osc.frequency.exponentialRampToValueAtTime(hz(o.slide), t + (o.st || o.d));
    if (o.det) osc.detune.value = o.det;
    const a = o.a || .005; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + o.d);
    let e = osc; if (o.cut) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.cut, t); if (o.cut2) f.frequency.exponentialRampToValueAtTime(o.cut2, t + a + o.d); f.Q.value = o.q || .7; e.connect(f); e = f; }
    e.connect(g); let end = g; if (o.pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); end = p; }
    to(end, o.bus || sfx, o.send || 0); osc.start(t); osc.stop(t + a + o.d + .05);
  }
  /** Glassy bell: a tone with a bright partial that dies quickly. */
  function bell(n, t, v, o = {}) { tone(n, t, { v, d: o.d || .9, a: .003, send: o.send == null ? .5 : o.send, bus: o.bus, pan: o.pan }); tone(n + 19.02, t, { v: v * .28, d: .22, a: .002, send: .2, bus: o.bus, pan: o.pan }); tone(n + 31, t, { v: v * .1, d: .09, a: .001, bus: o.bus, pan: o.pan }); }
  let noiseBuf;
  function hiss(t, o) {
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(), g = ac.createGain(); f.type = o.type || 'bandpass'; f.Q.value = o.q || 1; f.frequency.setValueAtTime(o.f, t); if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + o.a + o.d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.v, t + o.a); g.gain.exponentialRampToValueAtTime(.0001, t + o.a + o.d); s.connect(f); f.connect(g); to(g, o.bus || sfx, o.send || 0); s.start(t, Math.random()); s.stop(t + o.a + o.d + .05);
  }
  const on = () => ac && ac.state === 'running' && !document.hidden;
  /** Allow a sound at most once per `gap` seconds. */
  function every(key, gap) { const n = ac.currentTime; if (n - (last[key] || -9) < gap) return false; last[key] = n; return true; }

  // ---- effects -------------------------------------------------------------------
  const fx = {
    tap() { bell(pick(chord()) + 36, ac.currentTime, .05, { d: .25, send: .15 }); },
    select() { bell(chord()[2] + 24, ac.currentTime, .06, { d: .3, send: .2 }); },
    send(k) { if (!every('send', .06)) return; const t = ac.currentTime, z = Math.min(1, k / 60); hiss(t, { f: 500, f2: 2400 + z * 1500, q: .9, a: .05, d: .28 + z * .25, v: .05 + z * .07, send: .3 }); tone(chord()[1] + 12, t, { type: 'triangle', v: .07, d: .22, slide: chord()[1] + 24, st: .12, cut: 1800, send: .3 }); },
    // filling a sun climbs the chord, so you hear how close it is
    claim(u) { if (!every('claim', .045)) return; const c = chord(), n = Math.floor(Math.min(.999, u) * 10); bell(c[n % 5] + 24 + Math.floor(n / 5) * 12, ac.currentTime, .045 + u * .03, { d: .3, send: .25 }); },
    strike() { if (every('strike', .07)) tone(pick(chord()), ac.currentTime, { type: 'triangle', v: .10, d: .12, slide: -10, cut: 900 }); },
    clash(n) { if (!every('clash', .055)) return; const t = ac.currentTime; bell(pick(chord()) + 36 + (Math.random() < .4 ? 12 : 0), t, .016 + Math.min(.03, n * .004), { d: .14, send: .25, pan: Math.random() * 1.2 - .6 }); if (n > 4) hiss(t, { f: 3000, q: .6, a: .002, d: .07, v: .03 }); },
    capture() { const t = ac.currentTime, c = chord(); [0, 1, 2, 3, 4].forEach((i, k) => bell(c[i] + 24, t + k * .055, .085, { d: 1.3, send: .7 })); tone(c[0], t, { v: .30, d: .7, slide: c[0] - 5, st: .4, send: .3 }); hiss(t, { f: 400, f2: 5200, q: .6, a: .02, d: .6, v: .08, send: .5 }); },
    lose() { if (!every('lose', .2)) return; const t = ac.currentTime, c = chord(); [3, 2, 0].forEach((i, k) => tone(c[i] + 12, t + k * .1, { type: 'triangle', v: .10, d: .7, cut: 900, send: .5 })); tone(-7, t, { v: .22, d: .5, slide: -18 }); },
    far() { if (every('far', .3)) bell(chord()[1] + 12, ac.currentTime, .03, { d: .8, send: .8 }); },
    grown() { const t = ac.currentTime, c = chord(); tone(c[0] + 12, t, { type: 'sawtooth', v: .06, a: .22, d: .8, cut: 300, cut2: 3200, send: .5 }); [2, 4].forEach((i, k) => bell(c[i] + 36, t + .2 + k * .08, .06, { d: 1.2, send: .7 })); },
    attuned() { const t = ac.currentTime, c = chord(); [4, 2, 3, 1, 4].forEach((i, k) => bell(c[i] + 24 + (k > 2 ? 12 : 0), t + k * .07, .055, { d: .9, send: .7, pan: k * .3 - .6 })); },
    bolt() { if (!every('bolt', .1)) return; const t = ac.currentTime; tone(chord()[3] + 36, t, { type: 'sawtooth', v: .035, d: .12, slide: chord()[0] + 12, cut: 4200, send: .3 }); hiss(t, { f: 4200, q: 1.4, a: .001, d: .08, v: .05 }); },
    // a sun caving in: everything is drawn inward until it bursts
    fall() { const t = ac.currentTime, c = chord(); hiss(t, { f: 180, f2: 3600, q: .9, a: .92, d: .06, v: .16, send: .4 }); tone(c[0] + 12, t, { type: 'triangle', v: .13, a: .85, d: .12, slide: c[0] - 14, st: .95, cut: 1200, send: .3 }); [4, 3, 2, 1, 0].forEach((i, k) => bell(c[i] + 24, t + k * .16, .035, { d: .3, send: .5 })); },
    aim() { const t = ac.currentTime; tone(chord()[1] + 12, t, { type: 'triangle', v: .05, a: .5, d: .3, slide: chord()[1] + 36, st: .75, cut: 2400, send: .4 }); },
    flare() { const t = ac.currentTime; tone(-2, t, { v: .5, d: .9, slide: -22, st: .5, send: .4 }); hiss(t, { type: 'lowpass', f: 5200, f2: 180, q: .5, a: .004, d: .9, v: .26, send: .5 }); chord().forEach((n, i) => bell(n + 36, t + .03 * i, .035, { d: 1.4, send: .9 })); },
    veil() { const t = ac.currentTime; chord().forEach((n, i) => tone(n + 24, t + i * .04, { v: .035, a: .15, d: 1.4, send: .9, pan: i * .4 - .8 })); hiss(t, { f: 6500, f2: 2600, q: 3, a: .1, d: .7, v: .035, send: .6 }); },
    gust() { const t = ac.currentTime; hiss(t, { f: 350, f2: 2800, q: .8, a: .25, d: .9, v: .15, send: .5 }); tone(chord()[0] + 12, t, { type: 'triangle', v: .07, a: .1, d: .7, slide: chord()[0] + 24, st: .5, cut: 1500, send: .4 }); },
    gate() { if (every('gate', .09)) tone(chord()[2] + 24, ac.currentTime, { v: .035, d: .18, slide: chord()[4] + 36, st: .1, send: .5 }); },
    storm() { const t = ac.currentTime; tone(-14, t, { v: .32, a: .03, d: 1.3, send: .5 }); hiss(t, { f: 260, f2: 900, q: .7, a: .1, d: 1.5, v: .08, send: .6 }); },
    comet() { const t = ac.currentTime; chord().forEach((n, i) => bell(n + 36, t + i * .09, .045, { d: 1.6, send: .9, pan: i * .4 - .8 })); },
    figure() { const t = ac.currentTime, c = chord(); [0, 1, 2, 3, 4, 2, 4].forEach((i, k) => bell(c[i] + (k > 4 ? 36 : 24), t + k * .09, .075, { d: 1.6, send: .9 })); tone(c[0], t, { type: 'sawtooth', v: .06, a: .3, d: 1.8, cut: 240, cut2: 1400, send: .5 }); },
    win() { const t = ac.currentTime; [0, 7, 12, 16, 19, 24, 28, 31].forEach((n, i) => bell(n + 12, t + i * .11, .10, { d: 2.4, send: .9 })); tone(0, t, { v: .3, a: .05, d: 2.5, send: .4 }); },
    defeat() { const t = ac.currentTime;[19, 15, 12, 7, 3, 0].forEach((n, i) => tone(n + 12, t + i * .2, { type: 'triangle', v: .09, a: .02, d: 1.3, cut: 1000, send: .8 })); },
    night() { const t = ac.currentTime;[0, 7, 12].forEach((n, i) => tone(n, t + i * .4, { v: .2, a: .3, d: 2.5, send: .9 })); },
  };
  /** play('capture') - quietly does nothing while sound is off. */
  function play(name, a) { if (name === 'clash') heat = Math.min(1, heat + .02 * a); else if (name === 'flare') heat = Math.min(1, heat + .5); if (on() && vol.sfx > 0 && fx[name]) fx[name](a); }
  return { wake, setVol, tend, play, setSky, sleep, get heat() { return heat; }, get playing() { return now && now.name; }, get fury() { return fury; }, get now() { return now; }, fx, _ac: () => ac };
})();
