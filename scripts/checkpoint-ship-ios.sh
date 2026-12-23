#!/usr/bin/env bash
set -euo pipefail

# ─── checkpoint-ship-ios.sh ───────────────────────────────────────────────────
# iOS counterpart of checkpoint-ship.sh: build the iPhone app from the current
# working tree and install it onto the user's configured device over
# devicectl (USB or same-network Wi-Fi).
#
#   ./scripts/checkpoint-ship-ios.sh          # checkpoint: clean+pushed tree only
#   ./scripts/checkpoint-ship-ios.sh --dirty  # dev iteration: skip clean/pushed preflight
#   ./scripts/checkpoint-ship-ios.sh --dry    # preflight checks only, no build
#   ./scripts/checkpoint-ship-ios.sh --no-install  # build and sign only (ios-auto-renew.sh)
#
# Device selection (first match wins):
#   1. TS_IOS_DEVICE env var (device name or UDID)
#   2. ~/.thinking-space/ios-device.json  {"deviceName": "Ichigo"}
#   3. Auto-pick: exactly one paired iPhone → use it and persist the config
#
# Design constraints (mirrors checkpoint-ship.sh):
#   - Token-efficient: full xcodebuild/vite output goes to a log file; stdout
#     is a short pass/fail summary an agent reads in one glance.
#   - Touches only this repo, ~/.thinking-space, and the paired device.
#   - Unlike the Mac swap, a device install is a personal test build, so
#     --dirty is allowed for on-device iteration; the default stays strict.

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
FRONTEND_DIR="$ROOT_DIR/frontend"
IOS_PROJ="$FRONTEND_DIR/ios/App/App.xcodeproj"
LOG_DIR="$HOME/.thinking-space/logs"
TMP_DIR="$HOME/.thinking-space/tmp"
# Persistent derived data → incremental native builds (~15s instead of ~2min).
DERIVED_DIR="$TMP_DIR/ios-derived"
DEVICE_CONFIG="$HOME/.thinking-space/ios-device.json"
STAMP="$(date +%Y%m%d-%H%M%S)"
LOG="$LOG_DIR/checkpoint-ship-ios-$STAMP.log"
JQ=/usr/bin/jq

mkdir -p "$LOG_DIR" "$TMP_DIR"

say()  { echo "  $*"; }
fail() { echo "  ✗ $*" >&2; echo "  log: $LOG" >&2; exit 1; }

# Name the reason an install failed instead of guessing at it.
#
# This used to report "UNREACHABLE (same network / plugged in / unlocked?)" for
# every failure — three causes collapsed into one shrug, while the devicectl
# output sitting right there named the actual one. A locked iPad and an iPad on
# another network are different problems with different fixes, and the operator
# was left to open the log to find out which. Same rule as the app's derivation
# contract: when you find yourself explaining *why* something is missing, check
# that you measured the reason rather than inferred it from the gap.
is_profile_refusal() { grep -qi '0xe8008012\|profile cannot be installed on this device' "$1" 2>/dev/null; }
classify_install_failure() {
  local f="$1"
  if grep -qi 'DeviceLocked\|device is locked' "$f" 2>/dev/null; then
    echo "LOCKED (unlock the screen and keep it awake — Auto-Lock ▸ Never)"
  elif grep -qi 'unable to locate a device matching' "$f" 2>/dev/null; then
    echo "NOT FOUND (asleep, off this network, or unpaired)"
  elif grep -qi 'disconnected immediately after connecting' "$f" 2>/dev/null; then
    echo "DISCONNECTED (tunnel dropped mid-install — plug in over USB?)"
  elif grep -qi 'no space left\|insufficient' "$f" 2>/dev/null; then
    echo "OUT OF SPACE on the device"
  elif is_profile_refusal "$f"; then
    echo "REFUSED: the app is not signed for this device"
  else
    # Not a case above: quote it rather than guess.
    local why
    why="$(sed -n 's/.*NSLocalizedFailureReason = //p' "$f" 2>/dev/null | head -1)"
    [ -n "$why" ] || why="$(grep -m1 'ERROR' "$f" 2>/dev/null || true)"
    echo "FAILED: ${why:-no reason given, see the log}"
  fi
}

