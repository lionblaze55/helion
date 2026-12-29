#!/usr/bin/env bash
# Publishes the current version as a GitHub release, from a build signed on this machine.
#
#   tools/drop-release.sh
#
# 1. Builds the game and the signed release APK. The HELION_KEYSTORE variables have to point at the
#    release key, see docs/Releasing.md.
# 2. Force-pushes them, with the version number and the current main commit, to the apk-drop branch.
# 3. The "Publish APK" workflow on that branch creates the release v<version> with the changelog
#    section as notes, then rebuilds the website.
#
# Run it after the version bump is pushed to main. A version that already has a release is skipped.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${HELION_KEYSTORE:?Set HELION_KEYSTORE and the other signing variables first, see docs/Releasing.md}"
version=$(sed -n "s/^const VERSION = '\([0-9.]*\)'.*/\1/p" src/ui.js)
commit=$(git rev-parse HEAD)
if [ -n "$(git status --porcelain)" ]; then echo "There are changes that aren't committed." >&2; exit 1; fi
python3 build.py >/dev/null
gradle=${GRADLE:-./gradlew}          # GRADLE=/path/to/gradle uses an installed one
(cd android && "$gradle" -q assembleRelease)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/release" "$work/.github/workflows"
cp android/app/build/outputs/apk/release/app-release.apk "$work/release/Helion-$version.apk"
cp dist/index.html "$work/release/Helion-$version.html"
echo "$version" > "$work/release/version.txt"
echo "$commit" > "$work/release/commit.txt"
cp tools/publish-apk.yml "$work/.github/workflows/publish-apk.yml"
remote=$(git remote get-url origin)
name=$(git config user.name)
email=$(git config user.email)
(
  cd "$work"
  git init -q -b apk-drop
  git add -A
  git -c user.name="$name" -c user.email="$email" commit -q -m "Helion $version (built from ${commit::7})"
  git push -q -f "$remote" apk-drop:apk-drop
)
echo "Pushed Helion $version to apk-drop. The Publish APK workflow will release it."
