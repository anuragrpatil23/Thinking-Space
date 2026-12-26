# The ship tool

`frontend/scripts/ship/`: ships what is finished, by itself. How to use it: [ship-a-checkpoint.md](../workflows/ship-a-checkpoint.md). This page is why it is shaped this way.

## Its shape

- **Commands only write the record; one helper acts on it.** A pass starts it (`start.mjs`), and it ends when there is nothing to do or to wait for, so on most of a day nothing runs. It makes the next version and switches to the one that lies ready side by side: a Restart does not wait for a check. There is never more than one.
- **Nothing is installed.** macOS (launchd) is asked to run the helper once, from a file in the record's folder. It is no child of the Claude that passed the change: closing that ends nothing, and a terminal and the desktop app make no difference. When the Mac is restarted half-way it is gone; the next pass or `status` sets it going, and Update is not shown until then.
- **Its own record**, `~/.thinking-space/ship-tool/`: a small file for each thing that is so (`held`, `ready`, `shipping`, `failed`, `last`), a file for each pass and each yes. Anything may show it; nothing else writes it. It judges by this and by git, never by a service that could be down.
- **The app itself says what is in it.** `Contents/Resources/local-build` names the commit of the app and of each private repository, so an app put in by hand confuses nothing. An app from before that names no private commit: ship it once by hand.
- **It builds in a copy of its own** (`build/`, a git worktree of the exact commits). Nobody has to stop working, and nothing half-written gets in.
- **It runs as Node inside the installed app's own program**, like every schedule of the app, so with what the app may read and change. Its code is that of the version in the app, taken from git into `bin/` at each start: a change cannot loosen its own way in.

| File | |
|---|---|
| `rules.mjs` | what may ship and when; no look-ups, so each rule is a line in a test |
| `facts.mjs`, `repos.mjs`, `mac.mjs` | what the rules go by: the record, git, this Mac |
| `run.mjs`, `make.mjs`, `switch.mjs` | the helper, and its two kinds of work |
| `review.mjs` | the review by a new Claude, which may only read |
| `start.mjs`, `ship.mjs`, `record.mjs` | starting it, the commands, the record |

`checkpoint-ship.sh --build-only DIR` makes the signed app and `DIR/install.sh`, the same swap a ship by hand does. The app shows Update when `ready.json` is there and the helper lives: at the foot of the rail, and first in the … menu, with a dot on its button (`electron/src/lego_blocks/shipReadyBlock.ts`), and a press writes `asks/restart.json`: the app starts and installs nothing.

## The rules

- **What ships** is `main` of each repository, or what is checked out where there is none.
- **Reviews:** the last one named passes exactly what ships; one before it passes a part that is in what ships and not in the app. No two from one session.
- **Ten quiet minutes** from the last commit or pass, on power. Newer work that comes in during the check ships instead.
- **A version that fails its check or build** is not tried again; the next commit is. **One that is brought back** holds everything until `go`: the next version most likely has the same fault.
- **It switches** when nobody has touched the Mac for ten minutes, or on Restart, or after `now`. The app is asked to quit, as with ⌘Q; when it does not, it stays, and is asked again after five minutes.
- **It watches** after 20 seconds, 2 and 10 minutes: a crash, gone without being quit, no start written down. New lines in the error log and much memory are told, no more. The iPhone and iPad get a version once it has held.
- **Protected files:** what `CODEOWNERS` names now or named before, what carries the `SECURITY-CRITICAL` header, a private repository's engines, and what decides over a ship: this tool, `ship.json`, and the files its commands name. Only the last reviewer records a yes, in a session that made none of the other reviews. What is just as in the official version does not count. A yes is for the contents of a file: change it again and it is asked again; change something else and it still stands. It is a safety check, not a lock: whoever can write in the record can write a yes.

## `ship.json`

In the private repository, read as it is in the version that ships.

| Key | Without it | |
|---|---|---|
| `reviews` | `["fresh"]` | their names, in order |
| `quietMinutes` | `10` | |
| `check` | `npm run -s check` | run in `frontend/`; it must end with 0 |
| `phones` | `true` | also the iPhone and iPad of `~/.thinking-space/ios-device.json` |
| `tell` | a notification when it cannot wait | a command, run in the private repository with what happened (`in`, `shipped`, `phones`, `phones-missed`, `failed`, `taken-back`, `ask`), a sentence, and the version as JSON |
| `isOfficial` | `false` | this is where the official version is made, so every protected change counts |