# Short form for the interim retry line, so a locked device says "unlock me"
# while there are still attempts left to benefit from it.
retry_hint() {
  local f="$1"
  if grep -qi 'DeviceLocked\|device is locked' "$f" 2>/dev/null; then
    echo "device locked — unlock it now, retrying"
  else
    echo "retrying (waking device tunnel)"
  fi
}

# ─── Shared dist lock ─────────────────────────────────────────────────────────
# The Mac and iOS checkpoint scripts both build frontend/dist (electron vs
# capacitor targets). Running them concurrently once shipped a Mac app packed
# from a capacitor-flavored dist (ERR_FILE_NOT_FOUND on ltm-app://) — so both
# scripts serialize the dist-touching phase through this mkdir lock.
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
  trap 'release_dist_lock' EXIT
}
release_dist_lock() { rmdir "$DIST_LOCK" 2>/dev/null || true; }

# Capacitor CLI needs Node >= 22; prefer Homebrew's.
export PATH="/opt/homebrew/bin:$PATH"

DIRTY=0 DRY=0 NO_INSTALL=0
for arg in "$@"; do
  case "$arg" in
    --dirty) DIRTY=1 ;;
    --dry)   DRY=1 ;;
    --no-install) NO_INSTALL=1 ;;
    *) fail "unknown flag: $arg (use --dirty, --dry or --no-install)" ;;
  esac
done

# ─── Preflight: tree state ────────────────────────────────────────────────────
cd "$ROOT_DIR"
# This copy's name and bundle id: HOME_SCREEN_NAME, BUNDLE_ID (docs/reference/APP-IDENTITY.md).
IDENTITY="$(node "$FRONTEND_DIR/scripts/app-identity.cjs" --shell 2>&1)" || fail "$IDENTITY"
eval "$IDENTITY"
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
HEAD_SHA="$(git rev-parse --short HEAD)"
TREE_LABEL="$BRANCH@$HEAD_SHA"

if [ $DIRTY = 0 ]; then
  if [ -n "$(git status --porcelain)" ]; then
    fail "working tree is dirty — commit+push first, or use --dirty for an on-device test build"
  fi
  if ! git diff --quiet "@{upstream}" HEAD 2>/dev/null; then
    fail "HEAD ($TREE_LABEL) is not pushed to its upstream — push first, or use --dirty"
  fi
else
  TREE_LABEL="$TREE_LABEL+dirty"
fi

# ─── Preflight: resolve target device ────────────────────────────────────────
DEVICES_JSON="$TMP_DIR/ios-devices-$STAMP.json"
xcrun devicectl list devices --json-output "$DEVICES_JSON" -q >/dev/null 2>&1 \
  || fail "devicectl failed — is Xcode installed?"

# Device list: TS_IOS_DEVICE (comma-separated names/UDIDs) beats the config
# file, which is {"deviceNames": ["Ichigo","Ikigai"]} (legacy singular
# "deviceName" still honored). One build installs to every listed device.
WANT_LIST="${TS_IOS_DEVICE:-}"
if [ -z "$WANT_LIST" ] && [ -f "$DEVICE_CONFIG" ]; then
  WANT_LIST="$($JQ -r 'if .deviceNames then (.deviceNames | join(",")) else (.deviceName // empty) end' "$DEVICE_CONFIG" 2>/dev/null || true)"
fi

