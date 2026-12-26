#!/usr/bin/env bash
set -euo pipefail

# ─── checkpoint-ship.sh ───────────────────────────────────────────────────────
# Agent checkpoint ritual: build the app from the current (clean, pushed)
# working tree and install it over the one in /Applications (Thinking Space.app,
# or this copy's own name: docs/reference/APP-IDENTITY.md).
#
#   ./scripts/checkpoint-ship.sh          # build + install + relaunch
#   ./scripts/checkpoint-ship.sh --dry    # preflight checks only
#   ./scripts/checkpoint-ship.sh --build-only DIR   # for the ship tool (frontend/scripts/ship): the signed app
#                                         # and DIR/install.sh, which puts it in; the running app is left alone
#
# Design constraints (see CLAUDE.md "Major Checkpoint Ritual"):
#   - Token-efficient: full output goes to a log file; stdout is a short
#     pass/fail summary an agent can read in one glance.
#   - No stray folder access: touches only this repo, ~/.thinking-space,
#     and the app itself in /Applications. No sudo.
#   - Refuses to ship a dirty or unbuilt tree — a checkpoint is by
#     definition committed + pushed work.
#   - Works from inside the app's own embedded terminal: the install step
#     runs as a detached swap script that survives the app quitting.

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
FRONTEND_DIR="$ROOT_DIR/frontend"
LOG_DIR="$HOME/.thinking-space/logs"
TMP_DIR="$HOME/.thinking-space/tmp"
STAMP="$(date +%Y%m%d-%H%M%S)"
LOG="$LOG_DIR/checkpoint-ship-$STAMP.log"

mkdir -p "$LOG_DIR" "$TMP_DIR"

MODE=ship
case "${1:-}" in
  "") ;;
  --dry) MODE=dry ;;
  --build-only) MODE=build; READY_DIR="${2:-}" ;;
  *) echo "  ✗ unknown flag: $1 (--dry or --build-only DIR)" >&2; exit 1 ;;
esac

say()  { echo "  $*"; }
fail() { echo "  ✗ $*" >&2; echo "  log: $LOG" >&2; exit 1; }

# ─── Shared dist lock ─────────────────────────────────────────────────────────
# checkpoint-ship.sh and checkpoint-ship-ios.sh both build frontend/dist
# (electron vs capacitor targets). Running them concurrently once shipped a
# Mac app packed from a capacitor-flavored dist (ERR_FILE_NOT_FOUND on
# ltm-app://) — so both serialize the dist-touching phase through this lock.
DIST_LOCK="$TMP_DIR/dist-build.lock"
acquire_dist_lock() {
  local waited=0
  while ! mkdir "$DIST_LOCK" 2>/dev/null; do
    # Steal locks older than 30 min — a killed build must not wedge shipping.
    if [ -n "$(find "$DIST_LOCK" -maxdepth 0 -mmin +30 2>/dev/null)" ]; then
      rmdir "$DIST_LOCK" 2>/dev/null || true
      continue
    fi
    [ $waited = 0 ] && say "waiting for another checkpoint build to release frontend/dist…"
    waited=1
    sleep 5
  done
  trap 'rmdir "$DIST_LOCK" 2>/dev/null || true' EXIT
}

# Capacitor CLI needs Node >= 22; prefer Homebrew's.
export PATH="/opt/homebrew/bin:$PATH"

# ─── Preflight ────────────────────────────────────────────────────────────────
cd "$ROOT_DIR"

# This copy's name and bundle id: APP_NAME, BUNDLE_ID, PLATFORM_BUNDLE_ID.
IDENTITY="$(node "$FRONTEND_DIR/scripts/app-identity.cjs" --shell 2>&1)" || fail "$IDENTITY"
eval "$IDENTITY"
APP_SRC="$FRONTEND_DIR/electron/dist/mac-arm64/$APP_NAME.app"
APP_DST="/Applications/$APP_NAME.app"

