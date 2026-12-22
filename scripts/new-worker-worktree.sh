#!/bin/sh
# Make a worker's worktree: the app from main, its node_modules linked to the
# main checkout's, and the private repository (the person's private tabs) as a
# worktree of its own on the same branch. A worktree without the private tabs
# is missing screens that count as much as the public ones.
#
#   scripts/new-worker-worktree.sh <name> [base]     e.g. w-thinkingspace-feed
#
# Run from anywhere in the repository. base defaults to origin/main (fetched
# first); the private repository always starts from its own origin/main (the local main is often behind).
# How workers are run: docs/workflows/run-parallel-workers.md
set -eu
name="${1:?usage: new-worker-worktree.sh <name> [base]}"
root="$(git rev-parse --path-format=absolute --git-common-dir)/.."
root="$(cd "$root" && pwd)"
base="${2:-origin/main}"
tree="$root/.claude/worktrees/$name"
private="$root/frontend/src/personal_extension/thinkingspace-personal"

[ -e "$tree" ] && { echo "already there: $tree" >&2; exit 1; }
git -C "$root" fetch -q origin
git -C "$root" worktree add -q -b "$name" "$tree" "$base"
ln -s "$root/frontend/node_modules" "$tree/frontend/node_modules"
ln -s "$root/frontend/electron/node_modules" "$tree/frontend/electron/node_modules"

if [ -d "$private/.git" ] || [ -f "$private/.git" ]; then
  git -C "$private" fetch -q origin 2>/dev/null || true
  git -C "$private" worktree add -q -b "$name" "$tree/frontend/src/personal_extension/thinkingspace-personal" origin/main
  echo "private tabs: on branch $name from the private main ($(git -C "$private" rev-parse --short origin/main))"
else
  echo "no private repository at $private: this copy has no private tabs" >&2
fi
echo "worktree: $tree on $name from $base ($(git -C "$tree" rev-parse --short HEAD))"
