#!/usr/bin/env bash
set -euo pipefail

# ─── ios-auto-renew.sh ────────────────────────────────────────────────────────
# Keep free-provisioning iOS apps alive without anyone remembering to rebuild.
# A launchd job, every 2 minutes, so that a device waiting for an unlock is caught
# while it is in use; most runs do nothing.
#
#   ./scripts/ios-auto-renew.sh                  # run once now (what launchd runs)
#   ./scripts/ios-auto-renew.sh --status         # show what a run would do, change nothing
#   ./scripts/ios-auto-renew.sh --install-agent  # install the launchd job
#   ./scripts/ios-auto-renew.sh --installed <bundle> <udid> <signed .app>
#       for an app's own build script, right after it installed the app: renewals
#       put this very copy back, and not what its folder holds by then
#
# Apps come from ~/.thinking-space/ios-auto-renew.json — local, never committed,
# because it names other projects' absolute paths and device UDIDs:
#   {"apps": [{
#      "bundle":  "com.anurag.thinking-space",
#      "cmd":     ["/abs/path/scripts/checkpoint-ship-ios.sh", "--dirty", "--no-install"],
#      "app":     "/abs/path/to/Built.app",      # where cmd leaves the .app
#      "devices": ["<udid>", ...],               # every device it must reach
#      "mintsItself": true                       # cmd runs --prepare-mint itself
#   }]}
# cmd only builds and signs. It is run once per device, with that device's UDID in
# TS_IOS_DEVICE and DEVICE_ID.
#
# Each device is handled alone, because Xcode often mints a profile that covers
# only one of them: every Thinking Space profile from 2026-12-04 to 12-13 did. So
# each device gets its own signed copy of the app in ~/.thinking-space/ios-ready,
# and the two halves of a renewal wait for what each one needs:
#
#   SIGN     needs the Mac unlocked with someone at it (ios-signing-guard.sh: on
#            a locked Mac it signs Xcode out). Starts with 3 days still left.
#            The app that is signed is the one last shipped (ios-shipped), never
#            what was built here: that build only makes Xcode mint a profile.
#   DELIVER  needs only the device on this network, also for a ship that did not
#            reach it. Locked is its normal state
#            and is fine, with one exception: when Apple's developer image is not
#            loaded on it, that takes one moment with the device unlocked.
#
# Success is judged from the signed copy's embedded.mobileprovision, never from
# Xcode's cache, and recorded per device only when the install succeeded.
# The one thing this cannot fix is a signed-out Xcode; that fails loudly here.

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WATCH="$ROOT_DIR/scripts/ios-profile-watch.sh"
CONFIG="${TS_IOS_RENEW_CONFIG:-$HOME/.thinking-space/ios-auto-renew.json}"
STATE="${TS_IOS_RENEW_STATE:-$HOME/.thinking-space/ios-auto-renew-state.json}"
PROFILE_STATE="$HOME/.thinking-space/ios-profile-state.json"
LOG_DIR="$HOME/.thinking-space/logs"
LOCK_DIR="$HOME/.thinking-space/tmp/ios-auto-renew.lock"
JQ=/usr/bin/jq
# Same knobs as the watcher, so "due" here means what it means there.
# Wider than the watcher's own defaults: renewing with 3 days in hand leaves days,
# not hours, to find the Mac in use and the devices home.
export TS_IOS_RENEW_WINDOW_DAYS="${TS_IOS_RENEW_WINDOW_DAYS:-3}"
export TS_IOS_MIN_MINT_INTERVAL_DAYS="${TS_IOS_MIN_MINT_INTERVAL_DAYS:-3}"
RENEW_WINDOW_DAYS="$TS_IOS_RENEW_WINDOW_DAYS"
GUARD="$ROOT_DIR/scripts/ios-signing-guard.sh"
# Profile helpers, per-device signing and where copies wait, shared with the ship script.
. "$ROOT_DIR/scripts/ios-signing-lib.sh"
# After a failed build, wait this long before another, and say it once a day.
RETRY_SECONDS=$((3 * 3600))
RENOTIFY_SECONDS=$((20 * 3600))
MODE=run
case "${1:-}" in
  "")              MODE=run ;;
  --status)        MODE=status ;;
  --install-agent) MODE=install-agent ;;
  --installed)
    [ $# = 4 ] && [ -d "$4" ] || { echo "use: --installed <bundle> <udid> <signed .app>" >&2; exit 2; }
    [ "$(profile_bundle "$4/embedded.mobileprovision")" = "$2" ] || { echo "$4 is not signed as $2" >&2; exit 1; }
    keep_shipped "$2" "$4" && record_installed "$2" "$3" "$4" || { echo "$4 is not signed for $3" >&2; exit 1; }
    echo "  ✓ kept for renewals: $(basename "$4")"; exit 0 ;;
  *) echo "unknown flag: $1 (use --status, --install-agent, --installed)" >&2; exit 2 ;;
