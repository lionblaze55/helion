#!/usr/bin/env python3
"""Packs src/, vendor/ and audio/ into one self-contained page.

    python3 build.py            # dist/index.html
    python3 build.py _site/play # somewhere else
"""
import base64, json, pathlib, sys
R = pathlib.Path(__file__).resolve().parent; S = R / 'src'; V = R / 'vendor'; A = R / 'audio'
# In this order: each file may use the ones before it.
FILES = 'sim maps campaign voyage bots files net match snd skies gfx workshop editor updates tutorial ui'.split()

b64 = lambda f: base64.b64encode(f.read_bytes()).decode()
face = lambda fam, w, f: f"@font-face{{font-family:'{fam}';font-weight:{w};src:url(data:font/woff2;base64,{b64(V / f)}) format('woff2');font-display:swap}}"
fonts = face('Marcellus', 400, 'marcellus-latin-400-normal.woff2') + face('Alegreya Sans', 500, 'alegreya-sans-latin-500-normal.woff2') + face('Alegreya Sans', 700, 'alegreya-sans-latin-700-normal.woff2')
js = '(() => {\n"use strict";\n' + '\n'.join((S / f'{n}.js').read_text() for n in FILES) + '\n})();'
js = js.replace('/*CHORDS*/{}', (A / 'chords.json').read_text().strip())
music = '\n'.join(f'<script type="text/plain" id="mp3-{f.stem}">{b64(f)}</script>' for f in sorted(A.glob('*.mp3')))
sys.path.insert(0, str(V)); from licenses import licenses
notices = json.dumps(licenses(), ensure_ascii=False).replace('</', '<\\/')
page = (S / 'index.html').read_text()
for k, v in (('/*FONTS*/', fonts), ('/*CSS*/', (S / 'style.css').read_text()), ('<!--MUSIC-->', music), ('/*LICENSES*/', notices), ('/*PEER*/', (V / 'peerjs.min.js').read_text().replace('</script', '<\\/script')), ('/*JS*/', js)):
    assert k in page, k; page = page.replace(k, v, 1)
out = R / sys.argv[1] if len(sys.argv) > 1 else R / 'dist'; out.mkdir(parents=True, exist_ok=True)
(out / 'index.html').write_text(page); print(out / 'index.html', len(page) // 1024, 'KB')
