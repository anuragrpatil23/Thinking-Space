#!/usr/bin/env bash
# iTerm2 Semantic History command: cmd+click on a path opens vault files and
# any markdown file in Thinking Space, and everything else in its default app.
#
# iTerm2 → Settings → Profiles → Advanced → Semantic History → "Run command…":
#   /path/to/Thinking-Space/scripts/iterm-open.sh \1

set -euo pipefail

file="${1:-}"
[ -n "$file" ] && [ -e "$file" ] || exit 0

# This copy's bundle id, written down by the ship scripts (docs/reference/APP-IDENTITY.md).
BUNDLE_ID="$(plutil -extract bundleId raw -o - "$HOME/.thinking-space/app-identity.json" 2>/dev/null || echo com.anurag.thinking-space)"
VAULT_ROOT_FILE="$HOME/Library/Application Support/thinking-space/state/vault-root.json"
vault_root="$(plutil -extract vaultRoot raw -o - "$VAULT_ROOT_FILE" 2>/dev/null || true)"

if [ -n "$vault_root" ] && [ -d "$vault_root" ] && [ -f "$file" ]; then
  real_root="$(cd "$vault_root" && pwd -P)"
  real_file="$(cd "$(dirname "$file")" && pwd -P)/$(basename "$file")"
  rel="${real_file#"$real_root"/}"
  # Inside the vault, and not under a dot-folder (.git, .obsidian, …).
  if [ "$rel" != "$real_file" ] && [[ "/$rel" != */.* ]]; then
    exec open -b "$BUNDLE_ID" "$real_file"
  fi
fi

# Markdown outside the vault opens in the app as a single granted file.
case "$file" in
  *.md|*.MD|*.markdown) [ -f "$file" ] && exec open -b "$BUNDLE_ID" "$file" ;;
esac

exec open "$file"
