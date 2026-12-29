#!/usr/bin/env python3
"""Composes and renders Helion's soundtrack into audio/*.mp3.

    pip install numpy scipy
    python3 tools/music.py            # all pieces (about two minutes)
    python3 tools/music.py longdark   # just one

Everything is written out below as notes and made from scratch: no samples, no recordings.

Each match piece is two recordings of the same length that play together. "calm" is always there:
drones, strings, choir and a lonely tune. "battle" has the pulse, drums and brass, and the game
turns it up as the fighting gets heavier (see src/snd.js).

A loop is 20 bars of 4 beats at 75 beats a minute, 64 seconds, so the music runs at the same tempo
as a match. Notes and echoes that run past the end wrap around to the start, which makes the loop
seamless. MP3 adds a little silence at the front, so a second of the loop is repeated on either
side and the game plays the middle.
"""
import json, pathlib, subprocess, sys, tempfile
import numpy as np
from scipy.io import wavfile

SR, BPM, BARS, PAD = 32000, 75, 20, 1.0
BEAT = 60 / BPM; N = int(round(BARS * 4 * BEAT * SR)); OUT = pathlib.Path(__file__).resolve().parent.parent / 'audio'
rng = np.random.default_rng(7)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
at = lambda beat: int(round(beat * BEAT * SR))

# ---- building blocks ---------------------------------------------------------------------------
def saw(f, n, ph=0.):
    """A band-limited sawtooth. f: a number or one value per sample."""
    dt = np.broadcast_to(np.asarray(f, float) / SR, n); p = (ph + np.cumsum(dt)) % 1; y = 2 * p - 1
    a = p < dt; t = p[a] / dt[a]; y[a] -= 2 * t - t * t - 1
    b = p > 1 - dt; t = (p[b] - 1) / dt[b]; y[b] -= t * t + 2 * t + 1
    return y
def sine(f, n, ph=0.): return np.sin(2 * np.pi * (ph + np.cumsum(np.broadcast_to(np.asarray(f, float) / SR, n))))
def swell(n, a, r, shape=2.):
    """Rises for a seconds, holds, falls for r seconds."""
    t = np.arange(n) / SR; T = n / SR; e = np.minimum(1, t / max(a, 1e-3)); e = e * e * (3 - 2 * e); d = np.clip((T - t) / max(r, 1e-3), 0, 1); return e * d ** shape
def put(bus, start, x, pan=0., g=1.):
    """Add mono or stereo sound at a sample, wrapping around the end of the loop."""
    if x.ndim == 1: x = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)]) * 1.414
    i = start % N; x = x * g
    while x.shape[1]: k = min(N - i, x.shape[1]); bus[:, i:i + k] += x[:, :k]; x = x[:, k:]; i = 0
def bus(): return np.zeros((2, N))
F = np.fft.rfftfreq(N, 1 / SR)
def shape(x, curve): return np.fft.irfft(np.fft.rfft(x, axis=-1) * curve, N, axis=-1)      # filters wrap around too
def low(fc, order=2): return 1 / np.sqrt(1 + (F / fc) ** (2 * order))
def high(fc, order=2): return 1 / np.sqrt(1 + (fc / np.maximum(F, 1e-3)) ** (2 * order))
def peak(fc, q, g): return 1 + (g - 1) / (1 + ((F / fc - fc / np.maximum(F, 1e-3)) * q) ** 2)
def vowel(*fm): return sum(g / (1 + ((F - f) / w) ** 2) for f, w, g in fm)

