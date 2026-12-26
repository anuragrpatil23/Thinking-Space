# Set up a person's own copy of the app

**Use when:** a person who does not code wants personal tabs, or a change to their app, and has no copy of the source yet.

**Never fork for something one person wants.** A tracker, a log, a page of their own is a personal
tab: a plain clone of the official repository, and the tab's code in a private repository of their
own at `frontend/src/personal_extension/my-tabs/` (the skill `.claude/skills/build-personal-tab/`
makes it). The app's own code is not edited at all, so an update is a plain pull that cannot
conflict with their work. A fork is only for changing the app itself for everyone, and only when
the person says so (Step 6). Never edit code shipped inside the installed app either.

Assume zero coding-world familiarity; explain in plain language, one new concept
per sentence, every unusual request pre-answered with its reason. The script:

> *"Here's what I'll change, in plain terms: [one sentence describing the visible outcome]."*
>
> *"Thinking Space is open source — all of its code is public on a website called GitHub, where
> people keep and share code. To customize your app, your personal version of the code needs a
> home that belongs to you, so your changes are saved safely and survive app updates. That just
> means a free GitHub account. Could you create one at github.com? I'll take care of everything
> else and check with you before anything changes."*

Set expectations honestly before starting: the first setup downloads developer tools and takes
roughly 15–30 minutes and a few GB of disk; after that, each change ships in ~2–3 minutes. Say
that in plain words.

Then, fully agent-driven. The user's ONLY actions are: create the GitHub account, type the short
code GitHub shows into the browser window, click "Install" if macOS asks about developer tools,
and — possibly once, during the first build — approve a macOS window that mentions "codesign"
or a key. Everything else is yours — don't ask the user where to put things.