DEVICE_NAMES=()
DEVICE_IDS=()
DEVICE_UDIDS=()
if [ -n "$WANT_LIST" ]; then
  IFS=',' read -ra WANTED <<< "$WANT_LIST"
  for WANT in "${WANTED[@]}"; do
    WANT="$(echo "$WANT" | sed 's/^ *//;s/ *$//')"
    [ -n "$WANT" ] || continue
    DEVICE_ROW="$($JQ -c --arg w "$WANT" '
      [.result.devices[]
       | select(.connectionProperties.pairingState == "paired")
       | select((.deviceProperties.name | ascii_downcase) == ($w | ascii_downcase)
                or .identifier == $w
                or (.hardwareProperties.udid // "") == $w)]
      | first // empty' "$DEVICES_JSON")"
    [ -n "$DEVICE_ROW" ] || fail "device '$WANT' not found among paired devices (xcrun devicectl list devices)"
    DEVICE_NAMES+=("$(echo "$DEVICE_ROW" | $JQ -r '.deviceProperties.name')")
    DEVICE_IDS+=("$(echo "$DEVICE_ROW" | $JQ -r '.identifier')")
    DEVICE_UDIDS+=("$(echo "$DEVICE_ROW" | $JQ -r '.hardwareProperties.udid // empty')")
  done
  [ "${#DEVICE_IDS[@]}" -gt 0 ] || fail "no devices resolved from '$WANT_LIST'"
else
  # No config: exactly one paired iPhone → adopt it and persist the choice.
  CANDIDATES="$($JQ -c '
    [.result.devices[]
     | select(.connectionProperties.pairingState == "paired")
     | select(.hardwareProperties.deviceType == "iPhone")]' "$DEVICES_JSON")"
  COUNT="$(echo "$CANDIDATES" | $JQ 'length')"
  [ "$COUNT" = "1" ] || fail "no device configured — set one with: echo '{\"deviceNames\": [\"<name>\"]}' > $DEVICE_CONFIG (paired iPhones found: $COUNT)"
  DEVICE_ROW="$(echo "$CANDIDATES" | $JQ -c '.[0]')"
  DEVICE_NAMES+=("$(echo "$DEVICE_ROW" | $JQ -r '.deviceProperties.name')")
  DEVICE_IDS+=("$(echo "$DEVICE_ROW" | $JQ -r '.identifier')")
  DEVICE_UDIDS+=("$(echo "$DEVICE_ROW" | $JQ -r '.hardwareProperties.udid // empty')")
  $JQ -n --arg n "${DEVICE_NAMES[0]}" '{deviceNames: [$n]}' > "$DEVICE_CONFIG"
  say "adopted sole paired iPhone as default device (saved to $DEVICE_CONFIG)"
fi
rm -f "$DEVICES_JSON"

say "checkpoint-ios $TREE_LABEL  devices=$(IFS=','; echo "${DEVICE_NAMES[*]}")"

if [ $DRY = 1 ]; then
  say "✓ preflight ok (dry run — no build)"
  exit 0
fi

# ─── Preflight: on a locked Mac, Xcode must not reach for the account ────────
# It would delete the Apple ID; ios-signing-guard.sh says why. Only renewing a
# profile needs the account. While every device's own profile still lasts a day,
# the app is built with signing off and signed here with those (WITHOUT_ACCOUNT).
GUARD_SCRIPT="$ROOT_DIR/scripts/ios-signing-guard.sh"
APP_PATH="$DERIVED_DIR/Build/Products/Release-iphoneos/App.app"
. "$ROOT_DIR/scripts/ios-signing-lib.sh"
WITHOUT_ACCOUNT=0
# The renewal job looks after this device: what cannot be done now, it does when it can.
job_covers() {  # <udid>
  launchctl print "gui/$(id -u)/com.thinkingspace.ios-auto-renew" >/dev/null 2>&1 \
    && $JQ -e --arg b "$BUNDLE_ID" --arg u "$1" 'any(.apps[]; .bundle == $b and (.devices | index($u)))' \
      "$HOME/.thinking-space/ios-auto-renew.json" >/dev/null 2>&1
}
build_without_account() {  # <why the account is out of reach>
  local u prof i any=""
  # The renewal job builds to get new profiles, which nothing but the account can give.
  [ $NO_INSTALL = 0 ] || fail "$1 — signing now would sign Xcode out. Unlock it and run this again"
  # Entitlements of the app's own would be lost: sign_unsigned takes the profile's.
  [ -z "$(find "$FRONTEND_DIR/ios/App/App" -name '*.entitlements' -print -quit)" ] \
    || fail "$1, and the app has entitlements only Xcode can sign with. Unlock it and run this again"
  for i in "${!DEVICE_UDIDS[@]}"; do
    u="${DEVICE_UDIDS[$i]}"
    prof="$(best_profile "$BUNDLE_ID" "$u" "$APP_PATH")"
    any="$any$prof"
    [ "$(good_until "$prof" "$u")" -gt "$(date +%s)" ] || job_covers "$u" \
      || fail "$1, and the profile for ${DEVICE_NAMES[$i]} must be renewed, which needs it unlocked. Unlock it and run this again"
    keep_profile "$BUNDLE_ID" "$u" "$APP_PATH" || true
  done
  [ -n "$any" ] || fail "$1, and no device has a profile to sign with. Unlock it and run this again"
  say "$1 — building without Xcode's account, with the profile each device has"
  WITHOUT_ACCOUNT=1
  # A folder of its own, so that Xcode never takes this app for one that it signed.
  local packages="$DERIVED_DIR/SourcePackages"
  DERIVED_DIR="$TMP_DIR/ios-derived-unsigned"
  APP_PATH="$DERIVED_DIR/Build/Products/Release-iphoneos/App.app"
  if [ ! -d "$DERIVED_DIR/SourcePackages" ] && [ -d "$packages" ]; then
    mkdir -p "$DERIVED_DIR" && cp -Rc "$packages" "$DERIVED_DIR/" 2>/dev/null || true
  fi
}
GUARD_WHY="$("$GUARD_SCRIPT" 2>&1)" || build_without_account "$GUARD_WHY"

# ─── Build: web bundle + cap sync ────────────────────────────────────────────
say "building web bundle + cap sync (log: $LOG)"
acquire_dist_lock
(cd "$FRONTEND_DIR" && npm run build:ios) >"$LOG" 2>&1 || fail "web build / cap sync failed"

# Security contract (built output): no inline <script> bodies in the entry HTML.
INLINE_SCRIPTS=$(grep -Eo '<script[^>]*>' "$FRONTEND_DIR/dist/index.html" | grep -v 'src=' || true)
[ -z "$INLINE_SCRIPTS" ] || fail "security contract: inline <script> found in dist/index.html"

# cap sync copied dist into ios/App/App/public — dist is free for other builds
# while xcodebuild runs (it never reads frontend/dist).
release_dist_lock
trap - EXIT

# ─── Build: native app (Release, automatic signing) ──────────────────────────
# generic/platform=iOS builds a signed device binary without requiring the
# device to be reachable during the build — only the install step needs it.
#
# The version is read from frontend/package.json and passed in as a build
# setting rather than trusted from the Xcode project. MARKETING_VERSION is a
# hand-edited literal in project.pbxproj, so it silently fell behind: it said
# 2.6.0 for two months of ships while the Mac (which takes its version from
# package.json) said 2.8.0, and every iOS summary reported a version that had
# not been true since June. Deriving it here makes drift impossible without
# rewriting a tracked file mid-ship, which would leave the tree dirty for the
# next run.
#
# The pbxproj literal still matters for plain Xcode GUI builds, which get no
# override — and nothing here can keep it in step without dirtying the tree.
# So parity is asserted in the test suite instead (iosVersionParity.test.ts):
# it drifted to 2.8.0 while package.json said 2.9.2, and a comment claiming it
# was kept in step is precisely why nobody looked.
# ─── Profile renewal window ──────────────────────────────────────────────────
# Free-provisioning profiles live 7 days, and -allowProvisioningUpdates mints a
# new one ONLY when no valid cached profile exists. So an ordinary ship silently
# re-embeds the existing profile and inherits its original expiry: on 2026-08-23
# two ships in one evening both shipped a profile minted on 08-17, and the app
# died on every device hours later with no warning.
#
# Reuse is still the right default — it holds minting to ~1 per app per 7 days
# instead of 1 per ship. The cache is cleared only inside the expiry window, so
# exactly one mint happens per profile lifetime: the floor a 7-day profile
# allows. (Apple's documented free-tier quota covers registering App IDs, not
# regenerating a profile for one already registered, but that is unverified
# here — so the design stays at the floor and logs every mint it triggers.)
#
# The decision lives in ios-profile-watch.sh --prepare-mint so it can be tested
# against fixtures rather than first running for real the day a profile lapses.
PROFILE_STATE="$HOME/.thinking-space/ios-profile-state.json"
WATCH_SCRIPT="$ROOT_DIR/scripts/ios-profile-watch.sh"
PROFILE_BACKUP=""
PROFILE_ORIGIN=""
FORCED_MINT=0

if [ $WITHOUT_ACCOUNT = 0 ] && [ -x "$WATCH_SCRIPT" ]; then
  # Tab-delimited: the cached profile path contains spaces, so plain word
  # splitting would truncate it and the restore-on-failure would miss.
  # Pass the devices that have no lasting profile of their own. Asking for one
  # profile covering all of them re-minted on every ship and still came back
  # covering one (2026-12-13); each device's own is kept and signed with below.
  DUE=$(( $(date +%s) + (${TS_IOS_RENEW_WINDOW_DAYS:-2} + 1) * 86400 ))
  UDID_CSV=""
  for U in "${DEVICE_UDIDS[@]}"; do
    keep_profile "$BUNDLE_ID" "$U" "$APP_PATH" || true
    PROF="$(best_profile "$BUNDLE_ID" "$U" "$APP_PATH")"
    [ -n "$PROF" ] && [ "$(good_until "$PROF" "$U")" -gt "$DUE" ] || UDID_CSV="${UDID_CSV:+$UDID_CSV,}$U"
  done
  IFS=$'\t' read -r PM_STATUS PM_A PM_B PM_C PM_D <<< "$("$WATCH_SCRIPT" --prepare-mint "$BUNDLE_ID" "$UDID_CSV" 2>/dev/null || echo none)"
  case "${PM_STATUS:-none}" in
    mint)
      PROFILE_BACKUP="$PM_B"
      PROFILE_ORIGIN="$PM_C"
      FORCED_MINT=1
      case "${PM_D:-}" in
        devices:*) say "profile is missing ${PM_D#devices:} — cleared cache to re-mint" ;;
        *)         say "profile ${PM_A}d left — cleared cache to force a fresh mint" ;;
      esac
      ;;
    floor) say "profile ${PM_A}d left but minted ${PM_B}d ago — reusing (mint floor)" ;;
    ok)    say "profile ok (${PM_A}d left)" ;;
    *)     say "no cached profile for $BUNDLE_ID — xcodebuild will mint one" ;;
  esac
