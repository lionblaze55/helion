/* workshop.js - your own maps and scenarios: the library, playing them, and getting them in and out.
 *
 * Maps and scenarios live in the save (Save.d.maps, Save.d.scenarios), each with an id. Editing is
 * in editor.js, checking what comes in is in files.js. The same files work in the browser and the app:
 * only the way a file is saved and picked differs, see save() and pick().
 */
const Workshop = (() => {
  const lib = kind => D[kind + 's'], find = (kind, id) => lib(kind).find(x => x.id === id), WORD = { map: 'map', scenario: 'scenario' };
  let tab = 'maps', playing = null, incoming = null, fresh = null;     // playing: { kind, item, trying }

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
  const same = (kind, a, b) => Files.pack(kind, a) === Files.pack(kind, b);
  /** Add to the library unless an identical one is there. Returns the item. */
  function keep(kind, item) { const L = lib(kind), old = L.find(x => same(kind, x, item)); if (old) return old; const x = { ...item, id: item.id && !find(kind, item.id) ? item.id : Files.newId() }; L.push(x); if (L.length > Files.LIMIT.items) L.shift(); return x; }
  function accept() {
    const { kind, data } = incoming; incoming = null;
    if (kind === 'map' || kind === 'scenario') { const x = keep(kind, data); Save.put(); tab = kind + 's'; return show('item', { kind, id: x.id }); }
    Object.assign(D, kind === 'settings' ? data : data.settings);
    if (kind === 'backup') {   // progress is added to what is here, never taken away
      const p = data.progress; for (const k in p.done) D.done[k] = (D.done[k] || 0) | p.done[k]; D.bonus = Math.max(D.bonus, p.bonus); D.best = Math.max(D.best, p.best); if (p.run && (!D.run || p.run.won > D.run.won)) D.run = p.run;
      for (const m of data.maps) keep('map', m); for (const s of data.scenarios) { const x = keep('scenario', s); if (s.got) x.got = (x.got || 0) | s.got; }
    }
    if (Save.medals() < MEDAL_NEED[D.wing]) D.wing = 0; Save.put(); applySettings(); show('settings'); note(kind === 'backup' ? 'Everything is back' : 'Settings loaded');
  }
  const everything = () => Files.pack('backup', { settings: D, progress: D, maps: D.maps, scenarios: D.scenarios });

  // ---- playing ----------------------------------------------------------------------------
  function play(kind, item, trying) {
    dropRoom(); voyage = null; const x = JSON.parse(JSON.stringify(item)), m = kind === 'map' ? Files.map(x) : Files.scenario(x).map; let slots, cfg = { seed: newSeed(), mode: 'conquest' };
    if (kind === 'map') slots = Array.from({ length: Files.players(m) }, (_, i) => i ? { bot: true, level: 1, team: i } : { team: 0 });
    else { const s = Files.scenario(x); slots = [{ team: 0 }, ...s.bots.map(b => ({ bot: true, level: b.level, team: b.team }))]; if (m.waves) slots.push({ wild: true, team: [1, 2, 3].find(t => !s.bots.some(b => b.team === t)) }); cfg = { ...cfg, goal: s.goal, script: s.script.length ? s.script : null, cap: s.cap }; }
    begin({ role: 'solo', me: 0, slots: dress(slots), map: m, cfg, speed: D.speed, sky: m.sky }); playing = { kind, item: x, trying }; hud();
  }
  const asLevel = s => ({ goal: s.goal, bots: s.bots, teams: new Set(s.bots.map(b => b.team)).size < s.bots.length || null, map: s.map });
  const about = (kind, x) => kind === 'map' ? `Up to ${Files.players(x)} players` : Campaign.goalText(asLevel(x));
  /** The match ended: remember the medals of a scenario. */
  function won(sec, clean) { if (!playing || playing.kind !== 'scenario' || playing.trying) return 0; const got = 1 | (sec <= playing.item.par ? 2 : 0) | (clean ? 4 : 0), x = find('scenario', playing.item.id); if (x) { x.got = (x.got || 0) | got; Save.put(); } return got; }

  // ---- screens --------------------------------------------------------------------------------
  const colours = n => [D.color, ...[2, 1, 3, 4, 0, 5].filter(c => c !== D.color)].slice(0, n).map(c => Gfx.HEX[c]);
  const mapOf = (kind, x) => kind === 'map' ? x : x.map;
  function draw(id, kind, x) { const m = mapOf(kind, x); preview($(id), m, colours(4), kind === 'scenario' ? x.goal : null); }
  const screens = {
    workshop(to) {
      if (match) leaveMatch(); playing = null; if (!demo) startDemo(); if (to) tab = to; const kind = tab.slice(0, -1), L = [...lib(kind)].reverse();
      open(`<div class="screen solid"><div class="wrap">${bar('Workshop')}<div class="row top"><div class="seg"><button data-do="wtab" data-v="maps" aria-pressed="${tab === 'maps'}">Maps</button><button data-do="wtab" data-v="scenarios" aria-pressed="${tab === 'scenarios'}">Scenarios</button></div><button class="btn go" data-do="wnew">New ${WORD[kind]}</button><button class="btn" data-do="import">Import</button></div>
      <p class="note lead2">${kind === 'map' ? 'Maps are for matches against bots or friends. Yours can be picked in Custom match and Multiplayer too.' : 'Scenarios are single levels with their own goal, rivals and events.'}</p>
      ${L.length ? `<div class="cards lib">${L.map((x, i) => `<button class="card" data-do="witem" data-k="${x.id}"><canvas class="prev" id="w${i}" style="background-image:url(${Gfx.thumb(mapOf(kind, x).sky || 0)})"></canvas><b>${esc(x.name)}</b><span>${esc(about(kind, x))}</span>${x.got ? `<em>${[1, 2, 4].filter(b => x.got & b).length} of 3 medals</em>` : ''}</button>`).join('')}</div>` : `<p class="note">Nothing here yet. Start a new one, or import one from a friend.</p>`}</div></div>`, 'workshop');
      L.forEach((x, i) => draw('w' + i, kind, x));
    },
    item({ kind, id }) {
      const x = find(kind, id); if (!x) return screens.workshop(); const m = mapOf(kind, x), sc = kind === 'scenario', ready = sc ? m.suns.some(s => s.o === 0) : Files.players(m) > 1; fresh = { kind, id };
      open(`<div class="screen modal"><div class="panel wide brief"><canvas class="prev" id="prev" style="background-image:url(${Gfx.thumb(m.sky || 0)})"></canvas><div class="stack"><h2>${esc(x.name)}</h2><p class="goal">${esc(about(kind, x))}</p>${sc && x.brief ? `<p>${esc(x.brief)}</p>` : ''}${x.by ? `<p class="note">Made by ${esc(x.by)}</p>` : ''}${sc ? medalList(x.got || 0, x.par) : ''}
      <div class="row"><button class="btn go" data-do="wplay" ${ready ? '' : 'disabled'}>Play</button><button class="btn" data-do="wedit">Edit</button><button class="btn" data-do="wexport">Export</button></div><div class="row"><button class="btn small" data-do="wcopy">Duplicate</button><button class="btn small" data-do="wdel">Delete</button><button class="btn small" data-do="workshop">Back</button></div></div></div></div>`, 'item'); draw('prev', kind, x);
    },
    wnew() {
      const kind = tab.slice(0, -1), vs = Maps.VERSUS.filter(v => v.id !== 'random');
      open(`<div class="screen solid"><div class="wrap">${bar('New ' + WORD[kind], 'workshop')}<div class="stack from"><button class="btn go" data-do="wblank">Start with an empty sky</button><p class="note">Or start from something that exists. The original stays as it is.</p>
      <form class="row" data-from="mine"><select aria-label="One of your maps">${D.maps.map(m => opt(m.id, m.name)).join('') || '<option value="">You have no maps yet</option>'}</select><button class="btn" ${D.maps.length ? '' : 'disabled'}>Use my map</button></form>
      <form class="row" data-from="versus"><select aria-label="A versus map">${vs.map(v => opt(v.id, v.name)).join('')}</select><select aria-label="Players">${[2, 3, 4].map(n => opt(n, n + ' players', 4)).join('')}</select><button class="btn">Use this map</button></form>
      <form class="row" data-from="level"><select aria-label="A campaign level">${Campaign.CHAPTERS.map(c => `<optgroup label="${c.name}">${c.levels.map(l => opt(l.id, l.name)).join('')}</optgroup>`).join('')}</select><button class="btn">Use this level</button></form></div></div></div>`, 'wnew');
    },
    export({ kind, name, text, back }) {
      fresh = { ...(fresh || {}), out: { name: Files.fileName(kind, name), text }, back }; const N = Net.native();
      open(`<div class="screen modal"><div class="panel"><h2>Export</h2><p class="note">${{ map: 'Anyone with Helion can import this map, on a phone or in a browser.', scenario: 'Anyone with Helion can import this scenario, on a phone or in a browser.', settings: 'Your name, colour, sound, graphics and control settings.', backup: 'Your settings, medals, journey, maps and scenarios. Import it on another device to carry on there.' }[kind]}</p><div class="stack"><button class="btn go" data-do="xsave">Save a file</button><button class="btn" data-do="xcopy">Copy as text</button>${N && N.share && text.length < 90000 ? '<button class="btn" data-do="xshare">Share</button>' : ''}<button class="btn" data-do="xdone">Done</button><p class="note" id="xmsg" role="status"></p></div></div></div>`, 'export');
    },
    import(msg) {
      open(`<div class="screen modal"><div class="panel wide"><h2>Import</h2><p class="note">Maps, scenarios, settings and backups all open here. Files from the app work in a browser, and the other way round.</p><div class="row"><button class="btn go" data-do="ifile">Choose a file</button><button class="btn" data-do="idone">Back</button></div><label class="f">Or paste the text<textarea id="itext" rows="4" spellcheck="false"></textarea></label><div class="row"><button class="btn" data-do="ipaste">Read this text</button></div><p class="err" id="imsg" role="alert">${esc(typeof msg === 'string' ? msg : '')}</p></div></div>`, 'import');
    },
    incoming() {
      const { kind, data } = incoming, own = kind === 'map' || kind === 'scenario', B = kind === 'backup' && data;
      open(`<div class="screen modal"><div class="panel wide ${own ? 'brief' : ''}">${own ? `<canvas class="prev" id="prev" style="background-image:url(${Gfx.thumb(mapOf(kind, data).sky || 0)})"></canvas>` : ''}<div class="stack"><h2>${own ? esc(data.name) : kind === 'backup' ? 'A backup' : 'Settings'}</h2>${own ? `<p class="goal">${esc(about(kind, data))}</p>${data.brief ? `<p>${esc(data.brief)}</p>` : ''}${data.by ? `<p class="note">Made by ${esc(data.by)}</p>` : ''}` : B ? `<p>${Object.keys(B.progress.done).length} levels won, ${B.maps.length} ${B.maps.length === 1 ? 'map' : 'maps'} and ${B.scenarios.length} ${B.scenarios.length === 1 ? 'scenario' : 'scenarios'}, with the settings.</p><p class="note">Medals and maps are added to the ones here. Settings are replaced.</p>` : '<p>This replaces your settings. Your progress stays as it is.</p>'}<div class="row"><button class="btn go" data-do="iok">${own ? 'Add to my ' + kind + 's' : B ? 'Bring it in' : 'Use these settings'}</button><button class="btn" data-do="import">Cancel</button></div></div></div></div>`, 'incoming'); if (own) draw('prev', kind, data);
    },
  };
  const tell = t => { const m = $('xmsg'); if (m) m.textContent = t; };
  const cur = () => find(fresh.kind, fresh.id);
  const acts = {
    workshop() { dropRoom(); show('workshop'); }, wtab(b) { show('workshop', b.v); }, wnew() { show('wnew'); }, witem(b) { show('item', { kind: tab.slice(0, -1), id: b.k }); }, wplay() { play(fresh.kind, cur()); }, wedit() { Editor.edit(fresh.kind, cur()); },
    wcopy() { const { id, got, ...x } = JSON.parse(JSON.stringify(cur())); x.name = (x.name.slice(0, 27) + ' copy'); const y = { ...x, id: Files.newId() }; lib(fresh.kind).push(y); Save.put(); show('item', { kind: fresh.kind, id: y.id }); },
    wdel(b, el) { if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = 'Tap again to delete'; return; } const L = lib(fresh.kind); L.splice(L.findIndex(x => x.id === fresh.id), 1); Save.put(); show('workshop'); },
    wexport() { const x = cur(); show('export', { kind: fresh.kind, name: x.name, text: Files.pack(fresh.kind, x), back: 'item' }); }, wblank() { start({ name: '', w: 1600, h: 900, sky: 0, suns: [], figs: [] }); },
    xsave() { save(fresh.out.name, fresh.out.text).then(tell); }, xcopy() { copy(fresh.out.text).then(ok => tell(ok ? 'Copied' : 'This browser does not allow copying')); }, xshare() { Net.native().share(fresh.out.text); }, xdone() { if (fresh.back === 'item') show('item', fresh); else show('settings'); },
    export1() { show('export', { kind: 'settings', name: 'Helion', text: Files.pack('settings', D), back: 'settings' }); }, export2() { show('export', { kind: 'backup', name: 'Helion', text: everything(), back: 'settings' }); },
    import(b) { if (b.from) fresh = { ...(fresh || {}), home: b.from }; else if (screen === 'workshop') fresh = { home: 'workshop' }; show('import'); }, ifile() { pick(take); }, ipaste() { take($('itext').value); }, iok: accept, idone() { show((fresh && fresh.home) || 'workshop'); },
    cplay() { play(playing.kind, playing.item, playing.trying); }, edback() { leaveMatch(); playing = null; Editor.resume(); }, edleave() { Editor.leave(); },
    keepmap() { const c = lobbyView && lobbyView.set.custom; if (!c) return; try { keep('map', Files.map(c)); Save.put(); note('Added to your maps'); } catch (e) { } },
  };
  /** Open the editor on a copy of something. */
  function start(m, extra) {
    const kind = tab.slice(0, -1), n = lib(kind).length + 1, clean = Files.map({ ...m, name: m.name || (kind === 'map' ? 'My map ' : 'My scenario ') + n }); if (kind === 'map') { delete clean.waves; return Editor.edit('map', clean); }
    Editor.edit('scenario', { name: clean.name, by: D.name, brief: '', par: 300, bots: Array.from({ length: Math.max(0, Files.players(clean) - 1) }, (_, i) => ({ level: 1, team: i + 1 })), map: clean, script: [], ...(extra || {}) });
  }
  function from(form) {
    const v = [...form.querySelectorAll('select')].map(s => s.value), k = form.dataset.from; if (k === 'mine') { const m = find('map', v[0]); if (m) { const { id, ...x } = m; start({ ...x, name: m.name.slice(0, 27) + ' copy' }); } }
    if (k === 'versus') start({ ...Maps.make(v[0], +v[1], 1), sky: Maps.skyOf(v[0], 1), name: '' }); if (k === 'level') { const l = LEVELS.find(q => q.id === v[0]); start({ ...l.map, sky: l.sky, name: '' }, { goal: l.goal, brief: l.tip, par: l.par, bots: l.bots.map((b, i) => ({ level: b, team: l.teams ? l.teams[i + 1] : i + 1 })) }); }
  }
  return { screens, acts, play, won, from, asLevel, about, take, get playing() { return playing; }, stop() { playing = null; } };
})();
