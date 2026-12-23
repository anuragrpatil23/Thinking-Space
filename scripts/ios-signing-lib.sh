#!/usr/bin/env bash
# ─── ios-signing-lib.sh ───────────────────────────────────────────────────────
# Sourced by checkpoint-ship-ios.sh and ios-auto-renew.sh: which provisioning
# profile works on which device, and a copy of a built app signed with it.
#
# Xcode often mints a profile that covers only one of the devices, so "the
# app's profile" is not one thing. Each device's best one is kept in
# ~/.thinking-space/ios-device-profiles: Xcode's cache holds a single profile
# per app, and minting for one device throws away the other's.

JQ="${JQ:-/usr/bin/jq}"
PROFILE_DIR="${TS_IOS_PROFILE_DIR:-$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles}"
DEVICE_PROFILE_DIR="${TS_IOS_DEVICE_PROFILE_DIR:-$HOME/.thinking-space/ios-device-profiles}"
# The app as it was last shipped. A renewal puts this back with a new profile; what it
# builds only makes Xcode mint one, and may come from a checkout that is behind.
SHIPPED_DIR="${TS_IOS_SHIPPED_DIR:-$HOME/.thinking-space/ios-shipped}"
# Signed copies that wait for their device: <bundle>/<udid>/<name>.app
READY_DIR="${TS_IOS_READY_DIR:-$HOME/.thinking-space/ios-ready}"

app_build() { /usr/bin/plutil -extract CFBundleVersion raw -o - "$1/Info.plist" 2>/dev/null || true; }
keep_shipped() {  # <bundle> <signed app>
  local to="$SHIPPED_DIR/$1/$(basename "$2")"
  rm -rf "$to.new"; mkdir -p "${to%/*}" && ditto "$2" "$to.new" && rm -rf "$to" && mv "$to.new" "$to"
}

