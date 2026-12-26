# This Mac: what runs by itself, also while the app is closed

Settings ▸ This Mac switches it, the debug console's first tab shows its log. Both draw the same rows
(`thisMacWordsBlock.ts`, through `useThisMacBlock`), so they cannot disagree. Read when shown and when the window comes to the
front, by no clock. Desktop only. What may be switched, and by whom: [the security rules](../../contracts/security/network-and-programs.md).

| Row | What runs | Its parts |
|---|---|---|
| Lid closed | a script of an administrator, every 10 s | `lidAwakeBlock.ts` |
| Memory | `memory_guard.py`, always, looks every 5 s | `electron/resources/this-mac/` |
| Local model | the job already on this Mac that runs something in the linked folder | `thisMacBlock.ts`, `jobsIn` |
| Claude sessions | one look a minute, 0.15 s each | `scripts/agent/sessionsWatch.ts`, bundled as `sessions-watch.mjs` |
| iPhone and iPad | `scripts/ios-auto-renew.sh`, every 2 minutes; seen only where it is installed | [CHECKPOINT-RITUAL.md](../CHECKPOINT-RITUAL.md) |
| At set times | the person's schedules | [schedules.md](schedules.md) |
| Telegram, health check | the scheduler's `heartbeat-check`, every 6 hours | `runner.mjs` |

- **Files:** choices in `~/.thinking-space/this-mac.json`, copies and notes in `~/.thinking-space/this-mac/`, logs in
  `~/.thinking-space/logs/this-mac/`: a line is `2026-12-25 15:25:03 words`, which is how the page reads it.
  Past 200 KB each is cut to its last 1,000 lines. The local model's log is its own: the newest beside where its job writes, only read.
- **Off:** a job of the app's own is taken away. Any other keeps its file, and `launchctl disable` keeps it off after a restart.
- **At each start** of the app the copies are made anew when the app has newer ones.
- **On, but not there** is a problem on the page, and the health check says it by Telegram, once a day. Telegram counts as
  broken after a day without an answer. **No message means all is well**: nothing here reports a success.

## Memory guard

- Two model evaluations started side by side once asked for 250 GB of a Mac's 137, and it crashed. The guard adds up what all
  programs ask for, also what macOS has squeezed together or moved to the disk. Above the Mac's memory it stops the linked
  model (back after ten minutes of room), then the newest Python job over 8 GB that a Claude session started: the older one has
  more work in it. Only when there is none, the newest other program of a session. The sessions are told.
- It is Python because it asks macOS itself, and the one of Apple's command line tools will do. Without them the switch says so.
- `python3 memory_guard.py now` says how it stands. **To try it, never lower the limits without `GUARD_ONLY_PID=<your own jobs>`:**
  otherwise it stops somebody's real job. A job that takes tens of gigabytes within five seconds can be faster.

## Bring stopped sessions back

| It sees | It does |
|---|---|
| The Mac started anew | Opens the sessions of its last note, none that was ended on purpose, and tells those at work to go on. Needs iTerm |
| A passing error, three minutes old, and nobody wrote since | Tells the session to go on; again after 15 and 60 minutes; then says it once |
| The usage limit has reset and the session still stands | The same, 5 minutes after when its own wait was lost, else 15 |
| A question open for ten minutes, another model's limit, an error that stays, a command silent for an hour | Says it once: to the session that started it, else as a notification |
| The login has ended | One notification for all |

- Which ends were meant is known from `thinkspc sessions close` and, where the person has a hook that writes `ended.jsonl`,
  from Claude Code's own word. Without that file only sessions of the last two minutes come back.
- The records it reads are Claude Code's own and documented nowhere. When none can be read any more it says so on the page.
- FileVault holds the Mac at the login screen: nothing can run before the person signs in.
