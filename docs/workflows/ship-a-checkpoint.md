# Ship a finished change

**Use when:** a change is finished and should be in the person's installed app. Macs only, for now.

## By itself (recommended)

Once set up, nobody has to say "ship it". A finished change ships when every review has passed it and nothing new came for ten minutes. The app is never closed under the person's hands: the new version is built beside it, and goes in when they are away, or when they press **Update** at the foot of the side rail or in the … menu. If the new version does not hold, the one before comes back by itself.

**Turn it on once**, after the first ship by hand (below), with the person's yes. It installs nothing: from then on your `pass` starts a helper, which runs until the change is in and has held, and ends.

```bash
cd frontend && npm run ship -- setup          # --trial: only say what it would ship; `setup off` ends it
```

**After that, for each change:**

1. Finish it, commit it on `main` (and in `my-tabs/`, on its `main`).
2. `npm run ship -- pass`. A new Claude, which sees only the change, reviews it. It passes, or says what is wrong: mend that, commit, pass again. A change of at most 20 lines may go without: `npm run ship -- pass --tiny "renamed a button"`.
3. Tell the person it goes in by itself. That is all: do not wait for it, and do not run a check for it, the tool does. It goes on when you are closed, and is the same from a terminal and from the desktop app.

| Command | |
|---|---|
| `npm run ship -- status` | what is in the app, what waits, and for what. After the Mac was restarted it also sets going again what was left |
| `npm run ship -- hold "why"`, `go` | ship nothing until `go`; also `go` after a failure, once its cause is gone |
| `npm run ship -- now` | the person wants it now: no quiet minutes, no waiting until they are away. Reviews and check stay |

**It says a protected file needs a yes.** The change touches what protects the person's files ([SECURITY.md](../contracts/SECURITY.md#security-critical-files)). Did they say yes to exactly this already? Record it, and do not ask again: `npm run ship -- pass --yes "their words"`. If not, and what they asked for does not need it, say: *"This changes a part that protects your files. Your tab doesn't need it. Shall I undo it?"* If it does need it, say what could go wrong and ask once. Never write down a yes they did not give.

**More than one reviewer.** One Claude is enough, and kind to a Pro plan. Better, for who has room: one session that hands out and reviews the work, and one that does it. Then name the reviews in `ship.json`, in the person's private repository (`my-tabs/ship.json`):

```json
{ "reviews": ["work", "last"] }
```

Each is passed by its reviewer, from the commits reviewed: `npm run ship -- pass work`. No two may come from one session, and the last must have seen exactly what ships. A yes to a protected file is recorded by the last reviewer, with its pass: `npm run ship -- pass last --yes "their words"`. `"fresh"` is the one the tool has made itself. The other keys: [SHIP-TOOL.md](../reference/SHIP-TOOL.md).

## By hand

For the first ship of a copy, and where the person wants to say each time when. Only when they said to ship: commit, push, then `./scripts/checkpoint-ship.sh` in the background. It quits the app, builds, checks the startup budget and the security rules, signs, and swaps the app in `/Applications`. Its output is a short summary; the full log is in `~/.thinking-space/logs/`. It refuses unsaved or unpushed work on purpose. The iPhone, and what the scripts do in detail: [CHECKPOINT-RITUAL.md](../reference/CHECKPOINT-RITUAL.md).