if [ $MODE = build ]; then
  case "$READY_DIR" in /*) ;; *) fail "--build-only needs the whole path of a folder" ;; esac
  [ ! -e "$READY_DIR" ] || fail "already there: $READY_DIR"
fi

[ "$(uname -m)" = "arm64" ] || fail "this script targets Apple Silicon (dist/mac-arm64)"

if [ -n "$(git status --porcelain)" ]; then
  fail "working tree is dirty — commit (and push) before shipping a checkpoint"
fi

BRANCH="$(git rev-parse --abbrev-ref HEAD)"
HEAD_SHA="$(git rev-parse --short HEAD)"
# The ship tool builds commits that were reviewed and checked, in a copy of its own that follows no branch.
if [ $MODE != build ] && ! git diff --quiet "@{upstream}" HEAD 2>/dev/null; then
  fail "HEAD ($BRANCH@$HEAD_SHA) is not pushed to its upstream — push first"
fi

# Signing identity: env override > Apple Development > self-signed local cert
# > ad-hoc. Apple Development comes first because it carries a Team ID: the
# login keychain lets an app back into its saved keys by Team ID, so one
# "Always Allow" lasts across rebuilds. A self-signed cert has no Team ID, so
# the keychain can only remember each build's cdhash and asks again after
# every rebuild (seen 2026-10-03: ~35 cdhashes on the Safe Storage key).
# Renewing the Apple Development cert keeps the same Team ID.
LOCAL_CERT="Thinking Space Local Signing"

has_local_cert() {
  # No -v: an untrusted self-signed cert still signs fine (trust is only
  # needed to VERIFY), and -v may omit it.
  security find-identity -p codesigning 2>/dev/null | grep -q "$LOCAL_CERT"
}

# Auto-generate the stable self-signed signing cert (recipe from
# docs/workflows/build-macos-local.md §B). Stable identity = safeStorage/Keychain data
# survives rebuilds — Apple Development certs expire yearly and ad-hoc changes
# every build. Uses stock /usr/bin/openssl (LibreSSL: no -legacy flag needed).
ensure_local_cert() {
  has_local_cert && return 0
  local certdir
  certdir="$(mktemp -d "$TMP_DIR/cert-XXXXXX")"
  (
    cd "$certdir"
    /usr/bin/openssl req -x509 -newkey rsa:2048 -keyout cs.key -out cs.crt -days 3650 -nodes \
      -subj "/CN=$LOCAL_CERT" \
      -addext "basicConstraints=critical,CA:false" \
      -addext "keyUsage=critical,digitalSignature" \
      -addext "extendedKeyUsage=critical,codeSigning" \
      && /usr/bin/openssl pkcs12 -export -inkey cs.key -in cs.crt -out cs.p12 -passout pass:tspass \
           -name "$LOCAL_CERT" \
      && security import cs.p12 -k "$HOME/Library/Keychains/login.keychain-db" -P tspass -T /usr/bin/codesign -A
  ) >>"$LOG" 2>&1 || { rm -rf "$certdir"; return 1; }
  rm -rf "$certdir"
  has_local_cert || return 1
  # Best-effort partition-list fix (macOS restricts imported keys to certain
  # tool classes; this is what makes codesign prompt for the keychain
  # password). Works silently when the login keychain has a blank password;
  # otherwise the warm-up sign below absorbs the single one-time prompt.
  security set-key-partition-list -S apple-tool:,apple: -s \
    -k "" "$HOME/Library/Keychains/login.keychain-db" >>"$LOG" 2>&1 || true
  # Warm-up sign: force any one-time keychain approval to happen HERE, on one
  # small file with our explanation on screen — never as a storm of prompts
  # while codesign --deep walks ~15 nested binaries later.
  say "(your Mac may now show ONE window asking for your password and mentioning 'codesign' — it is double-checking that the app may use its own ID, created on this computer a moment ago. Type your Mac password and click 'Always Allow'. It won't ask again.)"
  cp /bin/ls "$TMP_DIR/codesign-warmup" 2>/dev/null || return 0
  codesign --force --sign "$LOCAL_CERT" "$TMP_DIR/codesign-warmup" >>"$LOG" 2>&1 || true
  rm -f "$TMP_DIR/codesign-warmup"
  return 0
}

SIGN_ID="${TS_SIGN_IDENTITY:-}"
if [ -z "$SIGN_ID" ]; then
  if security find-identity -p codesigning -v 2>/dev/null | grep -q "Apple Development"; then
    SIGN_ID="$(security find-identity -p codesigning -v | grep "Apple Development" | head -1 | sed 's/.*"\(.*\)"/\1/')"
  elif has_local_cert; then
    SIGN_ID="$LOCAL_CERT"
    say "tip: your Mac asks for your password after every update because this app's ID was made on this computer. To stop that, sign in to Xcode once with a free Apple ID: docs/workflows/set-up-a-persons-copy.md, 'Stop the password window after every update'."
  elif ensure_local_cert; then
    SIGN_ID="$LOCAL_CERT"
    say "created this app's personal ID ('$LOCAL_CERT') — macOS uses it to recognize the app across rebuilds, so securely saved passwords keep working"
    say "note: passwords the app had saved securely will need re-entering once (the app's ID just changed)"
  elif security find-identity -p codesigning -v 2>/dev/null | grep -q "Apple Development"; then
    SIGN_ID="$(security find-identity -p codesigning -v | grep "Apple Development" | head -1 | sed 's/.*"\(.*\)"/\1/')"
  else
    SIGN_ID="-"
    say "warning: ad-hoc signing — Keychain-backed features (saved credentials) won't persist across rebuilds"
  fi
fi

# Every installed copy of this app, whatever it is called: a renamed app is found by
# its bundle id, so the one under the old name is replaced and not left beside it.
installed_copies() {
  local app id
  for app in /Applications/*.app "$HOME/Applications"/*.app; do
    [ -f "$app/Contents/Info.plist" ] || continue
    id="$(plutil -extract CFBundleIdentifier raw -o - "$app/Contents/Info.plist" 2>/dev/null || true)"
    if [ "$id" = "$BUNDLE_ID" ] || [ "$id" = "$PLATFORM_BUNDLE_ID" ]; then echo "$app"; fi
  done
}
APP_NAMES=("$APP_NAME")
OLD_COPIES=()   # installed under another name; removed once the new one is in
while IFS= read -r copy; do
  [ -n "$copy" ] || continue
  copy_name="$(basename "$copy" .app)"
  [ "$copy_name" = "$APP_NAME" ] && continue
  APP_NAMES+=("$copy_name")
  OLD_COPIES+=("$copy")
done <<< "$(installed_copies)"

# The app's own processes: every process of its binary except one that runs a script.
# thinkspc, the scheduler and the ship tool's jobs run that same binary as Node
# (ELECTRON_RUN_AS_NODE) with a .mjs file, and other sessions, tests and the scheduler's commands
# are in the middle of those; a pkill -f on the binary's path killed them with
# no output (tests/thinkspcCliIntegration.test.ts failed so on 2026-12-22).
# The ship tool would end itself in the middle of a switch.
# One that runs keeps the old binary open and is not harmed by the swap.
app_pids() {
  local p name
  for name in "${APP_NAMES[@]}"; do
    for p in $(pgrep -f "/$(printf '%s' "$name" | sed 's/[][\\.*^$+?(){}|]/\\&/g').app/Contents/MacOS/" 2>/dev/null); do
      case "$(ps -o command= -p "$p" 2>/dev/null)" in
        *.mjs|*.mjs\ *) ;;
        *) echo "$p" ;;
      esac
    done
  done
}
stop_app() {
  local p
  p="$(app_pids)"
  if [ -n "$p" ]; then kill -9 $p 2>/dev/null || true; fi
  # Poll instead of a fixed sleep — usually gone in <1s.
  for _ in $(seq 1 30); do
    [ -z "$(app_pids)" ] && break
    sleep 0.2
  done
}

INSIDE_APP=0
if [ -n "$(app_pids)" ]; then
  # If our own ancestry includes the app, we're in its embedded terminal.
  p=$$
  while [ "$p" -gt 1 ]; do
    # comm= is the executable path only — command= would also match argument
    # text, so a shell whose command line merely MENTIONS the app path (e.g.
    # this script invoked in a compound command) would false-positive.
    p_path="$(ps -o comm= -p "$p" 2>/dev/null || true)"
    for name in "${APP_NAMES[@]}"; do
      case "$p_path" in *"/$name.app/Contents/MacOS/"*) INSIDE_APP=1; break 2 ;; esac
    done
    p="$(ps -o ppid= -p "$p" 2>/dev/null | tr -d ' ' || echo 1)"
  done
fi

# ─── Security-contract checks (source-level; see docs/contracts/SECURITY.md) ─────────
# A build that weakens these must not reach the user's machine, no matter what
# the agent that produced it read or skipped.
SETUP_TS="$FRONTEND_DIR/electron/src/setup.ts"
PRELOAD_TS="$FRONTEND_DIR/electron/src/preload.ts"
INDEX_TS="$FRONTEND_DIR/electron/src/index.ts"

grep -q "nodeIntegration: false" "$SETUP_TS" || fail "security contract: nodeIntegration:false missing from setup.ts"
grep -q "contextIsolation: true" "$SETUP_TS" || fail "security contract: contextIsolation:true missing from setup.ts"
grep -q "sandbox: true" "$SETUP_TS"          || fail "security contract: sandbox:true missing from setup.ts"
grep -q "vaultPathGuardBlock" "$INDEX_TS"    || fail "security contract: index.ts no longer wires vaultPathGuardBlock"
BAD_PRELOAD_IMPORTS=$(grep -E "^import .* from|require\(['\"]" "$PRELOAD_TS" | grep -v "'electron'" || true)
[ -z "$BAD_PRELOAD_IMPORTS" ] || fail "security contract: preload.ts imports beyond 'electron' (breaks sandbox): $BAD_PRELOAD_IMPORTS"

say "checkpoint $BRANCH@$HEAD_SHA  sign=[$SIGN_ID]  $([ $INSIDE_APP = 1 ] && echo 'inside-app (deferred swap)' || echo 'external terminal')  security-contract ok"
[ "$APP_NAME" = "Thinking Space" ] || say "this copy's name: $APP_NAME"
[ ${#OLD_COPIES[@]} = 0 ] || say "renamed: replaces ${OLD_COPIES[*]}"

if [ $MODE = dry ]; then
  say "✓ preflight ok (dry run — no build)"
  exit 0
fi

# ─── Build ────────────────────────────────────────────────────────────────────
# Quit the running app before building when we're NOT inside it: building and
# running concurrently causes memory contention (12s Vite builds ballooning to
# minutes — see docs/workflows/build-macos-local.md).
if [ $MODE = ship ] && [ $INSIDE_APP = 0 ] && [ -n "$(app_pids)" ]; then
  say "quitting running app..."
  stop_app
fi

say "building (unpacked .app; log: $LOG)"
acquire_dist_lock
# Stop electron-builder from auto-discovering keychain identities during pack —
# its signing path isn't on the key's access list and pops a scary keychain
# password dialog. We sign explicitly below with /usr/bin/codesign, which IS
# pre-authorized on the key (security import -T).
export CSC_IDENTITY_AUTO_DISCOVERY=false
if ! ./build.sh electron:pack >"$LOG" 2>&1; then
  fail "build failed"
fi
# build.sh can print a success line even when a step failed — trust the ✗ marks.
if grep -q "✗" "$LOG"; then
  fail "build log contains failed steps (grep '✗' in the log)"
fi
[ -d "$APP_SRC" ] || fail "expected artifact missing: $APP_SRC"

# Startup-perf contract: entry must modulepreload only vendor-react + vendor-dexie.
BAD_PRELOADS=$(grep -o 'modulepreload[^>]*href="[^"]*"' "$FRONTEND_DIR/dist/index.html" \
  | grep -v "vendor-react\|vendor-dexie" || true)
[ -z "$BAD_PRELOADS" ] || fail "startup contract violated — unexpected modulepreloads: $BAD_PRELOADS"

# Startup-perf contract: the JS the first screen waits for (entry + modulepreloads)
# stays within budget. It drifted to 3.1 MB once because nothing checked it.
STARTUP_JS_BUDGET=2400000 # bytes; the number in docs/contracts/STARTUP-PERFORMANCE.md
STARTUP_JS_BYTES=0
for f in $(grep -E '<script|modulepreload' "$FRONTEND_DIR/dist/index.html" | grep -Eo 'assets/[^"]+\.js'); do
  STARTUP_JS_BYTES=$((STARTUP_JS_BYTES + $(wc -c < "$FRONTEND_DIR/dist/$f")))
done
[ "$STARTUP_JS_BYTES" -gt 0 ] || fail "startup contract: found no startup JS in dist/index.html, so its size could not be checked"
[ "$STARTUP_JS_BYTES" -le "$STARTUP_JS_BUDGET" ] \
  || fail "startup contract violated — startup JS is $STARTUP_JS_BYTES bytes, over the $STARTUP_JS_BUDGET budget: a page or heavy library is imported statically again (see docs/contracts/STARTUP-PERFORMANCE.md)"

# Security contract (built output): no inline <script> bodies in the entry HTML.
INLINE_SCRIPTS=$(grep -Eo '<script[^>]*>' "$FRONTEND_DIR/dist/index.html" | grep -v 'src=' || true)
[ -z "$INLINE_SCRIPTS" ] || fail "security contract: inline <script> found in dist/index.html"

# The name may change; what the data folder, the saved secrets and the phone are tied to may not
# (docs/reference/APP-IDENTITY.md). Checked in the built app, not in what was asked for.
[ -d "$APP_SRC" ] || fail "expected app missing: $APP_SRC"
BUILT_ID="$(plutil -extract CFBundleIdentifier raw -o - "$APP_SRC/Contents/Info.plist")"
[ "$BUILT_ID" = "$BUNDLE_ID" ] || fail "app identity: the built app is $BUILT_ID, not $BUNDLE_ID"
node "$FRONTEND_DIR/scripts/check-app-identity.cjs" "$APP_SRC" >>"$LOG" 2>&1 \
  || fail "app identity: the built app would lose its data folder or saved secrets (docs/reference/APP-IDENTITY.md)"

# Mark as a local build BEFORE signing (so the signature covers it) — the app
# skips auto-update when this marker exists, otherwise the next official
# release would silently overwrite this custom build.
# It also says from which commit of each private repository, so the app itself tells what is in it.
INSIDE_COMMITS=""
for repo in "$FRONTEND_DIR"/src/personal_extension/*/; do
  [ -e "$repo.git" ] || continue
  INSIDE_COMMITS="$INSIDE_COMMITS${INSIDE_COMMITS:+,}$(basename "$repo"):$(git -C "$repo" rev-parse --short HEAD)"
