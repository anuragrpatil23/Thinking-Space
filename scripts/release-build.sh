#!/usr/bin/env bash
set -euo pipefail

# ─── release-build.sh ─────────────────────────────────────────────────────────
# The downloads for a GitHub release: a DMG for Apple Silicon, one for Intel, the Windows
# installer (x64), and their SHA-256 list, in frontend/electron/dist-release/<version>/.
#
#   ./scripts/release-build.sh
#
# It builds the last commit, in a copy of its own made with `git archive`. That is what
# keeps a public download clean: the folders git ignores (thinkingspace-personal, my-tabs,
# .env) are not in the copy, so no private tab, skill or engine can be packed.
# It installs nothing, quits nothing and uploads nothing.
# The steps around it: docs/workflows/make-a-release.md

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="/opt/homebrew/bin:$PATH"   # Capacitor needs Node 22 or newer
export TS_APP_IDENTITY=off              # plain Thinking Space, whatever this copy is called
export CSC_IDENTITY_AUTO_DISCOVERY=false # signed below with codesign, as the ship does

say()  { echo "  $*"; }
fail() { echo "  ✗ $*" >&2; exit 1; }

cd "$ROOT_DIR"
[ "$(uname -s)" = Darwin ] || fail "Mac apps are built on a Mac, and the Windows one beside them"
[ -z "$(git status --porcelain)" ] || fail "commit first: only what is committed is built"
SHA="$(git rev-parse --short HEAD)"
VERSION="$(node -p "require('./frontend/electron/package.json').version")"