Pre-explain that codesign window BEFORE the first build, in these terms (never say "signing
key", "certificate", or "keychain" unprompted): *"Your Mac may show a window asking for your
password and mentioning 'codesign'. That's your Mac double-checking that the app may use its
own ID — which was just created on your computer, for this app only. Type your Mac password and
click 'Always Allow'. It doesn't give access to anything else."*

Do not promise it won't ask again. With the ID made on their Mac, a window asking for the
password to "thinking-space Safe Storage" comes back after **every** update, until they do the
one-time step in **"Stop the password window after every update"** below. Offer that step after
the first successful build.

**Step 0 — toolchain bootstrap (check each; install only what's missing):**

```bash
xcode-select -p >/dev/null 2>&1 || xcode-select --install   # pops an Apple dialog — tell the user to click Install, then wait for it
node --version   # need >= 22; else: brew install node (or install Homebrew first)
git --version    # ships with Xcode CLT
gh --version     # else: brew install gh; no brew → download release binary to ~/.thinking-space/bin/gh
```

**Step 1 — GitHub auth (device flow; no secrets stored by the app):**

```bash
gh auth login --hostname github.com --git-protocol https --web
gh auth status   # verify before proceeding
```

**Step 2 — clone (not fork), idempotently.** Check what already exists before creating anything:

1. **`sourcePath` already set** (Settings → Advanced / `userData/state/source-config.json`) and
   points at a valid git clone → use that. Never create a second clone.
2. **Default location already has a clone** (`~/.thinking-space/source/Thinking-Space/.git`
   exists) → reuse it. If `git remote -v` shows a fork from before, leave it as it is (Step 5
   says how it updates); do not make a second copy.
3. **Nothing exists** → clone the official repository:

```bash
mkdir -p ~/.thinking-space/source && cd ~/.thinking-space/source
git clone https://github.com/anuragrpatil23/Thinking-Space.git
cd Thinking-Space && ./build.sh install
```

Then the tab itself: follow [personal-tabs/FIRST-TAB.md](../personal-tabs/FIRST-TAB.md). It makes the private
`my-tabs` repository (this is what the GitHub account is for) and the tab inside it.

**Then give the copy its own bundle id, once, before the first build:**

```bash
cd frontend && npm run app:identity -- --init   # writes app-identity.json in my-tabs/; commit it there
```

It never changes after that. A copy that has been shipped before keeps the id it has, and the
command says so.

The default location is app-owned, hidden from the user's home folder, and survives updates;
only deviate if the user explicitly asks for a visible location.

**Step 3 — tell the app where its source is, once it is installed.** A copy set up from nothing has no app
yet: do Step 4 first, then this. In the app: Settings → Advanced → Change the app itself → Source files
location → Change, and choose the clone. Its folder is hidden, so in the window that opens press
Cmd-Shift-G and paste `~/.thinking-space/source/Thinking-Space`. The app needs it only to rebuild itself,
and the next agent uses it to find the clone (Step 2); `checkpoint-ship.sh` works without it.

**Step 4 — work normally:** change the tab → `npm run tabs:check` → commit and push in
`my-tabs/` (their private repository) → `./scripts/checkpoint-ship.sh`. After the first one, offer that finished
changes go in by themselves from then on ([ship-a-checkpoint.md](ship-a-checkpoint.md)). The ship script needs a Mac with Apple
silicon (`uname -m` says `arm64`) and stops on an Intel one: tell the person before you start that there
the tab runs in the browser (`./build.sh dev`).

Nothing outside `my-tabs/` changes, but for one file the build refreshes by itself: the price list of
AI models. If the next ship says the working tree is dirty and `git status` names only that file, put
it back with `git restore frontend/src/data/aiModelPrices.json`. If a tab seems to need the app
changed, that is a change for everyone (Step 6), not a quiet edit. Checkpoint builds carry a `local-build` marker that disables
auto-update, so official releases never overwrite the custom build; the previous install is
kept at `~/.thinking-space/backup/` for one-command rollback if a build misbehaves.

**Their own name and icon (optional).** Offer it once: *"This app is yours, so it can have its own
name and picture, on your Mac and your phone. Would you like that? You can change it whenever you
want."* Put them in `my-tabs/app-identity.json`, next to the `bundleId` that is already there:

```json
{ "name": "Maya's Desk", "shortName": "Desk", "icon": "icon.png", "bundleId": "(leave as it is)" }
```

`shortName` is for the phone's home screen. `icon` is one square PNG, at least 1024 pixels wide,
filled to the edges. Commit both files in `my-tabs/`, check with `npm run app:identity`, and ship.
Say plainly: *"The new name shows after the next time I build and install the app, not right away.
Your notes, settings and saved passwords stay as they are. If you keep the app in your Dock, drag
the new one in once."* All of it: [APP-IDENTITY.md](../reference/APP-IDENTITY.md).

**Stop the password window after every update (one time, about 10 minutes, free).** Why it
happens: macOS lets an app back into its saved secrets by the app's signing identity. The ID
`checkpoint-ship.sh` makes on their Mac ("Thinking Space Local Signing") has no Apple Team ID, so
macOS can only trust one exact build, and every new build asks for the password again (seen on
one key: ~35 builds remembered separately). A free Apple Development certificate has a Team ID,
and macOS then trusts every build from it: one "Always Allow" and it stops. No paid developer
account is needed; any Apple ID gets a free "Personal Team". The user does steps 1 to 3 (they need
their Apple ID password); say it in these words:

1. *"Install Xcode from the App Store (it's large, so this takes a while)."*
2. *"Open Xcode → Settings → Accounts → the + at the bottom → Apple ID, and sign in."*
3. *"Select your name under it → Manage Certificates… → the + → Apple Development → Done."*

Then check it and ship once:

```bash
security find-identity -p codesigning -v | grep "Apple Development"   # must show one line
./scripts/checkpoint-ship.sh   # picks the Apple Development ID by itself
```

That ship asks for the password one last time (the ID changed): *"Type your Mac password and
click 'Always Allow'. After this it won't ask again."* The certificate lasts a year; renewing it in
the same place keeps the same Team ID, so nothing is asked again. Anything the app had saved
securely with the old ID (an API key, a token) may need entering once more.

**Step 5 — how updates work.** Auto-update is off for custom builds *by design*: the official
DMG has none of the person's tabs, so for them it would be a downgrade. Their updates come from
the clone instead. Run this when a new release lands (or when the user asks "am I missing
updates?"):

```bash
cd ~/.thinking-space/source/Thinking-Space
git restore frontend/src/data/aiModelPrices.json   # the last build refreshed it; the pull brings a newer one
git pull --ff-only          # the app's code; their tabs are in my-tabs/, which this does not touch
./build.sh install && ./scripts/checkpoint-ship.sh
```

A copy made as a fork before this guide changed updates with `git fetch upstream && git merge
upstream/main`. Then tell them which of the ideas they shared are in it
([share-an-idea.md](share-an-idea.md#5-tell-them-what-became-of-it)). If a conflict is beyond clean resolution, explain the tradeoff in plain terms
(keep their change vs. take the official one) rather than silently choosing.

**Step 6 — changing the app for everyone.** Only when the person asks for a change to the app
itself (not a tab of theirs; for a piece their tab made that others could use, follow
[request-a-kit-piece.md](request-a-kit-piece.md)): `gh repo fork anuragrpatil23/Thinking-Space --remote` in the clone
(origin becomes their fork, upstream the official repository), make the change on a branch, and
open a pull request. Say plainly that it changes the app for everyone and the maintainer reviews it.