fi

# Checked again: the web build above is long enough for the Mac to lock.
[ $WITHOUT_ACCOUNT = 1 ] || GUARD_WHY="$("$GUARD_SCRIPT" 2>&1)" || {
  [ -n "$PROFILE_BACKUP" ] && cp "$PROFILE_BACKUP" "$PROFILE_ORIGIN" 2>/dev/null || true
  FORCED_MINT=0 UDID_CSV=""
  build_without_account "$GUARD_WHY"
}
say "building native app (xcodebuild Release)"
APP_VERSION="$($JQ -r '.version // empty' "$FRONTEND_DIR/package.json")"
[ -n "$APP_VERSION" ] || fail "could not read version from $FRONTEND_DIR/package.json"
# Build number from the build's own clock: `YYYYMMDD.HHMM`, two period-separated
# integers (the shape CFBundleVersion wants), monotonic by construction. It was
# pinned at 1 forever, which made two builds of the same marketing version
# indistinguishable on the device — the exact confusion this pair of settings
# exists to prevent. Minute resolution, because that is the floor on how often
# a ship can complete.
BUILD_NUMBER="$(date +%Y%m%d.%H%M)"
# caffeinate -d: the idle timer must not lock the screen while this signs.
# Name the device that needs a profile. With a generic destination Xcode picks
# which device the new profile covers itself, and it kept picking the iPhone
# while the iPad's copy ran out (2026-12-20). A profile covers one device, so
# when several are due the first is named and ios-auto-renew.sh, which builds
# per device, renews the rest on its own runs.
DESTINATION='generic/platform=iOS'
if [ -n "${UDID_CSV:-}" ]; then
  DESTINATION="id=${UDID_CSV%%,*}"
  case "$UDID_CSV" in *,*) say "several devices need a profile — this build renews ${UDID_CSV%%,*}; the renewal job does the others" ;; esac
