# Ship a checkpoint build

**Use when:** the person has said to ship, and the change is verified.

When a user-visible feature/fix is complete and verified: commit (per the template), push, then
`./scripts/checkpoint-ship.sh` in the background. It builds the unpacked .app, enforces the
startup-perf contract, signs, and swaps `/Applications/Thinking Space.app` via a detached script
(safe to run from the app's own terminal). Stdout is a short summary; the full log is in
`~/.thinking-space/logs/`. It refuses dirty/unpushed trees on purpose.
