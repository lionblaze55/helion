# Helion

A real-time strategy game for Android and the browser. Your suns hatch flocks of light-birds. Send them from sun to sun, light the dark ones,
take your rivals' and hold the sky. It grew out of a love for Auralux: Constellations, with more to decide during a match and a look of its own.

**[Play in the browser](https://joshfaber.com/helion/play/)** ·
**[Download](https://joshfaber.com/helion/download.html)** ·
**[Website](https://joshfaber.com/helion/)** ·
**[Wiki](https://joshfaber.com/helion/wiki/)**

![A match for four in Helion](site/assets/shots/card.webp)

## Features

- A tutorial you play: five short lessons on live maps, with a hand that shows each move.
- 48 campaign levels in eight chapters, with goals that vary: hold a sun, outlast wild flocks, race for comets, bring down a titan.
- Migration, an endless journey. Choose a sky at each stop, pick a boon after each win, and see how far three lanterns take you.
- Matches for up to four people by room code or on the same Wi-Fi, phones and browsers together. Bots fill any free seat, each with its own skill.
- A map editor. What you make can be shared as a file or as text, and works everywhere the game does.
- Four paths to upgrade a sun along, constellations to hold, and three powers. In your own matches you can switch any of that off.
- Gates, currents, gravity wells, storm stars, comets, reefs, sleeping suns and fights in the dark.
- A soundtrack that follows the fighting.
- Runs at your screen's full refresh rate, with up to 20,000 birds.
- The app updates itself from GitHub releases, if you want it to.
- No ads, accounts or tracking.

## Install

Download the APK from the [download page](https://joshfaber.com/helion/download.html) on your phone and open it. Needs Android 8.0 or newer.

## Building

```
python3 build.py                                  # the game: dist/index.html
cd android && ./gradlew assembleDebug             # the Android app
node test/sync.js && node test/files.js           # some of the tests
```

See [Building and testing](docs/Building-and-testing.md), [Architecture](docs/Architecture.md) and [Changing the game](docs/Modding.md). The whole
wiki is in [docs/](docs/Home.md).

## Support

If you enjoy Helion, you can support its development on [Ko-fi](https://ko-fi.com/lionblaze55).

## License

GPL-3.0. See [LICENSE](LICENSE). The fonts, Marcellus and Alegreya Sans, are under the SIL Open Font License, and
[PeerJS](https://peerjs.com) is MIT. The texts for these and the libraries inside them are in [vendor/licenses](vendor/licenses), in the game
under Settings, and on the [website](https://joshfaber.com/helion/licenses.html).
