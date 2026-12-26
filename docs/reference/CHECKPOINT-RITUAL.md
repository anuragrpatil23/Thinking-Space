# Major Checkpoint Ritual (Ship It)

A "major checkpoint" = a user-visible feature or fix is complete and verified (typecheck/tests pass), not every commit.

**A copy that ships by itself** (`cd frontend && npm run ship -- status` says so) needs none of this page: [ship-a-checkpoint.md](../workflows/ship-a-checkpoint.md). What follows is a ship by hand, and what the scripts do.

**By hand, the user calls the ship.** Finish and verify the work, then start the dev server (`./build.sh dev`, http://localhost:5173) so the user can test it, and wait for the word — do not ship unprompted. Start the server yourself rather than assuming one is already running and hot-reloading (decided 2026-10-08).

At a major checkpoint, once told to ship:

1. Commit (per `agents/TEMPLATES/COMMIT_MESSAGE_TEMPLATE.md`) and push.
2. Run `./scripts/checkpoint-ship.sh` (in the background — takes ~2–3 min). It builds the unpacked .app, verifies the startup-perf contract, signs, and swaps `/Applications/Thinking Space.app` in place (detached swap, so it also works from the app's own embedded terminal). Full output goes to `~/.thinking-space/logs/`; stdout is a ~4-line summary — read that, not the log, unless it failed.
   After a ship, look at the newest file in `~/Library/Logs/Thinking Space/`: new errors and crashes stand there ([blocks/problems.md](blocks/problems.md)).
3. The script refuses dirty/unpushed trees by design — don't work around that; commit first.
   The install stages the new app beside the old one and swaps by rename, so a write blocked part-way by macOS App Management can never leave a half-deleted app (it did on 2026-10-20: a broken `/Applications` copy and a working `~/Applications` one, which then fought over `/usr/local/bin/thinkspc` with an admin-password prompt). The summary names where the app actually landed, warns when `/Applications` was blocked (fix: System Settings → Privacy & Security → App Management → allow your terminal), and warns when two copies are installed — keep one.
4. **iOS checkpoints**: if the checkpoint touched iOS-relevant surfaces (`frontend/ios/**`, or web code that renders in the iPhone shell — shared `frontend/src` counts), ALSO run `./scripts/checkpoint-ship-ios.sh` (in the background). It builds the web bundle, runs `cap sync`, xcodebuilds Release (`generic/platform=iOS`, automatic signing, persistent derived data at `~/.thinking-space/tmp/ios-derived` for fast incrementals), and installs + relaunches on the user's configured device(s) via `devicectl` (config `~/.thinking-space/ios-device.json` `{"deviceNames": ["Ichigo", "Ikigai"]}` — iPhone + iPad, one build installs to every listed device; legacy singular `deviceName` still honored; env override `TS_IOS_DEVICE` takes comma-separated names; auto-adopts a sole paired iPhone). Install retries 4× per device — the first wireless contact often hits a cold CoreDevice tunnel. Ship succeeds if AT LEAST ONE device takes the install; unreachable extras are reported per-device, never block the checkpoint. Needs each device on USB or the same Wi-Fi. Both ship scripts build the shared `frontend/dist` (electron vs capacitor targets) and serialize that phase via `~/.thinking-space/tmp/dist-build.lock`, so launching Mac + iOS ships together is safe (before the lock, a concurrent run once packed the Mac app from a capacitor-flavored dist → ERR_FILE_NOT_FOUND on `ltm-app://`). `--dirty` skips the clean/pushed preflight for mid-session on-device iteration (personal test build, no /Applications swap); the no-flag form stays strict. Read the ~5-line stdout summary, not the log.

**A copy with its own name** ([APP-IDENTITY.md](APP-IDENTITY.md)): both ships read `app-identity.json` from the private repository. The Mac ship installs `/Applications/<name>.app` and, after a rename, replaces the app under its old name (found by bundle id, copied to `~/.thinking-space/backup/` first). Both refuse to install when the built app's bundle id is not the one this Mac has shipped, and the Mac ship also when the data folder or Keychain name would move. Ship from a checkout that has the private repository: without it the name goes back to Thinking Space.

DMG creation stays a separate deliberate release step ([make-a-release.md](../workflows/make-a-release.md)); checkpoints install the app directly.

## iOS Provisioning Expiry (Free Provisioning)

Apple's free-tier profiles live **7 days**, and the app dies on every device the
moment one lapses — "app no longer available", no JS error, nothing in the log.

The trap (cost a full evening on 2026-08-23): **shipping does not reset the
clock.** `-allowProvisioningUpdates` mints a profile only when no *valid* cached
one exists, so an ordinary ship silently re-embeds the existing profile and
inherits its original expiry. Two ships that evening both shipped a profile
minted six days earlier, and the app died hours later. Confirmed in the build
log — `Provisioning Profile: "iOS Team Provisioning Profile: com.anurag.thinking-space"`
resolved to the stale cached one.

Reuse is nonetheless the right default: it holds minting to ~1 per app per 7
days instead of 1 per ship. So the cache is cleared **only inside the expiry
window** — exactly one mint per profile lifetime, the floor a 7-day profile
allows. (Apple's documented free-tier quota is 10 App IDs per 7 days and covers
*registering* bundle ids, not regenerating a profile for one already registered
— but that is unverified, so the design stays at the floor and logs every mint.)

- `./scripts/ios-profile-watch.sh` — status table for every profile signed by
  this machine's development team. Scanning by team (not by a bundle-id list) is
  deliberate: every app sharing that one signing certificate also shares its
  fate, so a lapsed or revoked certificate shows up for all of them at once
  rather than looking like several unrelated bugs. The team is *derived* — from
  `TS_IOS_TEAM_ID`, else `teamId` in `~/.thinking-space/ios-device.json`, else
  this app's own cached profile — so no Apple account identifier is committed,
  and a different machine or Apple ID needs no edit.
- `--check` — launchd mode: silent unless something is within 2 days, then
  Telegram. Also pings when *no* profile is cached at all, which is the
  signature of a signed-out Xcode.
- `--install-agent` — generates and bootstraps the daily 10:00 launchd job
  (`com.thinkingspace.ios-profile-watch`). The plist is generated locally, never
  committed: it needs absolute paths, which would otherwise bake one machine's
  username and repo location into the repo.
- `--prepare-mint <bundle-id>` — the renewal decision, called by
  `checkpoint-ship-ios.sh`. Prints TAB-separated `none` / `ok <days>` /
  `floor <days> <age>` / `mint <days> <backup> <origin>`. It lives here rather
  than inline in the ship script so it can be tested against fixtures
  (`TS_IOS_PROFILE_DIR`, `TS_IOS_STATE_FILE`, `TS_IOS_BACKUP_DIR`) instead of
  first running for real the day a profile lapses.
- Ledger at `~/.thinking-space/ios-profile-state.json`; a 5-day
  `MIN_MINT_INTERVAL_DAYS` floor makes a runaway loop unable to burn mints.
- `TS_IOS_DRY_NOTIFY=1` prints the Telegram body instead of sending it.

**Never let Xcode sign while the Mac is locked — `./scripts/ios-signing-guard.sh`.** Xcode
27 keeps the Apple ID in a keychain that is unreadable on a locked Mac, and
`xcodebuild -allowProvisioningUpdates` answers the failed read by deleting the
account. Every later build says `No Accounts` until someone signs in by hand.
The renewal job used to run at 03:30, on a Mac that was asleep, and so kept
signing Xcode out: from October to December 2026 the sign-outs mostly first show
in the 03:30 run. (Cause as reported by others, idvorkin/bug-kit#50; our logs fit
it, and Xcode's own log lines had rotated away before we looked.) Every script
that signs through Xcode calls the guard first and runs xcodebuild under `caffeinate -dis` so
the idle timer cannot lock the screen mid-build. A new one must do the same.

**A ship on a locked Mac goes through without the account** (2026-12-23). Only
renewing a profile needs the Apple ID. On a locked Mac `checkpoint-ship-ios.sh`
builds with signing off (`CODE_SIGNING_ALLOWED=NO`, no `-allowProvisioningUpdates`)
and signs the app itself from the profile (`sign_unsigned` in `ios-signing-lib.sh`).
Tried on a locked Mac, also with the keychain refused to the build: the Apple ID
stayed, and the app had the same files and entitlements as one Xcode signed. It
stops and asks for an unlock when the app gets an `.entitlements` file or an
extension, which it does not know how to sign, or when a profile has run out and no
renewal job looks after that device. The renewal job never builds this way: it
builds to get new profiles.

**What a ship cannot install now, the renewal job does later.** A device that is
away or refuses for the moment gets its signed copy left in `ios-ready`; one whose
profile has run out gets the app after the next renewal. The ship says `WAITS` for
it. Nobody has to run anything again.

A locked *phone or iPad* on this Wi-Fi is the natural state, and installs work in
it: 205 ships landed on a locked device. The one exception is a device
without Apple's developer image loaded: that needs one moment unlocked, and until
then the install fails with "device was still locked" (Ikigai, 2026-12-12, though
it had been unlocked since its last boot). `devicectl device info ddiServices`
shows it.

**Unattended renewal — `./scripts/ios-auto-renew.sh`.** launchd job
(`com.thinkingspace.ios-auto-renew`, every 2 minutes, installed with
`--install-agent`; `--status` previews). Most runs do nothing. Apps and devices
come from the local, uncommitted `~/.thinking-space/ios-auto-renew.json`; its
`cmd` only builds (`--no-install`). Per device, because Xcode often mints a
profile covering only one of them, and an open Xcode window re-mints one
whenever the cache is cleared:

- **Sign**, from 3 days before expiry, only while the Mac is in use. The app last
  shipped (`~/.thinking-space/ios-shipped/`) is re-signed with that device's new
  profile into `~/.thinking-space/ios-ready/`. The build only makes Xcode mint the
  profile: until 2026-12-23 it was also what got installed, and from a checkout that
  was behind it would have put an older app over a newer ship.
  A failed build waits 3 hours. The ship script passes xcodebuild
  `-destination id=<udid>` for the device that needs a profile: with a generic
  destination Xcode chose the device itself and kept leaving the iPad out.
- **Deliver**, whenever the device is reachable, Mac locked or not, retried every
  run with no rebuild. The copy is deleted once installed. A ship records its own
  installs in the same state file and drops a waiting copy, so an older build
  never lands on a newer one.

Telegram reports every renewal, and a problem at most once a day. Thinking Space
builds with `--dirty`; Reps builds from its own repo's script.
Tests: `frontend/tests/iosAutoRenew.test.ts`.

**Monitoring is team-wide; renewal is this app only** (except via the auto-renew job above). Other apps on the same
team appear in the table and trigger the same expiry ping — they share one
certificate, so they share failures — but nothing here can re-mint them: renewal
happens inside this repo's ship script, which builds this bundle id alone. The
alert therefore tags foreign apps "rebuild from its own project" and suppresses
the `checkpoint-ship-ios.sh` advice when this app is not among the affected,
because running it would do nothing for them. Their repos need no changes; the
watcher reads Xcode's machine-level profile directory, not any project tree.

**A profile also goes stale in device coverage, not just in time.** Xcode
registers only the devices it can *see* when it mints, so a device that was
asleep at mint time is absent from `ProvisionedDevices` and installs to it fail
with `0xe8008012` ("cannot be installed on this device") while days-left still
looks healthy — an iPad stayed dead through a fully successful ship on
2026-08-23 for exactly this reason. Since December 2026 Xcode has minted for one
device at a time, so both scripts treat profiles per device
(`scripts/ios-signing-lib.sh`): each device's best one is kept in
`~/.thinking-space/ios-device-profiles/`, and a device the build does not cover
gets its own re-signed copy. The ship passes `--prepare-mint` only the devices
with no lasting profile anywhere, which forces a re-mint, bypassing the mint floor
(a device joining is user-driven, not a timer loop). An install that fails is
reported with the device's own reason, never as "unreachable" by default. Note `plutil -extract
ProvisionedDevices json` needs an explicit `-o -` or it silently emits nothing;
an empty result must be treated as "check unavailable", never as "no devices
provisioned", or every ship re-mints.

Delete-then-rebuild is atomic by construction: the cache is cleared immediately
before the `xcodebuild` that re-mints, and **restored if that build fails**, so a
signed-out Xcode can never leave the machine with no profile at all.

**The one thing automation cannot do**: minting requires Xcode signed in
(Xcode ▸ Settings ▸ Accounts). That session lapsing is what turned the
2026-08-23 expiry into a dead end — `error: No Accounts` — so the watcher pings
when it finds zero cached profiles for the team, which is that state's signature.
A paid Developer Program membership ($99/yr) issues 1-year profiles and retires
this whole section.

## Proactive Notification Channel (Telegram → Anurag)

You can send messages directly to Anurag's phone via the Kai Telegram bot. Use this proactively when:
- A long-running task you started is finished and Anurag stepped away.
- You hit a blocker that needs human input and the session has been idle.
- Anurag asked you to "let me know when X" / "ping me if Y".

Do NOT use it for:
- Routine task-complete pings the user is watching you do.
- Anything that would just be noise — the channel is meant to be high-signal.

How to send:
```bash
TOKEN=$(/usr/bin/jq -r .telegram.bot_token ~/.thinking-space/secrets.json)
CHAT=$(/usr/bin/jq -r .telegram.chat_id ~/.thinking-space/secrets.json)
curl -sS -X POST "https://api.telegram.org/bot${TOKEN}/sendMessage" \
  -H "Content-Type: application/json" \
  -d "$(/usr/bin/jq -nc --argjson chat "$CHAT" --arg text "your message here" \
      '{chat_id:$chat,text:$text,parse_mode:"Markdown"}')"
```

Credentials live at `~/.thinking-space/secrets.json` (mode 0600, never committed). Bot is `@anurag_kai_cc_bot`. Messages support Markdown and `obsidian://open?vault=...&file=...` links to make notifications tappable into vault notes.