profile_exp() {  # <file> → expiry epoch, or 0
  local iso
  iso="$(security cms -D -i "$1" 2>/dev/null | /usr/bin/plutil -extract ExpirationDate raw -o - - 2>/dev/null || true)"
  [ -n "$iso" ] || { echo 0; return; }
  date -j -u -f "%Y-%m-%dT%H:%M:%SZ" "$iso" "+%s" 2>/dev/null || echo 0
}
profile_missing_devices() {  # <file> <udid,udid> → space-separated missing (or "?" if unreadable)
  local devs missing="" u
  devs="$(security cms -D -i "$1" 2>/dev/null | /usr/bin/plutil -extract ProvisionedDevices json -o - - 2>/dev/null || true)"
  [ -n "$devs" ] || { echo "?"; return; }
  IFS=',' read -ra _u <<< "$2"
  for u in "${_u[@]}"; do
    echo "$devs" | $JQ -e --arg u "$u" 'index($u) != null' >/dev/null 2>&1 || missing="$missing $u"
  done
  echo "${missing# }"
}
profile_bundle() {  # <file> → bundle id without the team prefix
  security cms -D -i "$1" 2>/dev/null | /usr/bin/plutil -extract Entitlements.application-identifier raw -o - - 2>/dev/null | sed 's/^[^.]*\.//' || true
}
# A device has this app now: when it runs out and which build it is, for the renewal
# job. An older copy that still waited for the device goes, or it would replace this one.
record_installed() {  # <bundle> <udid> <signed app>
  local state="${TS_IOS_RENEW_STATE:-$HOME/.thinking-space/ios-auto-renew-state.json}" prev="{}" until
  until="$(good_until "$3/embedded.mobileprovision" "$2")"
  [ "$until" -gt 0 ] || return 1
  [ ! -s "$state" ] || prev="$(cat "$state")"
  mkdir -p "${state%/*}"
  echo "$prev" | $JQ -c --arg b "$1" --arg u "$2" --arg v "$until" --arg n "$(app_build "$3")" \
    '.[$b] = ((.[$b] // {}) + {("device:" + $u): $v, ("build:" + $u): $n, ("said:" + $u): "0"})' > "$state.tmp" \
    && mv "$state.tmp" "$state" && rm -rf "$READY_DIR/$1/$2"
}
# When this file stops working on this device; 0 if it never would.
good_until() {  # <profile> <udid>
  [ -f "$1" ] && [ -z "$(profile_missing_devices "$1" "$2")" ] && profile_exp "$1" || echo 0
}
# The longest-lived profile for this app and device: the build's own, Xcode's
# cache, or the one kept for the device.
best_profile() {  # <bundle> <udid> <built app>
  local f e best=0 path=""
  for f in "$3/embedded.mobileprovision" "$PROFILE_DIR"/*.mobileprovision "$DEVICE_PROFILE_DIR"/*.mobileprovision; do
    [ -f "$f" ] && [ "$(profile_bundle "$f")" = "$1" ] || continue
    e="$(good_until "$f" "$2")"
    [ "$e" -gt "$best" ] && { best="$e"; path="$f"; }
  done
  echo "$path"
}
# Keep this device's best profile where no later mint can remove it.
keep_profile() {  # <bundle> <udid> <built app>
  local from to="$DEVICE_PROFILE_DIR/$2-$1.mobileprovision"
  from="$(best_profile "$1" "$2" "$3")"
  [ -n "$from" ] && [ "$from" != "$to" ] || return 0
  mkdir -p "$DEVICE_PROFILE_DIR" && cp "$from" "$to.new" && mv "$to.new" "$to"
}
# A copy of the built app carrying this device's profile. Same certificate and
# entitlements, so this is only a new signature: no Xcode and no account needed.
sign_for_device() {  # <built app> <profile> <destination .app>
  local tmp="$3.new" ent who
  ent="$(mktemp)"
  who="$(codesign -dvv "$1" 2>&1 | sed -n 's/^Authority=//p' | head -1)"
  rm -rf "$tmp"; mkdir -p "$(dirname "$3")"
  [ -n "$who" ] \
    && codesign -d --entitlements "$ent" --xml "$1" 2>/dev/null \
    && ditto "$1" "$tmp" \
    && cp "$2" "$tmp/embedded.mobileprovision" \
    && codesign --force --sign "$who" --entitlements "$ent" --generate-entitlement-der "$tmp" 2>/dev/null \
    && codesign --verify --deep --strict "$tmp" 2>/dev/null \
    && rm -rf "$3" && mv "$tmp" "$3"
  local rc=$?
  rm -rf "$ent" "$tmp"
  return $rc
}
# Sign an app that was built with signing off, in place, from the profile alone: its
# certificate, its entitlements. Needs no Xcode account, so it works on a locked Mac.
sign_unsigned() {  # <built app> <profile>
  local tmp ent who="" cert i f rc=1
  # Extensions carry entitlements and profiles of their own, which this does not know.
  [ ! -d "$1/PlugIns" ] || return 1
  tmp="$(mktemp -d)"; ent="$tmp/entitlements.plist"
  # The profile may be the one still in this very app, from the build before.
  cp "$2" "$tmp/profile" || { rm -rf "$tmp"; return 1; }
  security cms -D -i "$2" >"$tmp/profile.plist" 2>/dev/null || true
  for ((i = 0; i < 10; i++)); do
    /usr/bin/plutil -extract "DeveloperCertificates.$i" raw -o "$tmp/cert" "$tmp/profile.plist" >/dev/null 2>&1 || break
    cert="$(base64 -D -i "$tmp/cert" | shasum | cut -d' ' -f1 | tr a-f A-F)"
    case "$(security find-identity -v -p codesigning 2>/dev/null)" in *"$cert"*) who="$cert"; break ;; esac
  done
  if [ -n "$who" ] && /usr/bin/plutil -extract Entitlements xml1 -o "$ent" "$tmp/profile.plist" >/dev/null 2>&1; then
    # The profile allows any keychain group of the team; Xcode leaves that out for an app that asks for none.
    /usr/bin/plutil -remove keychain-access-groups "$ent" >/dev/null 2>&1 || true
    rc=0
    for f in "$1"/Frameworks/*; do
      [ -e "$f" ] || continue
      codesign --force --sign "$who" "$f" 2>/dev/null || rc=1
    done
    [ $rc = 0 ] \
      && cp "$tmp/profile" "$1/embedded.mobileprovision" \
      && codesign --force --sign "$who" --entitlements "$ent" --generate-entitlement-der "$1" 2>/dev/null \
      && codesign --verify --deep --strict "$1" 2>/dev/null || rc=1
  fi
  rm -rf "$tmp"
  return $rc
}