esac

if [ "$MODE" = install-agent ]; then
  # Generated, not committed: absolute paths and this machine's PATH (nvm node
  # for the web build, homebrew for xcodegen) — launchd's default PATH has neither.
  SELF="$ROOT_DIR/scripts/$(basename "$0")"
  LABEL="com.thinkingspace.ios-auto-renew"
  AGENT_DIR="$HOME/Library/LaunchAgents"
  AGENT_LOGS="$HOME/Library/Application Support/thinking-space/launchd-logs"
  NODE_BIN="$(dirname "$(command -v node 2>/dev/null || echo /usr/local/bin/node)")"
  AGENT_PATH="$NODE_BIN:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
  mkdir -p "$AGENT_DIR" "$AGENT_LOGS"
  cat > "$AGENT_DIR/$LABEL.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$SELF</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$AGENT_PATH</string><key>TS_IOS_QUIET</key><string>1</string></dict>
  <key>StartInterval</key><integer>120</integer>
  <key>StandardOutPath</key><string>$AGENT_LOGS/$LABEL.out.log</string>
  <key>StandardErrorPath</key><string>$AGENT_LOGS/$LABEL.err.log</string>
</dict>
</plist>
PLIST
  /usr/bin/plutil -lint "$AGENT_DIR/$LABEL.plist" >/dev/null || { echo "  ✗ generated plist is malformed" >&2; exit 1; }
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$AGENT_DIR/$LABEL.plist" || { echo "  ✗ launchctl bootstrap failed" >&2; exit 1; }
  echo "  ✓ installed $LABEL (every 2 minutes; signs only while the Mac is in use)"
  echo "    remove with: launchctl bootout gui/\$(id -u)/$LABEL && rm $AGENT_DIR/$LABEL.plist"
  exit 0
fi

[ -f "$CONFIG" ] || { echo "  ✗ no config at $CONFIG" >&2; exit 1; }

# What a device's app waits for or what happened to it, for the app's Settings (This Mac): the last words with when
# they began, and a log that gets a line only when they change.
NOTES="$HOME/.thinking-space/logs/this-mac/ios-renew.log"
NAME="" U=""
say() {
  echo "  $*"
  [ "$MODE" = run ] && [ -n "$NAME" ] && [[ "$*" = "$NAME: "* ]] || return 0
  local words="${*#"$NAME: "}"; words="${words%% (log: *}"
  # Why it failed says more than that it rests after it.
  [[ "$words" != *"the last build failed"* ]] && [ "$words" != "$(state_get "$BUNDLE" "says:$U")" ] || return 0
  case "$words" in
    ✗*) [ "$(state_get "$BUNDLE" "bad:$U")" -gt 0 ] 2>/dev/null || state_set "$BUNDLE" "bad:$U" "$NOW" ;;
    ✓*) state_set "$BUNDLE" "bad:$U" 0 ;;
  esac
  state_set "$BUNDLE" "says:$U" "$words"; state_set "$BUNDLE" "since:$U" "$NOW"
  mkdir -p "$(dirname "$NOTES")" && echo "$(date '+%Y-%m-%d %H:%M:%S') $NAME: $words" >> "$NOTES"
}
notify() { [ "$MODE" = run ] && "$WATCH" --notify "$1" >/dev/null 2>&1 || true; }

