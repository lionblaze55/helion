/* workshop.js - your own maps: the library, trying them out, and getting them in and out.
 *
 * Maps live in the save (Save.d.maps), each with an id. Editing is in editor.js, checking what comes in
 * is in files.js. The same files work in the browser and the app: only the way a file is saved and
 * picked differs, see save() and pick().
 */
const Workshop = (() => {
  const find = id => D.maps.find(x => x.id === id);
  let playing = null, playingAs = 0, incoming = null, fresh = null, seats = 2;     // playing: the map being tried out

  // ---- files, on whatever this runs on -------------------------------------------
  /** Offer text as a file to keep. Resolves to what to tell the player, or '' if they changed their mind. */
  async function save(name, text) {
    const N = Net.native();
    if (N && N.saveFile) return new Promise(done => { Net.on('saved', (_, how) => done(how === 'ok' ? 'Saved' : how === 'no' ? '' : 'Could not save the file')); N.saveFile(name, text); });
    if (Net.inClaude()) { try { const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; if (!dl) return 'Files cannot be saved here. Copy the text instead'; await dl.save({ filename: name, data: text }); return 'Saved'; } catch (e) { return ''; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); return 'Saved to your downloads';
  }
  /** Let the player choose a file, and hand its text to `got`. */
  function pick(got) {
    const N = Net.native(); if (N && N.openFile) { Net.on('file', (name, text) => got(text)); N.openFile(); return; }
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json,text/plain'; i.onchange = () => { const f = i.files[0]; if (!f) return; if (f.size > 4e6) return got('x'.repeat(4000001)); f.text().then(got, () => got('')); }; i.click();
  }
  async function copy(text) {
    const N = Net.native(); if (N && N.copy) { N.copy(text); return true; } try { await navigator.clipboard.writeText(text); return true; } catch (e) { }
    const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } t.remove(); return ok;
  }

  // ---- taking things in ---------------------------------------------------------------
  /** Read a file or pasted text and show what it holds before anything changes. */
  function take(text) { try { incoming = Files.read(text); show('incoming'); } catch (e) { incoming = null; show('import', e.message); } }
  const same = (a, b) => Files.pack('map', a) === Files.pack('map', b);
  /** Add to the library unless an identical map is there. Returns the map. */
  function keep(item) { const old = D.maps.find(x => same(x, item)); if (old) return old; const x = { ...item, id: item.id && !find(item.id) ? item.id : Files.newId() }; D.maps.push(x); if (D.maps.length > Files.LIMIT.items) D.maps.shift(); return x; }
  function accept() {
    const { kind, data } = incoming; incoming = null;
    if (kind === 'map') { const x = keep(data); Save.put(); return show('item', x.id); }
    Object.assign(D, kind === 'settings' ? data : data.settings);
    if (kind === 'backup') {   // progress is added to what is here, never taken away
      const p = data.progress; for (const k in p.done) D.done[k] = (D.done[k] || 0) | p.done[k]; D.bonus = Math.max(D.bonus, p.bonus); D.best = Math.max(D.best, p.best); if (p.run && (!D.run || p.run.won > D.run.won)) D.run = p.run; for (const m of data.maps) keep(m);
    }
    if (Save.medals() < MEDAL_NEED[D.wing]) D.wing = 0; Save.put(); applySettings(); show('settings'); note(kind === 'backup' ? 'Everything is back' : 'Settings loaded');
  }
  const everything = () => Files.pack('backup', { settings: D, progress: D, maps: D.maps });

  /** A quick match on a map from the editor, against bots. `as`: which of its players you are. */
  function trial(item, as) {
    dropRoom(); voyage = null; const whole = Files.map(item), H = Files.homes(whole), m = Files.seat(whole), me = Math.max(0, H.indexOf(as)); let n = 0;
    const slots = H.map((p, i) => ({ team: i, color: Editor.pal(p), ...(i === me ? { name: D.name || 'You', wing: D.wing } : { bot: true, level: 1, name: ['Ember', 'Frost', 'Thorn'][n], wing: ++n % 6 }) }));
    begin({ role: 'solo', me, slots, map: m, cfg: { seed: newSeed(), mode: 'conquest' }, speed: D.speed, sky: m.sky }); playing = item; playingAs = as; hud();
  }

  // ---- screens --------------------------------------------------------------------------------
  const colours = () => [D.color, ...[2, 1, 3, 4, 0, 5].filter(c => c !== D.color)].slice(0, 4).map(c => Gfx.HEX[c]);
  const about = x => { const n = Files.players(x); return n < 2 ? 'Not finished yet' : n === 2 ? 'For 2 players' : `For 2 to ${n} players`; };
  const canvas = (id, m) => `<canvas class="prev" id="${id}" style="background-image:url(${Gfx.thumb(m.sky || 0)})"></canvas>`, draw = (id, m) => preview($(id), m, colours(), null);
  const builtIn = () => Maps.VERSUS.filter(v => v.id !== 'random').map(v => ({ id: v.id, name: v.name, m: { ...Maps.make(v.id, seats, 1), sky: Maps.skyOf(v.id, 1) } }));
  const screens = {
    workshop() {
      if (match) leaveMatch(); playing = null; if (!demo) startDemo(); const L = [...D.maps].reverse();
      open(`<div class="screen solid"><div class="wrap">${bar('Map editor')}<div class="row top"><button class="btn go" data-do="wnew">New map</button><button class="btn" data-do="import">Import</button></div>
      ${L.length ? `<div class="cards lib">${L.map((x, i) => `<button class="card" data-do="witem" data-k="${x.id}">${canvas('w' + i, x)}<b>${esc(x.name)}</b><span>${about(x)}</span></button>`).join('')}</div>` : '<p class="note lead2">Make your own maps and play them against bots or friends. The ones you make show up here, and in the map list of Custom match and Multiplayer.</p>'}</div></div>`, 'workshop');
      L.forEach((x, i) => draw('w' + i, x));
    },
    item(id) {
      const x = find(id); if (!x) return screens.workshop(); fresh = { id }; const ready = Files.players(x) > 1;
      open(`<div class="screen modal"><div class="panel wide brief">${canvas('prev', x)}<div class="stack"><h2>${esc(x.name)}</h2><p class="goal">${about(x)}</p>${x.by ? `<p class="note">Made by ${esc(x.by)}</p>` : ''}
      <div class="row"><button class="btn go" data-do="${ready ? 'wplay' : 'wedit'}">${ready ? 'Play' : 'Edit'}</button>${ready ? '<button class="btn" data-do="wedit">Edit</button>' : ''}<button class="btn" data-do="wexport">Export</button></div><div class="row"><button class="btn small" data-do="wcopy">Duplicate</button><button class="btn small" data-do="wdel">Delete</button><button class="btn small" data-do="workshop">Back</button></div></div></div></div>`, 'item'); draw('prev', x);
    },
    wnew() {
      const at = document.querySelector('#ui .screen'), y = at && screen === 'wnew' ? at.scrollTop : 0, L = builtIn();
      open(`<div class="screen solid"><div class="wrap">${bar('New map', 'workshop')}<div class="row top"><button class="btn go" data-do="wblank">Empty sky</button><span class="note">or start from a copy, for</span><div class="seg">${[2, 3, 4].map(n => `<button data-do="wseats" data-v="${n}" aria-pressed="${seats === n}">${n} players</button>`).join('')}</div></div>
      <div class="cards lib">${L.map((x, i) => `<button class="card" data-do="wfrom" data-k="${x.id}">${canvas('n' + i, x.m)}<b>${esc(x.name)}</b></button>`).join('')}</div></div></div>`, 'wnew'); L.forEach((x, i) => draw('n' + i, x.m)); if (y) { const s = document.querySelector('#ui .screen'); s.scrollTop = y; s.style.animation = 'none'; }
    },
    export({ kind, name, text, back }) {
      fresh = { ...(fresh || {}), out: { name: Files.fileName(kind, name), text }, back }; const N = Net.native();
      open(`<div class="screen modal"><div class="panel"><h2>Export</h2><p class="note">${{ map: 'Anyone with Helion can import this map, on a phone or in a browser.', settings: 'Your name, colour, sound, graphics and control settings.', backup: 'Your settings, medals, journey and maps. Import it on another device to carry on there.' }[kind]}</p><div class="stack"><button class="btn go" data-do="xsave">Save a file</button><button class="btn" data-do="xcopy">Copy as text</button>${N && N.share && text.length < 90000 ? '<button class="btn" data-do="xshare">Share</button>' : ''}<button class="btn" data-do="xdone">Done</button><p class="note" id="xmsg" role="status"></p></div></div></div>`, 'export');
    },
    import(msg) {
      open(`<div class="screen modal"><div class="panel wide"><h2>Import</h2><p class="note">Maps, settings and backups all open here. Files from the app work in a browser, and the other way round.</p><div class="row"><button class="btn go" data-do="ifile">Choose a file</button><button class="btn" data-do="idone">Back</button></div><label class="f">Or paste the text<textarea id="itext" rows="4" spellcheck="false"></textarea></label><div class="row"><button class="btn" data-do="ipaste">Read this text</button></div><p class="err" id="imsg" role="alert">${esc(typeof msg === 'string' ? msg : '')}</p></div></div>`, 'import');
    },
    incoming() {
      const { kind, data } = incoming, own = kind === 'map', B = kind === 'backup' && data;
      open(`<div class="screen modal"><div class="panel wide ${own ? 'brief' : ''}">${own ? canvas('prev', data) : ''}<div class="stack"><h2>${own ? esc(data.name) : B ? 'A backup' : 'Settings'}</h2>${own ? `<p class="goal">${about(data)}</p>${data.by ? `<p class="note">Made by ${esc(data.by)}</p>` : ''}` : B ? `<p>${Object.keys(B.progress.done).length} levels won and ${B.maps.length} ${B.maps.length === 1 ? 'map' : 'maps'}, with the settings.</p><p class="note">Medals and maps are added to the ones here. Settings are replaced.</p>` : '<p>This replaces your settings. Your progress stays as it is.</p>'}<div class="row"><button class="btn go" data-do="iok">${own ? 'Add to my maps' : B ? 'Bring it in' : 'Use these settings'}</button><button class="btn" data-do="import">Cancel</button></div></div></div></div>`, 'incoming'); if (own) draw('prev', data);
    },
  };
  const tell = t => { const m = $('xmsg'); if (m) m.textContent = t; }, cur = () => find(fresh.id), start = m => Editor.edit({ by: D.name, ...m });
  /** A name that is not taken: "Compass", then "Compass 2". */
  const spare = n => { const base = n.replace(/ \d+$/, '').slice(0, 27); let k = 1, s = base; while (D.maps.some(m => m.name === s)) s = base + ' ' + ++k; return s; };
  const acts = {
    workshop() { dropRoom(); show('workshop'); }, wnew() { show('wnew'); }, wseats(b) { seats = +b.v; show('wnew'); }, witem(b) { show('item', b.k); }, wplay() { customMatch('my:' + fresh.id); }, wedit() { Editor.edit(cur()); },
    wblank() { start({ name: spare('My map'), w: 1600, h: 900, sky: 0, suns: [], figs: [] }); }, wfrom(b) { const x = builtIn().find(v => v.id === b.k); start({ ...x.m, note: '', name: spare('My ' + x.name) }); },
    wcopy() { const y = { ...JSON.parse(JSON.stringify(cur())), id: Files.newId() }; y.name = spare(y.name); D.maps.push(y); Save.put(); show('item', y.id); note('This is the copy'); },
    wdel(b, el) { if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = 'Tap again to delete'; return; } D.maps.splice(D.maps.findIndex(x => x.id === fresh.id), 1); Save.put(); show('workshop'); },
    wexport() { const x = cur(); show('export', { kind: 'map', name: x.name, text: Files.pack('map', x), back: 'item' }); },
    xsave() { save(fresh.out.name, fresh.out.text).then(tell); }, xcopy() { copy(fresh.out.text).then(ok => tell(ok ? 'Copied' : 'This browser does not allow copying')); }, xshare() { Net.native().share(fresh.out.text); }, xdone() { if (fresh.back === 'item') show('item', fresh.id); else show('settings'); },
    export1() { show('export', { kind: 'settings', name: 'Helion', text: Files.pack('settings', D), back: 'settings' }); }, export2() { show('export', { kind: 'backup', name: 'Helion', text: everything(), back: 'settings' }); },
    import(b) { if (b.from) fresh = { ...(fresh || {}), home: b.from }; else if (screen === 'workshop') fresh = { home: 'workshop' }; show('import'); }, ifile() { pick(take); }, ipaste() { take($('itext').value); }, iok: accept, idone() { show((fresh && fresh.home) || 'workshop'); },
    cplay() { trial(playing, playingAs); }, edback() { leaveMatch(); playing = null; Editor.resume(); }, edleave() { Editor.leave(); },
    keepmap() { const c = lobbyView && lobbyView.set.custom; if (!c) return; try { keep(Files.map(c)); Save.put(); note('Added to your maps'); } catch (e) { } },
  };
  return { screens, acts, trial, take, get playing() { return playing; }, stop() { playing = null; } };
})();