def hall(seconds, dark, pre=.045):
    """The answer of an enormous dark room: noise that dies away, highs first."""
    n = min(N, int(seconds * 1.25 * SR)); t = np.arange(n) / SR; out = np.zeros((2, N)); f = np.fft.rfftfreq(n, 1 / SR)
    for c in range(2):
        for lo, hi, T in ((25, 180, seconds * .9), (180, 700, seconds), (700, 2200, seconds * .62), (2200, 6000, seconds * .62 * dark), (6000, 14000, seconds * .3 * dark)):
            w = np.fft.irfft(np.fft.rfft(rng.standard_normal(n)) * ((f >= lo) & (f < hi)), n); out[c, :n] += w * np.exp(-6.9 * t / T)
        out[c, :n] *= np.minimum(1, t / .09)
    out = np.roll(out, int(pre * SR), axis=1); return np.fft.rfft(out / np.sqrt((out ** 2).sum(1, keepdims=True)), axis=1)
def wet(x, room): return np.fft.irfft(np.fft.rfft(x, axis=1) * room, N, axis=1)

# ---- instruments -------------------------------------------------------------------------------
def strings(dark, light, start, dur, m, g, pan=0., a=2.6, r=2.8, bloom=1., voices=7):
    """A string section: many slightly wrong saws. `light` opens up in the middle of the note."""
    n = at(dur) + int(r * SR); t = np.arange(n) / SR; x = np.zeros((2, n))
    for v in range(voices):
        d = (v - (voices - 1) / 2) / voices * .20 + rng.normal(0, .015); vib = 1 + .0022 * np.sin(2 * np.pi * (4.6 + rng.random()) * t + rng.random() * 6) * np.minimum(1, t / 2)
        s = saw(hz(m + d) * vib, n, rng.random()); p = np.clip(pan + (v / (voices - 1) - .5) * 1.1, -1, 1); x[0] += s * np.cos((p + 1) * np.pi / 4); x[1] += s * np.sin((p + 1) * np.pi / 4)
    e = swell(n, a, r); k = np.sin(np.pi * np.clip(t / (n / SR), 0, 1)) ** 2 * bloom; x *= g / voices ** .5; put(dark, start, x * e * (1 - .5 * k)); put(light, start, x * e * k)
def choir(b, start, dur, m, g, pan=0., a=2.2, r=3.2):
    n = at(dur) + int(r * SR); t = np.arange(n) / SR; x = np.zeros((2, n))
    for v in range(8):
        f = hz(m + rng.normal(0, .09)) * (1 + .0055 * np.sin(2 * np.pi * (4.9 + rng.random() * .9) * t + rng.random() * 6) * np.clip((t - .6) / 1.5, 0, 1)); s = saw(f, n, rng.random()) * .6 + rng.standard_normal(n) * .05; p = np.clip(pan + rng.uniform(-.7, .7), -1, 1); q = int(rng.random() * .12 * SR); s = np.roll(s, q); x[0] += s * np.cos((p + 1) * np.pi / 4); x[1] += s * np.sin((p + 1) * np.pi / 4)
    put(b, start, x * swell(n, a, r) * g / 3)
def horn(b, start, dur, m, g, a=1.6, r=1.6, edge=1.):
    """Low brass that leans into the note: more overtones as it gets louder."""
    n = at(dur) + int(r * SR); e = swell(n, a, r, 1.4); x = sum(saw(hz(m + d), n, rng.random()) for d in (-.07, -.02, .04, .08)) / 4
    f = np.fft.rfftfreq(n, 1 / SR); X = np.fft.rfft(x); parts = [np.fft.irfft(X / np.sqrt(1 + (f / c) ** 6), n) for c in (220, 620, 1700)]; k = e ** 1.6 * edge
    y = parts[0] * e * .9 + parts[1] * e * np.clip(k * 1.4, 0, 1) * .8 + parts[2] * e * np.clip(k * 1.6 - .6, 0, 1) * .55; put(b, start, np.tanh(y * 1.7) * g, 0)