fmt_day() { date -r "$1" "+%a %b %e"; }

state_get() { $JQ -r --arg b "$1" --arg k "$2" '.[$b][$k] // empty' "$STATE" 2>/dev/null || true; }
state_set() {
  local prev="{}"
  [ -f "$STATE" ] && prev="$(cat "$STATE" 2>/dev/null || echo '{}')"
  echo "$prev" | $JQ -c --arg b "$1" --arg k "$2" --arg v "$3" '.[$b] = ((.[$b] // {}) + {($k): $v})' > "$STATE.tmp" && mv "$STATE.tmp" "$STATE"
}

# Devices this Mac knows: "udid <tab> state <tab> name". "unavailable" is away.
list_devices() {
  local out; out="$(mktemp)"
  xcrun devicectl list devices --json-output "$out" -q >/dev/null 2>&1 || true
  $JQ -r '.result.devices[]? | [.hardwareProperties.udid, .connectionProperties.tunnelState, .deviceProperties.name] | @tsv' "$out" 2>/dev/null || true
  rm -f "$out"
}
device_field() { printf '%s\n' "$DEVICES" | awk -F'\t' -v u="$1" -v n="$2" '$1 == u {print $n; exit}'; }
device_name() { local n; n="$(device_field "$1" 3)"; echo "${n:-$1}"; }
is_reachable() { local s; s="$(device_field "$1" 2)"; [ -n "$s" ] && [ "$s" != unavailable ]; }
# Installing closes the app, so wait until the device is locked, not in a hand.
device_locked() {
  local out; out="$(xcrun devicectl -t 30 device info lockState --device "$1" 2>/dev/null || true)"
  case "$out" in *'passcodeRequired: true'*) return 0 ;; *) return 1 ;; esac
}
if [ "$MODE" = run ]; then
  mkdir -p "$(dirname "$LOCK_DIR")" "$LOG_DIR"
  mkdir "$LOCK_DIR" 2>/dev/null || { say "another renewal is running — skipping"; exit 0; }
  trap 'rmdir "$LOCK_DIR" 2>/dev/null || true' EXIT
fi

NOW="$(date +%s)"
# "Try now" in Settings: a build that failed is not rested for this once.
ASKED="$HOME/.thinking-space/this-mac/renew-now"
if [ "$MODE" = run ] && [ -e "$ASKED" ]; then rm -f "$ASKED"; RETRY_SECONDS=0; fi
COUNT="$($JQ '.apps | length' "$CONFIG")"
DEVICES="$(list_devices)"
REPORT=()

# Say a problem once a day, not on every run.
complain() {  # <bundle> <udid> <message>
  local said; said="$(state_get "$1" "said:$2")"
  [ $((NOW - ${said:-0})) -ge "$RENOTIFY_SECONDS" ] || return 0
  state_set "$1" "said:$2" "$NOW"
  REPORT+=("$3")
}

