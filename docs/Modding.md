# Changing the game

After a change, run `python3 build.py` and reload `dist/index.html`. In the browser console, `HELION` gives you the running match, the renderer
and most of the rest, for example `HELION.match.sim.suns`.

## Balance

Numbers are in `RULES` at the top of `src/sim.js`: speeds, costs, health, hatching, powers. Then check:

```
node test/balance.js     # are the sides even, do matches end
node test/campaign.js    # can the levels still be won, and how fast
```

Rules have to give the same result on every device. Read [Multiplayer](Architecture.md#multiplayer) before changing more than numbers.

## Versus maps

Add an entry to `VERSUS` in `src/maps.js`. `build` repeats one player's slice of sky for everyone, so you only place suns once:

```js
{ id: 'example', sky: 2, name: 'Example', note: 'One line about it', make: n => build(n, 'Example',
  // [across the slice -1..1, distance from the middle, size, tag, extras]. Tag 'h' joins the player's own constellation, 'm' a shared one
  [[0, 1, 3, 'h', home], [-.5, 1, 1, 'h'], [.5, 1, 1, 'h'], [0, .5, 2, 'm']],
  [{ z: 3, tag: 1 }]) },     // suns in the middle
```

You can also make one in the [map editor](Map-editor.md), export it, and return its `data` from `make`.

## Campaign levels

`src/campaign.js` explains the shorthand at the top. Medals are saved under a level's id, so never change an id once it has been released.

## Backdrops

They are in `src/skies.js`: a palette and name in `LIST`, and a branch in the shader. Three things hold for all of them: calm and dark in the
middle, no thin lines, and nothing brighter than the cap at the end of the shader. `python3 test/contrast.py` measures whether all six flock
colours stand out.

## Menus and buttons

`src/style.css` starts with the colours, text sizes and corners that everything uses, and a list of the parts every screen is built from. Use
those before adding a new look: gold means on or chosen, red means it can't be undone, pills are for tapping and cards hold things. In
`src/ui.js`, `bar` makes the top of a screen, `line` and `field` make one line of a list, `choose` one of a few and `flip` a switch.

## Bots

`LEVELS` in `src/bots.js` sets how each skill behaves: how often it thinks, how sure it wants to be before attacking, how much it keeps at home,
and whether it uses powers.

## Boons

`BOONS` in `src/voyage.js`. `x` multiplies a value in `PLAIN` (in `sim.js`) and `a` adds to it. A new kind of bonus needs a new entry in `PLAIN` and a
place in the sim that uses it.

## Something new on the map

Take gates as an example. They are in the sim (`_route` and `_move`), the renderer ("map furniture" in `draw`), the small map pictures
(`preview` in `ui.js`), the file check (`map` in `files.js`) and the editor (`TOOLS`, `getP`, `setP` and `selPanel`). A new thing needs a place in each.
If it is not in `files.js`, it gets lost on export.

## Forks

Change `REPO` in `AppUpdater.kt`, or the app will offer the original's updates. Change `applicationId` in `android/app/build.gradle.kts` too, so
both can be installed.