def solo(b, start, dur, m, g, pan=0., prev=None, breath=.02):
    """The lonely voice: nearly a sine, sliding in from the note before."""
    n = at(dur) + int(1.8 * SR); t = np.arange(n) / SR; glide = np.zeros(n) if prev is None else (prev - m) * np.exp(-t / .11); vib = .16 * np.sin(2 * np.pi * 4.7 * t) * np.clip((t - .7) / 1.4, 0, 1)
    f = hz(m + glide + vib); p = np.cumsum(f / SR); x = np.sin(2 * np.pi * p) + .24 * np.sin(4 * np.pi * p) + .10 * np.sin(6 * np.pi * p) + .03 * np.sin(10 * np.pi * p); put(b, start, (x + rng.standard_normal(n) * breath) * swell(n, .55, 1.9) * g, pan)
def felt(b, start, m, g, pan=0.):
    """A piano heard through a wall."""
    n = int(5.5 * SR); t = np.arange(n) / SR; x = np.zeros(n); f0 = hz(m)
    for k in range(1, 9):
        f = f0 * k * np.sqrt(1 + .00035 * k * k)
        if f < 5000: x += np.sin(2 * np.pi * f * t + k) * np.exp(-t * (.55 + .5 * k)) / k ** 1.7
    x *= np.minimum(1, t / .006); put(b, start, x * g, pan)
def pluck(n, m, bite):
    """One note of the pulse: a saw whose brightness falls away at once."""
    t = np.arange(n) / SR; x = saw(hz(m), n) * .6 + saw(hz(m + .08), n, .3) * .6; f = np.fft.rfftfreq(n, 1 / SR); X = np.fft.rfft(x); d, l = (np.fft.irfft(X / np.sqrt(1 + (f / c) ** 6), n) for c in (380 + m * 4, 900 + 2600 * bite)); return (d * np.exp(-t * 7) + l * np.exp(-t * 19) * .8) * np.minimum(1, t / .004) * np.clip((n - np.arange(n)) / 300, 0, 1)
def drum(size, tone=1.):
    """A great skin drum. size 1 is the largest."""
    n = int(2.6 * SR); t = np.arange(n) / SR; f = (38 + 44 * (1 - size)) * (1 + 1.5 * np.exp(-t * 26)); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * (2.0 + 4 * (1 - size))); f2 = f * 1.63; x += .4 * np.sin(2 * np.pi * np.cumsum(f2) / SR) * np.exp(-t * 9)
    w = np.fft.irfft(np.fft.rfft(rng.standard_normal(n)) / np.sqrt(1 + (np.fft.rfftfreq(n, 1 / SR) / (900 * tone)) ** 4), n); return np.tanh((x + w * np.exp(-t * 34) * 1.1) * 1.5) * .8
def tick():
    n = int(.12 * SR); t = np.arange(n) / SR; f = np.fft.rfftfreq(n, 1 / SR); return np.fft.irfft(np.fft.rfft(rng.standard_normal(n)) * (f > 5200), n) * np.exp(-t * 75)
def wind(b, g, lo=180, hi=900):
    """The sound of nothing at all: filtered noise that comes and goes."""
    t = np.arange(N) / N
    for c in range(2): x = shape(rng.standard_normal(N), high(lo) * low(hi, 3)); b[c] += x * g * (.55 + .45 * np.sin(2 * np.pi * (3 * t + c * .3)) * np.sin(2 * np.pi * (5 * t + .2)))