deliver() {  # sets HAS on success
  local out told
  is_reachable "$U" || { say "$NAME: ready, waiting — not on this network"; return 0; }
  # Still works there? Then wait until nobody is holding it.
  [ "$HAS" -le "$NOW" ] || device_locked "$U" || { say "$NAME: ready, waiting — in use"; return 0; }
  [ "$MODE" = status ] && { say "$NAME: WOULD INSTALL"; return 0; }
  if out="$(xcrun devicectl -t 180 device install app --device "$U" "$READY" 2>&1)"; then
    HAS="$READY_EXP"
    told="$(state_get "$BUNDLE" "said:$U")"  # read first: recording the install clears it
    record_installed "$BUNDLE" "$U" "$READY"  # and the copy goes: it must never land on top of a newer ship
    say "$NAME: ✓ installed — good until $(fmt_day "$HAS")"
    # No message when all is well; one when something that was complained of works again.
    [ "${told:-0}" -eq 0 ] || REPORT+=("✅ *$NAME* works again — good until $(fmt_day "$HAS")")
    return 0
  fi
  case "$out" in
    *[Ll]ocked*|*"developer disk image"*|*"DDI metadata"*) out="Apple's developer image is not loaded on it; unlock it once on this Wi-Fi" ;;
    *) out="$(printf '%s\n' "$out" | grep -m1 ERROR || echo "install failed")" ;;
  esac
  say "$NAME: ready, waiting — $out"
  [ "$HAS" -gt $((NOW + 86400)) ] || complain "$BUNDLE" "$U" "📱 *$NAME* is built but cannot be installed: $out"
}

