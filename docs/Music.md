# Music

The soundtrack is written and rendered by `tools/music.py`. There are no samples and no recordings: strings, choir, brass, piano and drums are
all built from basic waves and a long artificial hall.

```
pip install numpy scipy      # and ffmpeg
python3 tools/music.py            # everything, about two minutes
python3 tools/music.py longdark   # one piece
python3 build.py
```

## The pieces

| Piece | Where |
|---|---|
| Drift | menus |
| The long dark | Far spiral, Veil |
| Ringfall | Cinder clouds, Ringed giant, Great wheel |
| Far shore | Star river, Pale moons |
| Black sun | Eclipse, Broken moon |

Each match piece is two recordings of the same length. The calm one always plays. The battle one has the pulse, drums and brass, and the game brings it in as the
fighting gets heavier, from a distant rumble to full. After three rounds the next piece takes over in a quiet moment.

A loop is 20 bars at 75 beats a minute, 64 seconds, the same tempo as a match at normal speed. Everything that rings past the end wraps around to the start, so the
loop has no seam.

## Changing one

The notes are in `PIECES`: ten chords of two bars, a melody, piano notes, a 16-step pattern for the pulse, drum hits and brass notes, as MIDI
numbers. Render it and listen to the files in `audio/`.

The script also writes `audio/chords.json`. Sound effects are made while you play, and take their pitch from the chord the music is on, so
they always fit.

To add a piece, add it to `PIECES` in `tools/music.py`, and to `PIECES` and `FOR_SKY` in `src/snd.js`.