# ---- the pieces --------------------------------------------------------------------------------
# chords: ten of them, two bars each, as (bass, upper notes) in MIDI numbers.
# tune: (beat, note, length) for the lonely voice. piano: (beat, note). pulse: 16 steps, each a chord
# tone number or None; hits: the drums in one bar, as (beat, size, strength).
D, Eb, E, Fn, G, A, Bb, B, C = 38, 39, 40, 41, 43, 45, 46, 47, 48
PIECES = {
 'drift': dict(title='Drift', solo_level=.095, choir=.085, chords=[(D, [57, 62, 65, 69]), (D, [58, 62, 65, 70]), (Bb - 12, [58, 62, 65, 69]), (Fn, [57, 60, 65, 72]), (G - 12, [58, 62, 67, 70]), (D, [57, 62, 65, 74]), (Bb - 12, [58, 62, 65, 74]), (Eb, [58, 63, 67, 70]), (G - 12, [58, 62, 67, 74]), (A - 12, [57, 62, 64, 69])],
   tune=[(4, 69, 3), (7, 70, 1), (8, 69, 5), (18, 74, 3), (21, 72, 1), (22, 69, 6), (36, 70, 3), (39, 69, 1), (40, 65, 6), (50, 74, 4), (54, 77, 2), (56, 75, 6), (66, 74, 3), (69, 70, 2), (72, 69, 7)], piano=[(0, 50), (2, 57), (3.5, 62), (16, 46), (18.5, 58), (24, 53), (27, 60), (32, 43), (35, 58), (40, 50), (43, 57), (48, 46), (56, 51), (59, 58), (64, 43), (72, 45), (75, 57)]),
 'longdark': dict(title='The long dark', solo_level=.10, choir=.075, chords=[(D, [57, 62, 64, 69]), (A - 12, [57, 60, 64, 69]), (C - 12, [55, 60, 64, 67]), (G - 12, [59, 62, 67, 71]), (Bb - 12, [58, 62, 65, 69]), (Fn, [57, 60, 65, 69]), (G - 12, [58, 62, 65, 70]), (D, [57, 62, 65, 69]), (Bb - 12, [58, 62, 65, 74]), (A - 12, [57, 60, 64, 72])],
   tune=[(8, 76, 4), (12, 74, 2), (14, 72, 2), (16, 67, 6), (26, 71, 4), (30, 74, 2), (32, 69, 7), (48, 70, 3), (51, 72, 1), (52, 74, 4), (56, 69, 6), (68, 74, 3), (71, 76, 1), (72, 72, 7)], piano=[(0, 50), (3, 64), (6, 57), (24, 55), (27, 62), (40, 53), (43, 60), (46, 69), (56, 50), (59, 57), (62, 65)],
   pulse=[0, None, 1, 0, None, 2, 0, 1, 0, None, 3, 0, None, 2, 1, 2], bite=.35, hits=[(0, 1, 1.), (1.5, .75, .5), (2.75, .6, .4), (3, .8, .6)], brass=[(0, D, 6), (16, C - 12, 6), (32, Bb - 12, 6), (48, G - 12, 6), (64, Bb - 12, 7), (72, A - 12, 7)]),
 'ringfall': dict(title='Ringfall', solo_level=.085, choir=.06, chords=[(C - 12, [55, 60, 63, 67]), (Bb - 12, [55, 58, 63, 67]), (A - 13, [56, 60, 63, 68]), (Fn - 12, [56, 60, 65, 68]), (C - 12, [55, 60, 63, 72]), (Eb, [55, 58, 63, 70]), (D - 1, [56, 61, 65, 68]), (A - 13, [56, 60, 63, 72]), (Fn - 12, [56, 60, 65, 72]), (G - 12, [55, 59, 62, 67])],
   tune=[(8, 75, 2), (10, 74, 2), (12, 70, 4), (24, 72, 3), (27, 68, 1), (28, 67, 4), (40, 79, 3), (43, 77, 1), (44, 75, 4), (52, 73, 4), (56, 72, 6), (68, 77, 2), (70, 75, 2), (72, 74, 7)], piano=[(0, 48), (1.5, 55), (16, 44), (17.5, 60), (32, 48), (33.5, 63), (48, 49), (49.5, 61), (64, 41), (65.5, 56)],
   pulse=[0, 0, 2, 0, 1, 0, 3, 0, 0, 0, 2, 0, 1, 3, 2, 1], bite=.8, hits=[(0, 1, 1.), (1, .55, .35), (2, .85, .75), (2.5, .55, .35), (3.5, .7, .5)], brass=[(0, C - 12, 3), (4, C - 12, 3), (16, A - 13, 6), (24, Fn - 12, 6), (32, C - 12, 3), (36, C - 12, 3), (48, D - 1, 6), (56, A - 13, 6), (64, Fn - 12, 7), (72, G - 12, 7)]),
 'blacksun': dict(title='Black sun', solo_level=.09, choir=.105, chords=[(E - 12, [55, 59, 64, 67]), (Fn - 12, [57, 60, 65, 69]), (E - 12, [55, 59, 64, 71]), (C - 12, [55, 60, 64, 67]), (A - 12, [57, 60, 64, 69]), (E - 12, [55, 59, 64, 67]), (Fn - 12, [57, 60, 65, 72]), (C - 12, [55, 60, 64, 72]), (A - 12, [57, 60, 66, 69]), (B - 12, [54, 59, 63, 66])],
   tune=[(4, 71, 4), (8, 72, 6), (20, 71, 3), (23, 67, 1), (24, 64, 7), (36, 76, 4), (40, 71, 6), (50, 77, 3), (53, 76, 3), (56, 72, 6), (66, 69, 3), (69, 66, 3), (72, 71, 7)], piano=[(0, 40), (8, 41), (16, 40), (24, 48), (32, 45), (40, 40), (48, 41), (56, 48), (64, 45), (72, 47)],
   pulse=[0, None, None, 0, None, None, 0, None, 1, None, None, 0, None, None, 2, None], bite=.5, hits=[(0, 1, 1.), (.75, .9, .5), (1.5, .9, .7), (3, 1, .8), (3.5, .6, .4), (3.75, .6, .5)], brass=[(0, E - 12, 6), (8, Fn - 12, 6), (16, E - 12, 6), (24, C - 12, 6), (32, A - 12, 6), (40, E - 12, 6), (48, Fn - 12, 6), (56, C - 12, 6), (64, A - 12, 7), (72, B - 12, 7)]),
 'farshore': dict(title='Far shore', solo_level=.095, choir=.08, chords=[(G - 12, [58, 62, 67, 70]), (Eb, [58, 63, 67, 70]), (Bb - 12, [58, 62, 65, 70]), (Fn, [57, 60, 65, 69]), (C - 12, [55, 60, 63, 67]), (G - 12, [55, 58, 62, 70]), (Eb, [55, 58, 63, 74]), (Fn, [57, 60, 65, 72]), (C - 12, [55, 60, 63, 72]), (D, [57, 60, 65, 69])],
   tune=[(2, 74, 3), (5, 72, 1), (6, 70, 5), (16, 77, 3), (19, 74, 1), (20, 72, 6), (34, 75, 3), (37, 74, 1), (38, 70, 6), (48, 79, 4), (52, 77, 2), (54, 74, 5), (64, 75, 3), (67, 72, 2), (72, 69, 7)], piano=[(0, 43), (1, 58), (2, 62), (8, 51), (9, 58), (16, 46), (17, 58), (18, 65), (24, 53), (32, 48), (33, 60), (34, 63), (40, 43), (48, 51), (49, 63), (56, 53), (64, 48), (65, 60), (72, 50)],
   pulse=[0, None, 2, None, 1, None, 3, None, 2, None, 1, None, 3, None, 2, 1], bite=.45, hits=[(0, 1, .9), (2, .75, .6), (3, .6, .4), (3.5, .6, .45)], brass=[(8, Eb, 6), (24, Fn - 12, 6), (32, C - 12, 6), (48, Eb, 6), (56, Fn - 12, 6), (64, C - 12, 7), (72, D, 7)]),
}
ROOM = hall(7.5, .55); NEAR = hall(3.2, .5, .02)