# The same identity checkpoint-ship.sh takes, but none is made here.
IDS="$(security find-identity -p codesigning)"
SIGN_ID="${TS_SIGN_IDENTITY:-$(sed -n 's/.*"\(Apple Development[^"]*\)"$/\1/p' <<<"$IDS" | head -1)}"
if [ -z "$SIGN_ID" ]; then
  grep -q "Thinking Space Local Signing" <<<"$IDS" || fail "no signing identity: set TS_SIGN_IDENTITY, or ship once first (checkpoint-ship.sh makes one)"
  SIGN_ID="Thinking Space Local Signing"
fi

WORK="$ROOT_DIR/frontend/.cache/release-build.$$"
OUT="$ROOT_DIR/frontend/electron/dist-release/$VERSION"
LOG="$ROOT_DIR/frontend/electron/dist-release/build.log"
mkdir -p "$WORK" "$(dirname "$LOG")"
trap 'rm -rf "$WORK"' EXIT
: >"$LOG"
run() { "$@" >>"$LOG" 2>&1 || fail "$* (log: $LOG)"; }

say "building $VERSION ($SHA), log: $LOG"
git archive HEAD | tar -x -C "$WORK"
# The installed packages are only read. electron-builder needs its own inside the folder it packs, so they are cloned (no extra disk).
ln -s "$(cd frontend/node_modules && pwd -P)" "$WORK/frontend/node_modules"
[ ! -d node_modules ] || ln -s "$(cd node_modules && pwd -P)" "$WORK/node_modules"
run cp -cR "$(cd frontend/electron/node_modules && pwd -P)" "$WORK/frontend/electron/node_modules"

cd "$WORK/frontend"
run node scripts/syncExcalidrawFonts.mjs
run env BUILD_TARGET=electron npx vite build --logLevel warn
run npx cap sync @capacitor-community/electron
cd electron
run node ../scripts/compile-electron.mjs
run node ../scripts/bundle-engines.mjs
run node ../scripts/bundle-cli.mjs
# No electron-rebuild: no package here is compiled for one processor (fsevents carries both). check_app proves it.

# What the ship checks in the built pages: startup size, no inline script (docs/contracts/).
HTML="$WORK/frontend/dist/index.html"
[ -z "$(grep -o 'modulepreload[^>]*href="[^"]*"' "$HTML" | grep -v 'vendor-react\|vendor-dexie' || true)" ] || fail "startup contract: unexpected modulepreload"
[ -z "$(grep -Eo '<script[^>]*>' "$HTML" | grep -v 'src=' || true)" ] || fail "security contract: inline <script> in index.html"
STARTUP_JS=0
for f in $(grep -E '<script|modulepreload' "$HTML" | grep -Eo 'assets/[^"]+\.js'); do STARTUP_JS=$((STARTUP_JS + $(wc -c <"$WORK/frontend/dist/$f"))); done
[ "$STARTUP_JS" -gt 0 ] && [ "$STARTUP_JS" -le 2400000 ] || fail "startup contract: $STARTUP_JS bytes of startup JS, the budget is 2400000"

# Every program and library in the app must run on the processor it is for.
check_app() {
  local app="$1" cpu="$2" file archs
  while IFS= read -r file; do
    archs="$(lipo -archs "$file" 2>/dev/null)" || continue
    case " $archs " in *" $cpu "*) ;; *) echo "not for $cpu ($archs): $file"; return 1 ;; esac
  done < <(find "$app" -type f \( -perm +111 -o -name '*.node' -o -name '*.dylib' \))
  node "$WORK/frontend/scripts/check-app-identity.cjs" "$app" && codesign --verify --deep --strict "$app"
}

build_arch() {
  local arch="$1" cpu="$2" out="$WORK/out-$1"
  npx electron-builder build --mac dir "--$arch" --publish never -c.npmRebuild=false -c.directories.output="$out" -c electron-builder.config.cjs || return 1
  local app; app="$(echo "$out"/mac*/*.app)"
  codesign --deep --force --sign "$SIGN_ID" "$app" || return 1
  check_app "$app" "$cpu" || return 1
  # Named with dots: GitHub turns spaces into dots, and the checksum list must match what people download.
  npx electron-builder build --mac dmg "--$arch" --prepackaged "$app" --publish never -c.directories.output="$out" \
    -c.mac.artifactName='Thinking.Space-${version}-${arch}.${ext}' -c electron-builder.config.cjs
}
# Windows, from the same built pages. Not signed: Windows warns, and the notes say so.
build_win() {
  local out="$WORK/out-win" file kind
  npx electron-builder build --win nsis --x64 --publish never -c.npmRebuild=false -c.directories.output="$out" \
    -c.win.artifactName='Thinking.Space.Setup.${version}-${arch}.${ext}' -c electron-builder.config.cjs || return 1
  # Every program and library in it must be Windows's own, for x64. Two may differ: the installer's
  # elevate.exe is 32-bit on every machine, and fsevents is only ever loaded on a Mac.
  while IFS= read -r file; do
    case "$file" in */elevate.exe | */fsevents/*) continue ;; esac
    kind="$(file -b "$file")"
    case "$kind" in PE32+*x86-64*) ;; *) echo "not for Windows x64 ($kind): $file"; return 1 ;; esac
  done < <(find "$out/win-unpacked" -type f \( -name '*.exe' -o -name '*.dll' -o -name '*.node' \))
  [ -f "$out/win-unpacked/Thinking Space.exe" ]
}
build_arch arm64 arm64 >"$WORK/arm64.log" 2>&1 & ARM=$!
build_arch x64 x86_64 >"$WORK/x64.log" 2>&1 & INTEL=$!
build_win >"$WORK/win.log" 2>&1 & WIN=$!
FAILED=""
wait $ARM || FAILED="arm64"
wait $INTEL || FAILED="$FAILED x64"
wait $WIN || FAILED="$FAILED windows"
cat "$WORK/arm64.log" "$WORK/x64.log" "$WORK/win.log" >>"$LOG"
[ -z "$FAILED" ] || fail "packing failed for: $FAILED (log: $LOG)"

rm -rf "$OUT"
mkdir -p "$OUT"
mv "$WORK"/out-*/*.dmg "$WORK"/out-win/*.exe "$OUT/"
cd "$OUT"
shasum -a 256 -- *.dmg *.exe >SHA256SUMS.txt
say "✓ $OUT (commit $SHA)"
ls -lh "$OUT" | awk 'NR > 1 { print "    " $5 "  " $9 }'
say "Not uploaded. Next: docs/workflows/make-a-release.md"
