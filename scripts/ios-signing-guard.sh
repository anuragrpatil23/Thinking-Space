#!/usr/bin/env bash
# ─── ios-signing-guard.sh ─────────────────────────────────────────────────────
# Is it safe to let xcodebuild talk to Apple right now? Exit 0 yes, 75 no (the
# reason goes to stderr).
#
#   ./scripts/ios-signing-guard.sh             # the Mac's screen is unlocked
#   ./scripts/ios-signing-guard.sh --present   # ...and someone used it recently
#
# Xcode 27 keeps the Apple ID in a keychain that cannot be read while the Mac is
# locked. `xcodebuild -allowProvisioningUpdates` takes that failed read for a
# corrupt account and DELETES the account: every later build says "No Accounts"
# until someone signs in by hand. The renewal job ran at 03:30 on a sleeping Mac,
# so the job meant to keep the apps alive was what kept signing Xcode out.
#
# --present is for unattended callers: a dark wake within the lock delay is not
# locked yet, but the Mac goes back to sleep seconds later, mid-build.
set -euo pipefail
MAX_IDLE="${TS_IOS_MAX_IDLE_SECONDS:-600}"

root="$(ioreg -n Root -d1 2>/dev/null || true)"
[ -n "$root" ] || { echo "cannot tell whether the Mac is locked" >&2; exit 75; }
case "$root" in
  *'"IOConsoleLocked" = Yes'*|*'"CGSSessionScreenIsLocked"=Yes'*)
    echo "the Mac is locked" >&2; exit 75 ;;
esac
if [ "${1:-}" = --present ]; then
  idle="$(ioreg -c IOHIDSystem -r -d1 2>/dev/null | awk '/"HIDIdleTime"/ && !d {printf "%d", $NF / 1e9; d = 1}' || true)"
  [ -n "$idle" ] && [ "$idle" -le "$MAX_IDLE" ] \
    || { echo "nobody is at the Mac (idle ${idle:-?}s)" >&2; exit 75; }
fi
