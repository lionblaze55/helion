# Building and testing

## The game

Python 3 is all you need.

```
python3 build.py             # writes dist/index.html
```

Open `dist/index.html` in a browser. Rooms and LAN games work from the file too.

## The Android app

Needs JDK 17 and the Android SDK (platform 35).

```
python3 build.py
cd android
./gradlew assembleDebug      # app/build/outputs/apk/debug/
```

The version comes from `VERSION` in `src/ui.js`. For signed builds see [Releasing](Releasing.md).

## Tests

These need only Node:

| | |
|---|---|
| `node test/sync.js` | four copies on a bad network stay identical |
| `node test/files.js` | imported files are checked |
| `node test/parts.js` | matches without constellations, paths or single powers, and what each power does |
| `node test/paths.js` | upgrades: every step of the four paths, and collapsing |
| `node test/fuzz.js [seed] [seconds]` | random and broken orders in every kind of match |
| `node test/balance.js` | bots play every versus map |
| `node test/skill.js` | better bots win more often |
| `node test/campaign.js [matches] [skill] [id]` | bots play every campaign level |
| `node test/voyage.js` | bots go on whole journeys |
| `node test/flock.js` | sending and turning around chosen birds |
| `node test/crowd.js` | 20,000 birds: speed, and copying the state |

These drive the built page in Chrome. They need `pip install playwright numpy pillow`:

| | |
|---|---|
| `python3 test/controls.py` | selecting, sending, turning birds around, menus, a whole level and part of a journey |
| `python3 test/touch.py` | the controls with real touches, powers and commands mixed |
| `python3 test/monkey.py [seed] [seconds]` | taps and drags all over the game at random, and says what broke |
| `python3 test/workshop.py` | the map editor, and files between the browser and the app |
| `python3 test/mirror.py` | random touches in the editor: mirrored pieces must stay alike |
| `python3 test/contrast.py` | flock colours against every backdrop |
| `python3 test/saves.py` | progress survives the browser being killed |
| `python3 test/pace.py` | frame pacing |
| `python3 test/idle.py` | nothing is drawn where nobody would see it, and a match is drawn in every frame |
| `python3 test/background.py` | out of sight, the game lets the phone sleep |
| `python3 test/flicker.py` | the picture stays steady while zooming, resizing and around menus |
| `python3 test/sunbuttons.py` | the round buttons at a sun keep off other suns, fit the screen and let drags through |
| `python3 test/powers.py` | each power switched off in a custom match, and the bar that is left |
| `python3 test/tutorial.py` | plays the whole tutorial by copying what its hand shows. Takes about five minutes |
| `python3 test/lan.py` | LAN play, against the app's server |
| `python3 test/online.py` | four browsers in a room. Also needs `npm i peer`, with `PEER_DIR` pointing at that folder |

The app's own tests are run by `./gradlew testDebugUnitTest`.

GitHub runs the Node tests and builds the app on every push.
