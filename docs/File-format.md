# File format

Everything Helion exports is JSON in the same wrapper:

```json
{ "helion": "map", "v": 1, "data": { } }
```

`helion` is `map`, `scenario`, `settings` or `backup`. `src/files.js` checks every field on the way in, keeps numbers within limits and drops anything it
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
| `waves` | wild flocks: `{first, every, n, add, from: [[x, y]], all, tough, last, max}` |
| `still` | `true`: suns do not hatch |
| `fog` | `true`: rivals are hidden until you are close |

A sun:

| Field | |
|---|---|
| `x`, `y`, `z` | place and size, 1 to 3 |
| `o`, `n`, `l` | player (from 0), birds at the start, level |
| `a` | 1 Brood, 2 Ward, 3 Gale, 4 Anvil |
| `orb` | `{x, y, r, a, w}`: circles a point at distance `r`, from angle `a`, at `w` turns a second |
| `tide` | `{p, o}`: awake for half of every `p` beats, `o` beats in at the start |
| `storm` | a storm star, with this many beats between rings. `off` and `reach` set the first ring and how far they go |
| `titan` | a titan with this much health. `pulse` gives it rings |

## Scenario

```json
{
  "name": "Hold the ford", "by": "Ada", "brief": "Help is a minute away.", "par": 180, "cap": 2500,
  "goal": { "k": "hold", "suns": [0], "beats": 150 },
  "bots": [{ "level": 2, "team": 1 }],
  "map": { },
  "script": [
    { "when": { "k": "beat", "n": 75 }, "do": { "k": "flock", "p": 0, "n": 60, "x": -40, "y": 450 } }
  ]
}
```

`par` is in seconds. `level` is 0 Easy to 3 Master. Team 0 is yours. You are player 0 and the bots follow.

| Goal | |
|---|---|
| `null` | beat every rival |
| `{k: "take", suns}` | own all of them |
| `{k: "hold", suns, beats}` | keep them until time is up |
| `{k: "survive", beats}` | still have a sun by then |
| `{k: "light", beats}` | light everything by then |
| `{k: "comets", n}` | be first to catch `n` |

| `when` | | `do` | |
|---|---|---|---|
| `{k: "beat", n}` | at that beat, and again every `every` beats if the event has it | `{k: "say", text}` | show a message |
| `{k: "own", sun}` | you hold it | `{k: "flock", p, n, x, y}` | birds arrive |
| `{k: "lost", sun}` | you had it, and lost it | `{k: "sun", sun, p, l}` | it goes to player `p`, or out with -1 |
| `{k: "suns", n}` | you hold that many | `{k: "charge", p, n}` | change power charge |
| `{k: "birds", n}` | you have that many | `{k: "win"}` | |
| `{k: "out", p}` | that rival is beaten | `{k: "lose"}` | |

## Settings and backup

`settings` holds the options from the Settings screen. A `backup` is `{settings, progress, maps, scenarios}`. The secret a device uses to get back into a
match is never exported.
