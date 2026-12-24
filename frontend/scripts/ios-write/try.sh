#!/bin/sh
# Runs the iPhone's file writing on this Mac, on made-up files in a folder of its own: ended at every step,
# beside another writer, held up, refused. After any change to ios/App/App/VaultFileWrite.swift.
set -e
cd "$(dirname "$0")/../.."
dir="$(mktemp -d)"
trap 'chmod -R u+w "$dir"; rm -rf "$dir"' EXIT
xcrun swiftc -O -swift-version 5 -o "$dir/try" ios/App/App/VaultFileWrite.swift ios/App/App/VaultFolder.swift scripts/ios-write/main.swift
"$dir/try" "$dir/vault"