def calm(P):
    dark, light, voices, lead, keys, floor, air = (bus() for _ in range(7))
    for i, (b, up) in enumerate(P['chords']):
        s = i * 8; put(floor, at(s - .5), sine(hz(b if b < 34 else b - 12), at(9.5)) * swell(at(9.5), 1.6, 1.8) * .20); put(floor, at(s - .5), sine(hz(b), at(9.5), .2) * swell(at(9.5), 1.6, 1.8) * .11)
        strings(dark, light, at(s - .75), 8.4, b, .11, 0, bloom=.35); strings(dark, light, at(s - .75), 8.4, b + 12, .055, -.2, bloom=.5)
        for k, m in enumerate(up): strings(dark, light, at(s - .75 + k * .12), 8.2, m, .055, (k - 1.5) * .35, bloom=.55 + .45 * np.sin(np.pi * i / 9))
        strings(dark, light, at(s + 1), 6.5, up[3] + 12, .017, .3, a=3.2, bloom=.8, voices=5)          # a thin high line, like frost
        if i % 5 in (1, 2, 4) or P['choir'] > .1:
            for k, m in enumerate(up[1:]): choir(voices, at(s), 7.6, m, P['choir'], (k - 1) * .4)
            choir(voices, at(s), 7.6, b + 12, P['choir'] * .9)
    prev = None
    for s, m, d in P['tune']: solo(lead, at(s), d, m, P['solo_level'], .12, prev); prev = m
    for s, m in P['piano']: felt(keys, at(s), m, .16, -.15); felt(keys, at(s + .5), m + 12, .035, .4)
    wind(air, .030)
    ah = vowel((560, 110, 1.), (900, 130, .55), (2500, 260, .10), (3300, 300, .05)) * high(150)
    pads = shape(dark, low(420, 1) * high(45)) * 1.0 + shape(light, low(1500, 1) * high(90) * peak(2600, 1.4, .7)) * .75
    vox = shape(voices, ah) * 2.0; lead = shape(lead, low(3600) * high(180)); keys = shape(keys, low(1700)); floor = shape(floor, low(180))
    far = wet(pads * .55 + vox * .9 + lead * .95 + keys * .9 + shape(air, low(1200)) * .4, ROOM)
    return pads * .62 + vox * .30 + lead * .34 + keys * .45 + floor * .95 + air * .5 + far * .92