done
printf '%s %s %s\n' "$HEAD_SHA" "$STAMP" "${INSIDE_COMMITS:-none}" > "$APP_SRC/Contents/Resources/local-build"

say "signing"
if [ "$SIGN_ID" = "$LOCAL_CERT" ]; then
  say "(if your Mac shows a window mentioning 'codesign' or a key: it is double-checking that the app may use its own ID, which was created on this computer a moment ago. Type your Mac login password and click 'Always Allow'. Nothing else on your computer is being accessed.)"
fi
codesign --deep --force --sign "$SIGN_ID" "$APP_SRC" >>"$LOG" 2>&1 || fail "codesign failed"

# ─── Install (detached swap — survives our own death if we live in the app) ──
# The previous install is kept at ~/.thinking-space/backup/ so a broken build
# never strands the user without an app. Rollback:
#   rm -rf "/Applications/<name>.app" && ditto ~/.thinking-space/backup/"<name>.app" "/Applications/<name>.app"
BACKUP_DIR="$HOME/.thinking-space/backup"
SWAP="$TMP_DIR/checkpoint-swap-$STAMP.sh"
LEFT_OVER="$FRONTEND_DIR/electron/dist"   # removed once the new app is in
if [ $MODE = build ]; then
  mkdir -p "$READY_DIR"
  mv "$APP_SRC" "$READY_DIR/$APP_NAME.app"
  rm -rf "$LEFT_OVER"
  APP_SRC="$READY_DIR/$APP_NAME.app"
  LEFT_OVER="$APP_SRC"
  SWAP="$READY_DIR/install.sh"
