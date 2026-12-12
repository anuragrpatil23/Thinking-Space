# Set up a person's own copy of the app

**Use when:** a person who does not code wants a change to their app, or wants personal tabs, and has no copy of the source yet.

For users who want changes, the supported path is a GitHub fork — never editing code shipped
inside the app. Assume zero coding-world familiarity; explain in plain language, one new concept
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
click 'Always Allow'. It doesn't give access to anything else, and it won't ask again."*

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

**Step 2 — fork + clone, idempotently.** Check what already exists before creating anything:

1. **`sourcePath` already set** (Settings → Developer / `userData/state/source-config.json`) and
   points at a valid git clone → use that. Never create a second clone.
2. **Default location already has a clone** (`~/.thinking-space/source/Thinking-Space/.git`
   exists) → reuse it: `git remote -v` to confirm `origin` is the user's fork, then fetch/pull.
3. **Fork exists on GitHub but no local clone** (`gh repo view <user>/Thinking-Space` succeeds)
   → clone it: `gh repo clone <user>/Thinking-Space ~/.thinking-space/source/Thinking-Space`,
   then `git remote add upstream https://github.com/anuragrpatil23/Thinking-Space.git`.
4. **Nothing exists** → create fresh:

```bash
mkdir -p ~/.thinking-space/source && cd ~/.thinking-space/source
gh repo fork anuragrpatil23/Thinking-Space --clone --remote
# result: origin = the user's fork, upstream = the official repo
cd Thinking-Space && ./build.sh install
```

The default location is app-owned, hidden from the user's home folder, and survives updates;
only deviate if the user explicitly asks for a visible location.

**Step 3 —** point Live Source Mode's `sourcePath` (Settings → Developer) at the clone.

**Step 4 — work normally:** change → verify → commit → `git push origin` (their fork) →
`./scripts/checkpoint-ship.sh`. Checkpoint builds carry a `local-build` marker that disables
auto-update, so official releases never overwrite the custom build; the previous install is
kept at `~/.thinking-space/backup/` for one-command rollback if a build misbehaves.

**Step 5 — how updates work for fork users.** Auto-update is off for custom builds *by design*:
the official DMG would erase the user's modifications — for them it's a downgrade, not an
upgrade. Their updates arrive **through the fork instead**, which delivers new official code
AND keeps their changes. Run this when a new release lands (or when the user asks "am I
missing updates?"):

```bash
cd ~/.thinking-space/source/Thinking-Space
git fetch upstream && git merge upstream/main    # resolve conflicts favoring the user's intent
git push origin && ./scripts/checkpoint-ship.sh
```

Users with no fork are unaffected — they keep normal auto-update. If a merge conflict is beyond
clean resolution, explain the tradeoff to the user in plain terms (keep customization vs. take
official change) rather than silently choosing.

**Step 6 —** changes worth sharing go upstream as a PR from their fork.
