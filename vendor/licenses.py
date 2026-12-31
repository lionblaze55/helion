"""Everything that ships with the game and has a license of its own. build.py puts the texts into the game, which shows them under
Settings, and site/build.py puts them on the website. Add anything new that ends up in the page or the app."""
from pathlib import Path
HERE = Path(__file__).resolve().parent
ALL = [      # name, what it is, its license, the file with the text
    ('Helion', 'This game', 'GPL-3.0', HERE.parent / 'LICENSE'),
    ('Marcellus', 'The font for titles', 'SIL Open Font License 1.1', 'marcellus.txt'),
    ('Alegreya Sans', 'The font for everything else', 'SIL Open Font License 1.1', 'alegreya-sans.txt'),
    ('PeerJS', 'Connects rooms over the internet', 'MIT', 'peerjs.txt'),
    ('peerjs-js-binarypack', 'Part of PeerJS', 'MIT', 'peerjs-js-binarypack.txt'),
    ('MessagePack for JavaScript', 'Part of PeerJS', 'ISC', 'msgpack.txt'),
    ('EventEmitter3', 'Part of PeerJS', 'MIT', 'eventemitter3.txt'),
    ('WebRTC adapter', 'Part of PeerJS', 'BSD-3-Clause', 'webrtc-adapter.txt'),
    ('SDP', 'Part of PeerJS', 'MIT', 'sdp.txt'),
    ('Kotlin', 'Standard library, in the Android app only', 'Apache-2.0', 'kotlin.txt'),
]
def licenses():
    return [{'name': n, 'what': w, 'kind': k, 'text': (f if isinstance(f, Path) else HERE / 'licenses' / f).read_text().strip()} for n, w, k, f in ALL]