def battle(P):
    puls, brass, drums, hats, sect_d, sect_l, sub = (bus() for _ in range(7)); step = at(.25); L = int(step * 2.2); cache = {}
    def note(m, bite):
        if (m, bite) not in cache: cache[m, bite] = pluck(L, m, bite)
        return cache[m, bite]
    big = {z: drum(z) for z in {h[1] for h in P['hits']}}; t = tick()
    for bar in range(BARS):
        b, up = P['chords'][bar // 2]; tones = [b + 12, *up]; grow = .72 + .28 * np.sin(np.pi * (bar % 10 + .5) / 10)
        for k in range(16):
            p = P['pulse'][k]; s = at(bar * 4 + k * .25)
            if p is not None:
                m = tones[p]; acc = 1. if k % 4 == 0 else .7; put(puls, s, note(m, P['bite']), -.35 + .7 * (k % 2), .20 * acc * grow); put(puls, s, note(m + 12, P['bite']), .5 - 1. * (k % 2), .07 * acc * grow)
            if k % 2 == 0: put(puls, s, note(b, .2), 0, .26 if k % 4 == 0 else .19)
            if k % 2: put(hats, s, t, .3 * (-1) ** (k // 2), .035 * (1.4 if k % 4 == 3 else 1))
        for w, z, g in P['hits']: put(drums, at(bar * 4 + w), big[z], (1 - z) * (.9 if w % 1 else -.9), .62 * g * grow)
        if bar % 5 == 4:                                          # a run of drums into the next phrase
            for k in range(8): put(drums, at(bar * 4 + 2 + k * .25), big[P['hits'][-1][1]], -.5 + k / 7, .16 + .055 * k)
    for s, m, d in P['brass']: horn(brass, at(s), d, m, .24); horn(brass, at(s), d, m + 7, .10, a=2.2); horn(brass, at(s), d, m + 12, .15); put(sub, at(s), sine(hz(m if m > 27 else m + 12) * (1 + .6 * np.exp(-np.arange(at(6)) / SR * 14)), at(6)) * np.exp(-np.arange(at(6)) / SR * .7) * .30)
    for i, (b, up) in enumerate(P['chords']):
        for m in (b + 12, up[1], up[3]): strings(sect_d, sect_l, at(i * 8), 7.6, m, .05, 0, a=.5, r=1.2, bloom=1.)
    puls = shape(puls, high(60) * low(5200)); brass = shape(brass, high(40) * low(3000)); sect = shape(sect_d, low(800, 1)) * .6 + shape(sect_l, low(2400, 1) * high(120)) * .8
    duck = np.ones(N); e = 1 - .45 * np.exp(-np.arange(at(1)) / SR * 7)                       # everything makes room for the drum on the beat
    for k in range(BARS * 4 // 2): s = at(k * 2); duck[s:s + len(e)] *= e[:max(0, N - s)]
    far = wet(brass * .75 + sect * .6 + drums * .34 + puls * .22 + sub * .1, ROOM); near = wet(puls * .5 + drums * .3 + hats * .6, NEAR)
    return (puls * .80 + sect * .5) * duck + brass * .62 + drums * .85 + hats * .5 + sub * .8 + far * .70 + near * .42

def tilt(*points):
    """An equaliser drawn as (Hz, dB) points."""
    f, d = zip(*points); return 10 ** (np.interp(np.log(np.maximum(F, 10)), np.log(f), d) / 20)
# Deep notes hold most of the energy. Phones cannot play them, so they are kept in check and the
# strings and voices are lifted, which also sounds less muddy on good speakers.
CALM = tilt((30, -11), (60, -9), (120, -4), (250, 0), (900, -1), (1600, 3), (3000, 7), (6000, 11), (12000, 8)); BATTLE = tilt((30, -9), (60, -7), (120, -4), (250, 1), (700, 4), (2500, 8), (6000, 12), (12000, 8))
def finish(x, level, eq):
    """The last balance, one loudness for all, no peaks over the top."""
    x = shape(x, high(30) * low(13500, 4) * eq); x *= level / np.sqrt((x ** 2).mean()); x = np.tanh(x * 1.05) / 1.05; p = np.abs(x).max(); return x * min(1, .94 / p)
def write(name, x, rate):
    OUT.mkdir(exist_ok=True); k = int(PAD * SR); y = np.concatenate([x[:, -k:], x, x[:, :k]], 1)
    with tempfile.NamedTemporaryFile(suffix='.wav') as f:
        wavfile.write(f.name, SR, (y.T * 32767).astype(np.int16)); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f.name, '-c:a', 'libmp3lame', '-b:a', rate, '-joint_stereo', '1', str(OUT / f'{name}.mp3')], check=True)
    print(f"{name:18} {(OUT / f'{name}.mp3').stat().st_size // 1024} KB  peak {np.abs(x).max():.2f}  loudness {20 * np.log10(np.sqrt((x ** 2).mean())):.1f} dB", flush=True)

if __name__ == '__main__':
    want = sys.argv[1:] or list(PIECES)
    for n in want:
        P = PIECES[n]; write(n if 'pulse' not in P else n + '-calm', finish(calm(P), .100, CALM), '80k')
        if 'pulse' in P: write(n + '-battle', finish(battle(P), .120, BATTLE), '72k')
    # what src/snd.js needs to keep the sound effects in tune: every chord as semitones from D2
    fold = lambda n: n if n < 23 else n - 12
    chords = {n: [(sorted({fold(b - 38 + (12 if b < 38 else 0)), *[fold(m - 50) for m in up], fold(up[1] - 38), fold(up[2] - 38)}) * 2)[:5] for b, up in P['chords']] for n, P in PIECES.items()}
    (OUT / 'chords.json').write_text(json.dumps(chords) + '\n')
