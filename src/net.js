/* net.js - getting messages between players.
 *
 * Two ways to connect, one interface:
 *   rooms  WebRTC through PeerJS. A public PeerJS server introduces the players
 *          by room code; after that they talk to each other directly.
 *   LAN    The Android app runs a small server (LanServer.kt). Other phones find
 *          it by broadcast; anything with a browser can open its address.
 *
 * A host link:   { code, onjoin(id), onmsg(id,obj), onleave(id), send(id,obj), all(obj), kick(id), close() }
 * A client link: { onmsg(obj), onclose(), send(obj), close() }
 */
const Net = (() => {
  const VERSION = 10, PREFIX = 'helion-1-', LAN_PORT = 8787, LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', CODE_LEN = 5;
  // Set window.HELION_PEER = {host, port, path, secure} before the game loads to use your own PeerJS server.
  const peerOpts = () => ({ debug: 0, ...(window.HELION_PEER || {}) });
  const native = () => window.Native || null;
  const newCode = () => Array.from({ length: CODE_LEN }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
  const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LEN);
  const inClaude = () => !!window.claude || /claude/.test(location.hostname);
  const canRooms = () => !!window.RTCPeerConnection && !inClaude() && typeof Peer !== 'undefined';
  const onLanPage = () => location.protocol === 'http:' && location.port === String(LAN_PORT);

  // Data channels dislike big messages, so long ones travel in pieces.
  const PIECE = 12000; let serial = 0;
  function pieces(obj) {
    const s = JSON.stringify(obj); if (s.length <= PIECE) return [s];
    const id = ++serial, n = Math.ceil(s.length / PIECE), out = [];
    for (let i = 0; i < n; i++) out.push('~' + JSON.stringify([id, i, n, s.slice(i * PIECE, (i + 1) * PIECE)]));
    return out;
  }
  function joiner(give) {
    let id = 0, got = [];
    return raw => {
      try {
        if (typeof raw !== 'string' || raw.length > PIECE * 8) return;
        if (raw[0] !== '~') return give(JSON.parse(raw));
        const [k, i, n, s] = JSON.parse(raw.slice(1)); if (n > 400) return; if (k !== id) { id = k; got = []; }
        got[i] = s; if (got.filter(x => x != null).length === n) { const all = got.join(''); got = []; id = 0; give(JSON.parse(all)); }
      } catch (e) { /* not one of ours */ }
    };
  }
  const why = e => ({
    'peer-unavailable': 'No room with that code. Check the letters, or ask the host to open the room again.',
    'network': 'Could not reach the room server. Check your internet connection.', 'server-error': 'The room server is not answering. Try again in a moment, or play over LAN.',
    'socket-error': 'The room server is not answering. Try again in a moment, or play over LAN.', 'socket-closed': 'The room server is not answering. Try again in a moment, or play over LAN.',
    'browser-incompatible': 'This browser cannot connect to other players directly.',
  }[e && e.type] || 'The connection failed. Try again.');

  function hostRoom() {
    return new Promise((res, rej) => {
      let tries = 0; const conns = new Map();
      const open = () => {
        const code = newCode(), peer = new Peer(PREFIX + code, peerOpts()); let up = false; const late = setTimeout(() => { if (!up) { peer.destroy(); rej(new Error(why({ type: 'network' }))); } }, 15000);
        const link = {
          code, kind: 'room', onjoin() { }, onmsg() { }, onleave() { },
          send(id, o) { const c = conns.get(id); if (c && c.open) for (const p of pieces(o)) c.send(p); }, all(o) { const ps = pieces(o); for (const c of conns.values()) if (c.open) for (const p of ps) c.send(p); },
          kick(id) { const c = conns.get(id); if (c) setTimeout(() => c.close(), 200); }, close() { setTimeout(() => peer.destroy(), 250); },
        };
        peer.on('open', () => { up = true; clearTimeout(late); res(link); });
        peer.on('connection', c => {
          const id = c.connectionId; let live = true; const eat = joiner(o => link.onmsg(id, o)); const gone = () => { if (live) { live = false; conns.delete(id); link.onleave(id); } };
          c.on('open', () => { conns.set(id, c); link.onjoin(id); }); c.on('data', eat); c.on('close', gone); c.on('error', gone);
          c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') gone(); });
        });
        peer.on('disconnected', () => { if (up && !peer.destroyed) setTimeout(() => { try { if (!peer.destroyed) peer.reconnect(); } catch (e) { } }, 1500); });
        peer.on('error', e => { if (e.type === 'unavailable-id' && ++tries < 5) { peer.destroy(); clearTimeout(late); open(); } else if (!up) { clearTimeout(late); peer.destroy(); rej(new Error(why(e))); } });
      };
      open();
    });
  }
  function joinRoom(code) {
    return new Promise((res, rej) => {
      const peer = new Peer(peerOpts()); let done = false; const fail = e => { if (!done) { done = true; clearTimeout(late); peer.destroy(); rej(new Error(typeof e === 'string' ? e : why(e))); } };
      const late = setTimeout(() => fail('The host did not answer. If you are both on the same Wi-Fi, try LAN instead.'), 20000);
      peer.on('error', fail);
      peer.on('open', () => {
        const c = peer.connect(PREFIX + cleanCode(code), { reliable: true, serialization: 'raw' });
        const link = { kind: 'room', code: cleanCode(code), onmsg() { }, onclose() { }, send(o) { if (c.open) for (const p of pieces(o)) c.send(p); }, close() { link.onclose = () => { }; setTimeout(() => peer.destroy(), 250); } };
        c.on('data', joiner(o => link.onmsg(o))); c.on('open', () => { done = true; clearTimeout(late); res(link); });
        const gone = () => { if (done) { const f = link.onclose; link.onclose = () => { }; f(); peer.destroy(); } }; c.on('close', gone); c.on('error', gone); c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') gone(); });
      });
    });
  }

  // ---- LAN -----------------------------------------------------------------------
  let lanHost = null, lanStop = 0, found = new Map(), onFound = () => { };
  /** The app calls this: join/leave/msg from its server, and games it hears about. */
  const ears = {};
  window.HELION_native = (what, id, data) => {
    if (ears[what]) return ears[what](id, data);
    if (what === 'found') { try { const g = JSON.parse(data); g.at = Date.now(); found.set(g.ip, g); onFound([...found.values()]); } catch (e) { } return; }
    if (what === 'back') { if (window.HELION_back) window.HELION_back(); return; }
    if (what === 'pause') { if (window.HELION_pause) window.HELION_pause(); return; }
    if (what === 'resume') { if (window.HELION_resume) window.HELION_resume(); return; }
    if (!lanHost) return;
    if (what === 'join') { lanHost.eat.set(id, joiner(o => lanHost.onmsg(id, o))); lanHost.onjoin(id); }
    if (what === 'msg' && lanHost.eat.has(id)) lanHost.eat.get(id)(data);
    if (what === 'leave' && lanHost.eat.delete(id)) lanHost.onleave(id);
  };
  async function hostLan(name) {
    const N = native(); if (!N || !N.lanStart) throw new Error('Hosting over LAN needs the Android app.');
    clearTimeout(lanStop);      // the last game's server may be about to stop, and would take this one with it
    const r = JSON.parse(N.lanStart(LAN_PORT, name)); if (!r.ok) throw new Error(r.error || 'Could not start a LAN game.');
    const link = lanHost = {
      kind: 'lan', code: r.ip, address: 'http://' + r.ip + ':' + LAN_PORT, eat: new Map(), onjoin() { }, onmsg() { }, onleave() { },
      send(id, o) { for (const p of pieces(o)) N.lanSend(id, p); }, all(o) { const ps = pieces(o); for (const id of link.eat.keys()) for (const p of ps) N.lanSend(id, p); },
      kick(id) { setTimeout(() => N.lanKick(id), 200); }, close() { if (lanHost === link) lanHost = null; lanStop = setTimeout(() => N.lanStop(), 250); }, info(n) { N.lanInfo(n); },
    };
    return link;
  }
  function joinLan(ip) {
    return new Promise((res, rej) => {
      const host = String(ip).trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); if (!/^[\w.\-:\[\]]+$/.test(host)) return rej(new Error('That does not look like an address.'));
      let ws; try { ws = new WebSocket('ws://' + host + (/:\d+$/.test(host) ? '' : ':' + LAN_PORT) + '/play'); } catch (e) { return rej(new Error('This page may not open LAN connections. Open the address shown on the host\'s screen in your browser.')); }
      let done = false; const late = setTimeout(() => { if (!done) { ws.close(); rej(new Error('Nobody answered at that address. Both devices must be on the same Wi-Fi.')); } }, 8000);
      const link = { kind: 'lan', code: host, onmsg() { }, onclose() { }, send(o) { if (ws.readyState === 1) for (const p of pieces(o)) ws.send(p); }, close() { link.onclose = () => { }; setTimeout(() => ws.close(), 200); } };
      const eat = joiner(o => link.onmsg(o)); ws.onmessage = e => eat(e.data); ws.onopen = () => { done = true; clearTimeout(late); res(link); };
      ws.onerror = () => { if (!done) { clearTimeout(late); done = true; rej(new Error('Nobody answered at that address. Both devices must be on the same Wi-Fi.')); } }; ws.onclose = () => { if (done) link.onclose(); };
    });
  }
  function scan(cb) { onFound = cb; found.clear(); const N = native(); if (N && N.scanStart) N.scanStart(LAN_PORT + 1); const t = setInterval(() => { for (const [k, g] of found) if (Date.now() - g.at > 5000) { found.delete(k); cb([...found.values()]); } }, 1000); return () => { clearInterval(t); onFound = () => { }; if (N && N.scanStop) N.scanStop(); }; }

  return { VERSION, LAN_PORT, CODE_LEN, cleanCode, canRooms, inClaude, onLanPage, native, on(what, fn) { ears[what] = fn; }, hostRoom, joinRoom, hostLan, joinLan, scan, _pieces: pieces, _joiner: joiner };
})();