fi
SIGNING=(-allowProvisioningUpdates)
[ $WITHOUT_ACCOUNT = 0 ] || SIGNING=(CODE_SIGNING_ALLOWED=NO)
caffeinate -dis xcodebuild \
  -project "$IOS_PROJ" \
  -scheme App \
  -configuration Release \
  -destination "$DESTINATION" \
  -derivedDataPath "$DERIVED_DIR" \
  "${SIGNING[@]}" \
  MARKETING_VERSION="$APP_VERSION" \
  CURRENT_PROJECT_VERSION="$BUILD_NUMBER" \
  build >>"$LOG" 2>&1 || {
    # A cleared cache plus a failed build would leave nothing to sign with, so
    # put the old profile back before reporting. It may still have days on it.
    if [ -n "$PROFILE_BACKUP" ] && [ -f "$PROFILE_BACKUP" ]; then
      mkdir -p "$(dirname "$PROFILE_ORIGIN")" 2>/dev/null || true
      cp "$PROFILE_BACKUP" "$PROFILE_ORIGIN" 2>/dev/null || true
      say "restored the previous profile after the failed build"
    fi
    fail "xcodebuild failed"
  }

[ -d "$APP_PATH" ] || fail "expected artifact missing: $APP_PATH"
if [ $WITHOUT_ACCOUNT = 1 ]; then
  # With one device's profile, run out or not; the others get their own copy below.
  for U in "${DEVICE_UDIDS[@]}"; do
    PROF="$(best_profile "$BUNDLE_ID" "$U" "$APP_PATH")"
    [ -z "$PROF" ] || break
  done
  sign_unsigned "$APP_PATH" "$PROF" \
    || fail "could not sign the app without Xcode's account. Unlock the Mac and run this again"
