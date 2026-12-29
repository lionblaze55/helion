/* updates.js - the update popup and check, for the Android app. A web page is always up to date, so in a
 * browser `available` is false and none of this shows.
 *
 * The work happens in Kotlin (AppUpdater.kt), reached through window.Native: updateCheck(manual) asks
 * GitHub for a newer release, updateGet() downloads what was found and hands it to Android's installer.
 * Kotlin answers with 'upd' messages, handled at the bottom.
 */
const Updates = (() => {
  const GAP = 6 * 3600e3, N = () => Net.native();            // at most one automatic check every six hours
  let found = null, asked = 0;
  const available = () => !!(N() && N().updateCheck);
  /** When the game opens, unless that is turned off in Settings. */
  function auto() { if (available() && D.updates && Date.now() - (D.checked || 0) > GAP) N().updateCheck(false); }
  function check() { if (!available()) return; asked = Date.now(); note('Checking for updates'); N().updateCheck(true); }
  /** Show a release that was found, once nobody is in the middle of a match. */
  function offer() { if (found && !match && screen === 'home') popup(); }
  function popup() {
    const r = found; found = null; const mb = r.size ? `, ${(r.size / 1048576).toFixed(1)} MB` : '';
    open(`<div class="screen modal"><div class="panel wide"><h2>Update available</h2><p class="note">Helion ${esc(r.version)}${mb}. You have ${esc(VERSION)}.</p><div class="notes">${esc(r.notes || 'No notes for this version.')}</div><p id="ustatus" role="status"></p><div class="row"><button class="btn go" data-do="updget" id="uget">Update</button><button class="btn" data-do="home">Later</button><button class="btn small" data-do="updnever">Don't show again</button></div></div></div>`, 'update');
  }
  const say = t => { const e = $('ustatus'); if (e) e.textContent = t; };
  Net.on('upd', (what, data) => {
    let d = {}; try { d = JSON.parse(data || '{}'); } catch (e) { }
    if (what === 'found' || what === 'none') { D.checked = Date.now(); Save.put(); }
    if (what === 'found') { found = d; if (asked && screen === 'settings') popup(); else offer(); } else if (what === 'none') { if (d.manual) note('You have the latest version'); } else if (what === 'failed') { if (d.manual) note('Could not reach GitHub'); }
    else if (what === 'progress') say('Downloading, ' + d.percent + '%'); else if (what === 'installing') say('Android will ask you to confirm.'); else if (what === 'error') { say(d.why || 'The download did not work. Try again later.'); const b = $('uget'); if (b) b.disabled = false; }
    asked = 0;
  });
  const acts = { updget(b, el) { el.disabled = true; say('Downloading'); N().updateGet(); }, updnever() { D.updates = false; Save.put(); show('home'); note('You can turn this back on in Settings'); }, updcheck: check, updauto(b) { D.updates = !!b.v; Save.put(); press2(b); } };
  return { available, auto, offer, acts };
})();