fi
# What to keep a copy of: the app being replaced, under this name or its old one.
PREVIOUS="$APP_DST"
[ -d "$PREVIOUS" ] || [ ${#OLD_COPIES[@]} = 0 ] || PREVIOUS="${OLD_COPIES[0]}"
PREVIOUS_NAME="$(basename "$PREVIOUS")"
{
  printf '#!/usr/bin/env bash\n'
  declare -p APP_NAMES OLD_COPIES
  declare -f app_pids stop_app
} >"$SWAP"
cat >>"$SWAP" <<EOF
set -e
exec >>"$LOG" 2>&1
stop_app
if [ -d "$PREVIOUS" ]; then
  mkdir -p "$BACKUP_DIR"
  rm -rf "$BACKUP_DIR/$PREVIOUS_NAME"
  ditto "$PREVIOUS" "$BACKUP_DIR/$PREVIOUS_NAME"
fi
# Install by staging and renaming, never by deleting first. The old
# \`rm -rf DST && ditto\` left a half-deleted app behind when macOS App
# Management blocked the write part-way (2026-10-20: a broken
# /Applications copy plus a working ~/Applications one, which then fought
# over /usr/local/bin/thinkspc with an admin prompt). Copy to a sibling
# first; only swap once the copy is complete; on any failure put the old
# app back untouched.
install_at() {
  local dst="\$1" stage="\${1%.app}.incoming.app" old="\${1%.app}.previous.app"
  rm -rf "\$stage" "\$old" 2>/dev/null || true
  ditto "$APP_SRC" "\$stage" || { rm -rf "\$stage" 2>/dev/null || true; return 1; }
  if [ -d "\$dst" ]; then
    mv "\$dst" "\$old" || { rm -rf "\$stage" 2>/dev/null || true; return 1; }
  fi
  if ! mv "\$stage" "\$dst"; then
    [ -d "\$old" ] && mv "\$old" "\$dst"
    rm -rf "\$stage" 2>/dev/null || true
    return 1
  fi
  rm -rf "\$old" 2>/dev/null || true
}
# macOS App Management can block scripted writes into /Applications on some
# machines ("Operation not permitted") — fall back to ~/Applications, which
# runs identically (docs/workflows/build-macos-local.md §4).
TARGET="$APP_DST"
if ! install_at "$APP_DST"; then
  # By itself the ship tool never makes a second copy: it says what is blocked, and the app stays as it was.
  if [ $MODE = build ]; then echo "install to $APP_DST blocked (System Settings → Privacy & Security → App Management)"; exit 3; fi
  echo "install to $APP_DST blocked (App Management TCC) — falling back to ~/Applications"
  TARGET="\$HOME/Applications/$APP_NAME.app"
  mkdir -p "\$HOME/Applications"
  install_at "\$TARGET"
fi
# The copy under the old name goes only now, with the new one in place and a backup made.
if [ \${#OLD_COPIES[@]} -gt 0 ]; then
  for old in "\${OLD_COPIES[@]}"; do
    rm -rf "\$old" || echo "could not remove \$old"
  done
fi
# Where it actually went, for the summary line.
echo "\$TARGET" > "$TMP_DIR/checkpoint-target-$STAMP"

xattr -dr com.apple.quarantine "\$TARGET" 2>/dev/null || true
# Behind everything else when nobody asked for it just now.
open \${SHIP_BEHIND:+-g} "\$TARGET"
# Clean build artifacts once the install is done — the ~GB-scale unpacked
# bundle has served its purpose and the backup lives in ~/.thinking-space.
rm -rf "$LEFT_OVER"
rm -f "$SWAP"
EOF
chmod +x "$SWAP"

node "$FRONTEND_DIR/scripts/app-identity.cjs" --record >>"$LOG" 2>&1 || say "⚠ could not write down this copy's bundle id (see the log)"

NEW_VERSION="$(defaults read "$APP_SRC/Contents/Info.plist" CFBundleShortVersionString 2>/dev/null || echo '?')"
if [ $MODE = build ]; then
  say "✓ built v$NEW_VERSION ($BRANCH@$HEAD_SHA) → $APP_SRC (not installed)"
elif [ $INSIDE_APP = 1 ]; then
  nohup "$SWAP" >/dev/null 2>&1 &
  disown
  say "✓ built v$NEW_VERSION ($BRANCH@$HEAD_SHA) — app will quit, swap, and relaunch itself now"
else
  "$SWAP"
  # Report where it really landed, and flag a second installed copy: two
  # copies fight over the thinkspc CLI (each launch points it at itself).
  ACTUAL_DST="$(cat "$TMP_DIR/checkpoint-target-$STAMP" 2>/dev/null || echo "$APP_DST")"
  rm -f "$TMP_DIR/checkpoint-target-$STAMP"
  say "✓ shipped v$NEW_VERSION ($BRANCH@$HEAD_SHA) → $ACTUAL_DST (relaunched)"
  if [ "$ACTUAL_DST" != "$APP_DST" ]; then
    say "⚠ /Applications was blocked (System Settings → Privacy & Security → App Management: allow your terminal)"
  fi
  LEFT="$(installed_copies)"
  if [ "$(printf '%s\n' "$LEFT" | grep -c .)" -gt 1 ]; then
    say "⚠ two copies installed ($(printf '%s' "$LEFT" | tr '\n' ',')) — keep one; they fight over the thinkspc CLI"
  fi
fi
say "log: $LOG"