fi
# The app's data on the phone lives under its bundle id: another one would install a second, empty app.
BUILT_ID="$(plutil -extract CFBundleIdentifier raw -o - "$APP_PATH/Info.plist")"
[ "$BUILT_ID" = "$BUNDLE_ID" ] || fail "app identity: the built app is $BUILT_ID, not $BUNDLE_ID"
BUILT_NAME="$(plutil -extract CFBundleDisplayName raw -o - "$APP_PATH/Info.plist")"
[ "$BUILT_NAME" = "$HOME_SCREEN_NAME" ] || fail "app identity: the built app is called '$BUILT_NAME', not '$HOME_SCREEN_NAME'"

# ─── Install + relaunch on each device ───────────────────────────────────────
# Needs each device on USB or the same Wi-Fi as this Mac. The first wireless
# contact often hits a cold CoreDevice tunnel ("connection reset by peer") —
# the attempt itself wakes it, so retry a few times before giving up.
# Multi-device contract: the ship succeeds if AT LEAST ONE device took the
# install; unreachable extras are reported, never block the checkpoint.
MARKETING_VERSION="$(defaults read "$APP_PATH/Info.plist" CFBundleShortVersionString 2>/dev/null || echo '?')"
BUILD_VERSION="$(defaults read "$APP_PATH/Info.plist" CFBundleVersion 2>/dev/null || echo '?')"
ANY_INSTALLED=0
RESULTS=()
[ $NO_INSTALL = 1 ] && { ANY_INSTALLED=1; RESULTS+=("built only, not installed"); }
[ $NO_INSTALL = 1 ] || keep_shipped "$BUNDLE_ID" "$APP_PATH" || fail "could not keep a copy of the app for its renewals"
LEFT_TO_JOB=0
for i in "${!DEVICE_IDS[@]}"; do
  [ $NO_INSTALL = 1 ] && break
  DEVICE_NAME="${DEVICE_NAMES[$i]}"
  DEVICE_ID="${DEVICE_IDS[$i]}"
  UDID="${DEVICE_UDIDS[$i]}"
  # The build carries one profile; a device it does not cover gets its own copy.
  keep_profile "$BUNDLE_ID" "$UDID" "$APP_PATH" || true
  DEVICE_APP="$APP_PATH"
  if [ "$(good_until "$APP_PATH/embedded.mobileprovision" "$UDID")" -le "$(date +%s)" ]; then
    PROF="$(best_profile "$BUNDLE_ID" "$UDID" "$APP_PATH")"
    DEVICE_APP="$TMP_DIR/ios-ship/$UDID/App.app"
    if [ -z "$PROF" ] || [ "$(good_until "$PROF" "$UDID")" -le "$(date +%s)" ]; then
      if job_covers "$UDID"; then
        LEFT_TO_JOB=1
        RESULTS+=("$DEVICE_NAME: WAITS for a new profile — the renewal job gets one and installs this when the Mac is in use")
        continue
      fi
      RESULTS+=("$DEVICE_NAME: NOT INSTALLED (Apple's profile does not cover it, and none is kept for it)")
      continue
    elif ! sign_for_device "$APP_PATH" "$PROF" "$DEVICE_APP"; then
      RESULTS+=("$DEVICE_NAME: NOT INSTALLED (could not sign its own copy)")
      continue
    fi
    say "signed a copy for $DEVICE_NAME with its own profile"
  fi
  say "installing to $DEVICE_NAME"
  # Kill the app if it's running BEFORE replacing it. Installing over a live
  # process is what left iPads (which get relaunched every ship, so the app
  # is always running) with a dead "app no longer available" icon that only
  # a manual Xcode install cleared. Best-effort: no-op when not running.
  # Process rows are "PID /path/.../App.app/App" — the bundle DIRECTORY is
  # App.app (xcode product name), not the bundle id, so match the suffix.
  # `|| true` is load-bearing: under `set -euo pipefail` a failing probe (device
  # asleep, tunnel cold) makes the substitution nonzero and kills the whole ship
  # here — before any install, with no summary and no ✗. It cost one silent
  # iPad-shaped hole in a checkpoint. This lookup is best-effort by design.
  PID="$(xcrun devicectl device info processes --device "$DEVICE_ID" 2>/dev/null \
    | awk '$2 ~ /\/App\.app\/App$/ {print $1; exit}')" || true
  if [ -n "$PID" ]; then
    xcrun devicectl device process signal --device "$DEVICE_ID" --pid "$PID" --signal SIGKILL >>"$LOG" 2>&1 || true
    sleep 1
  fi
  INSTALLED=0
  # Each attempt's output goes to a scratch file first so the failure can be
  # classified, then straight into the log. Appending directly to $LOG would
  # mean scraping a shared, ever-growing file to find out what just happened.
  INSTALL_OUT="$TMP_DIR/install-$DEVICE_ID.out"
  for attempt in 1 2 3 4; do
    if xcrun devicectl device install app --device "$DEVICE_ID" "$DEVICE_APP" >"$INSTALL_OUT" 2>&1; then
      cat "$INSTALL_OUT" >>"$LOG"
      INSTALLED=1
      break
    fi
    cat "$INSTALL_OUT" >>"$LOG"
    is_profile_refusal "$INSTALL_OUT" && break  # trying again changes nothing
    say "install attempt $attempt failed — $(retry_hint "$INSTALL_OUT")…"
    sleep $((attempt * 3))
  done
  if [ $INSTALLED = 1 ]; then
    ANY_INSTALLED=1
    # Tell ios-auto-renew.sh what this device holds now, and drop any older copy
    # it was waiting to install, which would otherwise replace this build.
    EXP_EPOCH="$(good_until "$DEVICE_APP/embedded.mobileprovision" "$UDID")"
    RENEW_STATE="$HOME/.thinking-space/ios-auto-renew-state.json"
    RENEW_PREV="$(cat "$RENEW_STATE" 2>/dev/null || echo '{}')"
    echo "$RENEW_PREV" | $JQ -c --arg b "$BUNDLE_ID" --arg u "$UDID" --arg v "$EXP_EPOCH" --arg n "$(app_build "$DEVICE_APP")" \
      '.[$b] = ((.[$b] // {}) + {("device:" + $u): $v, ("build:" + $u): $n})' > "$RENEW_STATE.tmp" && mv "$RENEW_STATE.tmp" "$RENEW_STATE"
    rm -rf "$READY_DIR/$BUNDLE_ID/$UDID"
    # Best-effort relaunch so the new build is what's on screen. Fails
    # quietly if the device is locked — the install already succeeded.
    if xcrun devicectl device process launch --terminate-existing \
        --device "$DEVICE_ID" "$BUNDLE_ID" >>"$LOG" 2>&1; then
      RESULTS+=("$DEVICE_NAME: relaunched, good until $(date -r "$EXP_EPOCH" "+%a %b %e")")
    else
      RESULTS+=("$DEVICE_NAME: installed, good until $(date -r "$EXP_EPOCH" "+%a %b %e") (launch it manually — device likely locked)")
    fi
  elif ! is_profile_refusal "$INSTALL_OUT" && job_covers "$UDID" \
    && rm -rf "$READY_DIR/$BUNDLE_ID/$UDID" && mkdir -p "$READY_DIR/$BUNDLE_ID/$UDID" \
    && ditto "$DEVICE_APP" "$READY_DIR/$BUNDLE_ID/$UDID/App.app"; then
    LEFT_TO_JOB=1
    RESULTS+=("$DEVICE_NAME: WAITS — the renewal job installs it when the device can take it. Now: $(classify_install_failure "$INSTALL_OUT")")
  else
    RESULTS+=("$DEVICE_NAME: $(classify_install_failure "$INSTALL_OUT")")
  fi