sign() {  # builds, and leaves this device's signed copy at READY
  local why last log rc=0 pm backup="" origin="" minted=0 prof result prev ship_log source="$APP"
  why="$("$GUARD" --present 2>&1)" || { say "$NAME: due, waiting — $why"; return 1; }
  last="$(state_get "$BUNDLE" "failed:$U")"
  # A run typed by a person (stdout is a terminal) never waits.
  if [ ! -t 1 ] && [ $((NOW - ${last:-0})) -lt "$RETRY_SECONDS" ]; then
    say "$NAME: due, waiting — the last build failed less than 3 hours ago"; return 1
  fi
  [ "$MODE" = status ] && { say "$NAME: WOULD BUILD"; return 1; }

  say "$NAME: building"
  log="$LOG_DIR/ios-auto-renew-$(date +%Y%m%d-%H%M%S)-$BUNDLE.log"
  if [ "$SELF_MINT" != true ]; then
    IFS=$'\t' read -r pm _ backup origin _ <<< "$("$WATCH" --prepare-mint "$BUNDLE" "$U" 2>/dev/null || echo none)"
    [ "$pm" = mint ] && minted=1
  fi
  # caffeinate -d: the idle timer must not lock the screen while this signs.
  TS_IOS_DEVICE="$U" DEVICE_ID="$U" caffeinate -dis "${CMD[@]}" >>"$log" 2>&1 || rc=$?
  # Never leave the cache empty: a failed mint gets the old profile back.
  if [ $minted = 1 ] && ! "$WATCH" --path-for "$BUNDLE" >/dev/null 2>&1; then
    mkdir -p "$(dirname "$origin")"; cp "$backup" "$origin"; minted=0
  fi
  # Same ledger the ship writes, so the mint floor sees renewals made here.
  if [ $minted = 1 ]; then
    prev="{}"; [ -f "$PROFILE_STATE" ] && prev="$(cat "$PROFILE_STATE")"
    echo "$prev" | $JQ -c --arg b "$BUNDLE" --arg t "$(date -u +%Y-%m-%dT%H:%M:%SZ)" '.[$b] = ((.[$b] // {}) + {lastMint: $t})' > "$PROFILE_STATE"
    rm -f "$backup"
  fi

  # Judged by the profile, not by rc: an open Xcode window can mint one while the
  # command-line build fails, and the last good build can carry it.
  prof="$(best_profile "$BUNDLE" "$U" "$APP")"
  [ ! -d "$SHIPPED" ] || source="$SHIPPED"
  if [ -n "$prof" ] && [ "$(good_until "$prof" "$U")" -gt "$DUE" ] && sign_for_device "$source" "$prof" "$READY"; then
    keep_profile "$BUNDLE" "$U" "$APP" || true
    state_set "$BUNDLE" "failed:$U" 0
    return 0
  fi
  ship_log="$(sed -n 's/^ *log: //p' "$log" 2>/dev/null | tail -1)"
  if grep -q "No Accounts" "$log" "${ship_log:-$log}" 2>/dev/null; then
    result="Xcode is signed out (Xcode ▸ Settings ▸ Accounts)"
  elif [ "$rc" != 0 ]; then result="build failed (exit $rc)"
  elif [ -z "$prof" ]; then result="Xcode made no profile covering this device"
  else result="could not renew the profile or sign with it"; fi
  state_set "$BUNDLE" "failed:$U" "$NOW"
  say "$NAME: ✗ $result (log: $log)"
  complain "$BUNDLE" "$U" "❌ *$NAME*: $result
log: \`$log\`"
  return 1
}

# At or before this moment, a profile is due for renewal.
DUE=$((NOW + (RENEW_WINDOW_DAYS + 1) * 86400))
for ((i = 0; i < COUNT; i++)); do
  BUNDLE="$($JQ -r ".apps[$i].bundle" "$CONFIG")"
  APP="$($JQ -r ".apps[$i].app" "$CONFIG")"
  SELF_MINT="$($JQ -r ".apps[$i].mintsItself // false" "$CONFIG")"
  CMD=()
  while IFS= read -r c; do CMD+=("$c"); done < <($JQ -r ".apps[$i].cmd[]" "$CONFIG")
  APP_NAME="$(basename "$APP" .app)"; [ "$APP_NAME" = App ] && APP_NAME="$(plutil -extract CFBundleDisplayName raw -o - "$APP/Info.plist" 2>/dev/null || echo "Thinking Space")"

  while IFS= read -r U <&3; do
    NAME="$APP_NAME on $(device_name "$U")"
    # For Settings, This Mac. A device that is not listed keeps the name it had.
    if [ "$MODE" = run ]; then
      [ "$(state_get "$BUNDLE" app)" = "$APP_NAME" ] || state_set "$BUNDLE" app "$APP_NAME"
      [ -z "$(device_field "$U" 3)" ] || [ "$(state_get "$BUNDLE" "name:$U")" = "$(device_name "$U")" ] || state_set "$BUNDLE" "name:$U" "$(device_name "$U")"
    fi
    READY="$READY_DIR/$BUNDLE/$U/$(basename "$APP")"
    SHIPPED="$SHIPPED_DIR/$BUNDLE/$(basename "$APP")"
    READY_EXP="$(good_until "$READY/embedded.mobileprovision" "$U")"
    HAS="$(state_get "$BUNDLE" "device:$U")"; HAS="${HAS:-0}"

    if [ "$READY_EXP" -le "$DUE" ] && [ "$HAS" -le "$DUE" ]; then
      sign && READY_EXP="$(good_until "$READY/embedded.mobileprovision" "$U")"
    fi
    # A ship left a newer build for it, with the same profile. Build numbers are dates.
    NEWER=0; [[ "$(app_build "$READY")" > "$(state_get "$BUNDLE" "build:$U")" ]] && NEWER=1
    if [ "$READY_EXP" -gt "$NOW" ] && { [ $NEWER = 1 ] || [ "$READY_EXP" -gt $((HAS + 60)) ]; }; then
      deliver
    elif [ "$HAS" -gt "$DUE" ]; then
      if [ -z "${TS_IOS_QUIET:-}" ]; then say "$NAME: ok — good until $(fmt_day "$HAS")"
      # Nothing it waited for is left: a ship brought the app, or the person did.
      elif [ -n "$(state_get "$BUNDLE" "says:$U")" ] && [[ "$(state_get "$BUNDLE" "says:$U")" != "✓"* ]]; then state_set "$BUNDLE" "says:$U" ""; state_set "$BUNDLE" "bad:$U" 0; fi
    fi
  done 3< <($JQ -r ".apps[$i].devices[]" "$CONFIG")
done

if [ ${#REPORT[@]} -gt 0 ]; then
  notify "🔁 *iOS auto-renew*
$(printf '%s\n' "${REPORT[@]}")"
fi
exit 0
