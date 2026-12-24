#!/bin/sh
# Runs the iPhone's file writing on this Mac, on made-up files in a folder of its own: ended at every step,
# beside another writer, held up, refused. After any change to ios/App/App/VaultFileWrite.swift.
set -e
cd "$(dirname "$0")/../.."
dir="$(mktemp -d /tmp/ios-write.XXXXXX)"
trap 'chmod -R u+w "$dir"; rm -rf "$dir"' EXIT
xcrun swiftc -O -swift-version 5 -o "$dir/try" ios/App/App/VaultFileWrite.swift ios/App/App/VaultFolder.swift ios/App/App/VaultVersions.swift scripts/ios-write/main.swift
# Under /private too, as a vault on a real iPhone is and one in the Simulator is not: Foundation leaves /private
# off the path of what exists, and not off that of a new file.
for where in "/private$dir" "$dir"; do
  echo "In $where"
  "$dir/try" "$where/vault"
  rm -rf "$dir/vault" "$dir/outside"
done