done

node "$FRONTEND_DIR/scripts/app-identity.cjs" --record >>"$LOG" 2>&1 || true
[ $ANY_INSTALLED = 1 ] || [ $LEFT_TO_JOB = 1 ] || fail "install failed on every device — ${RESULTS[*]}"

# Profile expiry belongs in the summary. It was invisible until the day it
# bit, so record what actually got embedded and how long it has left.
NEW_DAYS="none"
[ -x "$WATCH_SCRIPT" ] && NEW_DAYS="$("$WATCH_SCRIPT" --days-left "$BUNDLE_ID" 2>/dev/null || echo none)"
if [ $FORCED_MINT = 1 ]; then
  mkdir -p "$(dirname "$PROFILE_STATE")"
  PREV_STATE="{}"
  [ -f "$PROFILE_STATE" ] && PREV_STATE="$(cat "$PROFILE_STATE" 2>/dev/null || echo '{}')"
  echo "$PREV_STATE" | $JQ -c --arg b "$BUNDLE_ID" --arg t "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
    '.[$b] = ((.[$b] // {}) + {lastMint: $t})' > "$PROFILE_STATE"
  rm -f "$PROFILE_BACKUP"
fi

say "✓ $([ $ANY_INSTALLED = 1 ] && echo shipped || echo 'built, not installed yet:') v$MARKETING_VERSION build $BUILD_VERSION ($TREE_LABEL)"
for r in "${RESULTS[@]}"; do say "  $r"; done
if [ "$NEW_DAYS" = none ]; then
  say "  profile: expiry unknown"
else
  say "  profile: ${NEW_DAYS}d left$([ $FORCED_MINT = 1 ] && echo ' (freshly minted)')"
fi
say "log: $LOG"
