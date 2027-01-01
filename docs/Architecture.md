# Architecture

Helion is one web page. `build.py` packs the JavaScript, styles, fonts and music into a single `index.html`, and the Android app is
a full-screen WebView around that same file. There is no framework and no bundler: the files in `src/` are joined in order and share
one scope.

## The files

| File | What it does |
|---|---|
| `src/sim.js` | The rules. All balance numbers are in `RULES` at the top |
| `src/maps.js` | Built-in versus maps, random maps, and the map format |
| `src/campaign.js` | The 48 campaign levels |
| `src/voyage.js` | Migration: stops, rivals and boons |
| `src/bots.js` | Computer players |
| `src/files.js` | Reads, checks and writes exported files |
| `src/net.js` | Room codes and LAN connections |
| `src/match.js` | Runs a match, keeps devices in step, and the lobby |
| `src/snd.js` | Plays the music and makes the sound effects |
| `src/skies.js` | The nine backdrops |
| `src/gfx.js` | Drawing, in WebGL 2 |
| `src/workshop.js` | Your own maps: library, import and export |
| `src/editor.js` | The map editor |
| `src/updates.js` | The update popup (Android only) |
| `src/tutorial.js` | The five lessons: their maps, steps, and the hand that shows each move |
| `src/ui.js` | Menus, controls, the in-match display and saving |
| `tools/music.py` | Composes the soundtrack into `audio/` |
| `android/` | The app |

`FILES` in `build.py` is the order they are joined in. A file can use what is defined before it straight away, and what comes later once
the game is running.

## A match

`Sim` holds the whole state of a match and moves it forward one tick at a time, 30 ticks a second. It knows nothing about drawing, sound or
the network. It takes orders such as `[0, 'go', [2, 5], 7, 0.5]` (player 0 sends half the birds of suns 2 and 5 to sun 7) and leaves a list
of what happened in `sim.ev`.

Every bird has a number, `sim.id`, that it keeps for life. The controls send `[0, 'move', birds, 7]`, where `birds` is a list of those numbers
packed into a short string by `Sim.pack`. Bots use `'go'`, which works on whole suns.

`Match` feeds it. `ui.js` turns touches into orders and events into sounds and messages. `gfx.js` reads the sim every frame and draws it,
smoothing between ticks. It never changes it.

## Multiplayer

Every device runs its own copy of the same sim, and only orders are sent around. The host collects everyone's orders into turns of three
ticks and sends each turn out.

That only works if every copy gets exactly the same result, so `sim.js` has rules of its own:

- only `+ - * /`, `Math.sqrt`, `floor`, `abs`, `min`, `max` and `imul`. `Math.sin` and friends differ slightly between browsers, so use `dsin` and `dcos`
- randomness only through `this.rnd()`
- no dates, no `Math.random`, nothing read from outside

Every 20 turns the host adds a checksum. A device that disagrees asks for a full copy and carries on from there. `test/sync.js` plays four copies
over a bad network and checks that they stay identical.

If you change the rules or a message, raise `VERSION` in `net.js`, so different versions refuse each other instead of drifting apart.

**Rooms** use WebRTC through PeerJS. The public server at 0.peerjs.com introduces the players. To use your own, set
`window.HELION_PEER = { host, port, path, secure }` before the game script.

**LAN** uses `LanServer.kt` in the app: a small web server on port 8787 that serves the game itself and a WebSocket. `Beacon.kt` announces it on
UDP port 8788.

## Drawing

Each frame goes from back to front: the painted sky (once per match, into a texture), glowing dust that birds leave behind, map
furniture, suns, birds, effects, then bloom. Birds and shapes are drawn as instances, one draw call per kind.

Dust, haze and glow are blurs, so on a fast screen they are only made 60 times a second, taking turns (`takeTurns`). Suns' light and the rays
of a capture are drawn into the haze, at a quarter of the size. The loops over birds and sparks write straight into the buffers and make no objects.

`RUNGS` and `pace` keep it smooth. If a device cannot keep up, the resolution drops step by step, and climbs again when there is room. The few longest frames of every measurement are ignored, so one hitch changes nothing. If even the lightest picture is too slow, every second refresh is drawn, and the full rate is tried again later. In the app, `Native.rate()` tells whether Android has slowed the screen itself; then the picture is left alone.

Drawing takes nearly all the power, so `restFor` in `src/ui.js` decides how often it is worth it. Out of sight the sound sleeps, the search for LAN
games stops, and the app stops the whole page (`onStop` in `MainActivity.kt`) unless `Native.inRoom` says others need it. A forgotten room closes after
five minutes.

The app must not declare `appCategory="game"`: from Android 15 on, that can hold it at 60 frames a second.

## Saving

Everything is one JSON object, `Save.d`. Browsers can hold back writes to `localStorage` for a while, so each save also goes to IndexedDB, or in the
app to its own preferences, which write at once. A counter tells which copy is newest.

## The Android app

| File | What it does |
|---|---|
| `MainActivity.kt` | Shows the page, and everything it can call as `window.Native`: LAN, files, clipboard, updates |
| `LanServer.kt`, `Beacon.kt` | Hosting and finding LAN games |
| `AppUpdater.kt` | Finds, downloads and installs releases |

Kotlin answers through one function in the page, `HELION_native(what, id, data)`. Other files listen with `Net.on(what, fn)`.
The app uses no libraries, not even AndroidX.
