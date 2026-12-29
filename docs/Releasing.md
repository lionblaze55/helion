# Releasing

1. Add a section for the new version at the top of `CHANGELOG.md` (`## 3.1.0`, then the notes).
2. Change `VERSION` in `src/ui.js`. The app takes its version from it.
3. If the rules or network messages changed, raise `VERSION` in `src/net.js`.
4. Commit and push to `main`.
5. Run `tools/drop-release.sh`.

The script builds the game and the signed APK and pushes them to the `apk-drop` branch. The **Publish APK** workflow on that branch creates the tag and
the GitHub release, with that version's part of the changelog, the APK, its checksum and the one-file browser version. Then it rebuilds the website.

A version that already has a release is never published twice.

## The built-in updater

The app asks `api.github.com/repos/lionblaze55/helion/releases/latest` and offers the `.apk` attached to it. For that to keep working:

- tag releases `v<version>`
- attach one APK, signed with the same key as before

The release text becomes the popup's notes, up to the line that starts with `**Install:**`.

## Signing

Every release has to be signed with the same key, or Android refuses it as an update. Keep a backup of the keystore somewhere safe, and never commit it.
`.gitignore` leaves out keystores, but check anyway.

`tools/drop-release.sh` reads these variables:

| | |
|---|---|
| `HELION_KEYSTORE` | path to the keystore |
| `HELION_KEYSTORE_PASSWORD` | its password |
| `HELION_KEY_ALIAS` | `helion` |
| `HELION_KEY_PASSWORD` | only if it differs from the keystore's |

Without them, builds are signed with the debug key and the script refuses to publish.

## The website

`site/build.py` builds it, and the **Website** workflow publishes it to the `gh-pages` branch whenever the site, this wiki, the changelog or the game
changes, and after each release.

- The front page is `site/pages/index.html`. The header and footer are in `site/template.html`.
- Wiki pages are the files in `docs/`. Add new ones to `WIKI` in `site/build.py`.
- The game at `/play/` is built at the same time.

To see it on your computer:

```
pip install markdown
python3 site/build.py
python3 -m http.server -d _site
```

`python3 tools/screenshots.py` takes the screenshots again.
