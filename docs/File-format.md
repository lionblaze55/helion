# File format

Everything Helion exports is JSON in the same wrapper:

```json
{ "helion": "map", "v": 1, "data": { } }
```

`helion` is `map`, `settings` or `backup`. `src/files.js` checks every field on the way in, keeps numbers within limits and drops anything it
does not know, so files from strangers are safe to open. It is also the full list of what is allowed.

Places are in map units, with 0, 0 at the top left. A normal map is 1600 by 900. Times are in beats, 0.8 seconds each.

## Map

```json
{
  "name": "Two doors down", "by": "Ada", "w": 1600, "h": 900, "sky": 2,
  "suns": [
    { "x": 200, "y": 450, "z": 3, "o": 0, "n": 24 },
    { "x": 1400, "y": 450, "z": 3, "o": 1, "n": 24 },
    { "x": 800, "y": 450, "z": 2, "a": 1 }
  ],
  "figs": [{ "n": "The Bridge", "s": [0, 2, 1] }],
  "gates": [[400, 150, 1200, 750]]
}
```

| Field | |
|---|---|
| `sky` | backdrop, 0 to 8 |
| `suns` | see below |
| `figs` | constellations: a name and the suns in it, counted from 0 |
| `gates` | `[x1, y1, x2, y2]` |
| `wells` | `{x, y}` |
| `currents` | `{x1, y1, x2, y2, w}`, `w` is half the width |
| `comets` | `{x1, y1, x2, y2, first, every, last, bow}`: when it first comes, how often, how long it takes to cross, how much it curves |
| `reefs` | `{x1, y1, x2, y2, loss, gaps}` or a ring, `{x, y, r, loss, gaps}`. `loss` is 0 to 1, a gap is `[x, y, size]` |

A sun:

| Field | |
|---|---|
| `x`, `y`, `z` | place and size, 1 to 3 |
| `o`, `n`, `l` | player (from 0), birds at the start, level. Every bird in a map file, here and in `need` and `titan`, stands for two in a match |
| `a` | the path it starts on: 1 Brood, 2 Ward, 3 Gale, 4 Anvil |
| `u` | how many steps of that path it already has, 1 to its size |
| `orb` | `{x, y, r, a, w}`: circles a point at distance `r`, from angle `a`, at `w` turns a second |
| `tide` | `{p, o}`: awake for half of every `p` beats, `o` beats in at the start |
| `storm` | a storm star, with this many beats between rings. `off` and `reach` set the first ring and how far they go |
| `titan` | a titan with this much health. `need` is the birds it takes to light while nobody holds it, `pulse` the beats between its rings and `reach` how far they go |

Player numbers can be any of 0 to 3 with gaps between them. They are dealt out to the seats in order when a match starts.

Campaign levels use a few more fields, listed at the top of `src/maps.js`. They are dropped when a file is opened.

## Settings and backup

`settings` holds the options from the Settings screen. A `backup` is `{settings, progress, maps}`. The secret a device uses to get back into a
match is never exported.
