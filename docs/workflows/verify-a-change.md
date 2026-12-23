# Verify a change

**Use when:** after any change to the app's code, before saying it is done or committing.

## Verify & ship (every change)

One command runs every part at the same time and reports each one, so one failure does not hide another:

```bash
cd frontend && npm run check
```

It must pass before you say a change is done. It passes on unchanged code, so a failure is yours
until you have shown otherwise. The parts, when you want one alone (from `frontend/`):

| Part | Covers | First run | After that |
|---|---|---|---|
| `npm run typecheck` | `src`, the private and personal tab folders in it, `tests` | 18 s | 3 s; 18 s again after changing what a widely imported file exports |
| `npm run typecheck:electron` | the main process | 1 s | 1 s |
| `npm run lint` | all of `frontend/`, errors only | 11 s | 1 s |
| `npm run tabs:check` | the personal-tab rules | under 1 s | under 1 s |
| `npm test` | vitest: `tests/` and the private folder's tests | 13 s | 11 s |

`npm run check` (`frontend/scripts/check.mjs`) also splits the tests into up to four parts and runs the
private style-drift count when the private folder is there. It prints one line per part, its time
and test count, and the end of any part that failed. About 22 s on an 18-core Mac (2026-12-18),
the same as the old one-after-another order (`npm run check:serial`, 23 s): the tests set the
time either way. What it buys is every failure in one run.

**A test must pass on a busy Mac.** Other checks often run beside yours, and then everything takes ten times as long.
- Wait for the thing itself with `untilBlock` (`frontend/tests/helpers/untilBlock.ts`), never a set number of milliseconds. A short wait is right only to show that nothing happens.
- An editor test starts from `parsedStateBlock` (`frontend/tests/helpers/parsedStateBlock.ts`): the editor's first parse stops after 20 ms, and a busy Mac then shows a half-parsed note.
- Before a test removes its folder, wait for every write it started.
- Import heavy modules at the top of the file: inside a test, loading them counts as the test's time.
- Use no more data than the rule under test needs.

`npx vitest run tests/<name>.test.ts` runs one test file. The "after that" times come from
`frontend/.cache/` (git-ignored, one per working copy); it is safe to delete.

**A test must not be fragile.** A test that passes alone and fails in the check is broken, not
unlucky: find what it waits on. The usual cause is loading a big module inside a test or a setup
hook, which counts against that step's time limit when the machine is busy. An orchestrator a test
loads with `await import(...)` is also imported at the top of the file (with
`import 'fake-indexeddb/auto'` first when it uses Dexie, and `vi.hoisted` for values a `vi.mock`
factory uses); `tests/testsLoadModulesUpFront.test.ts` fails otherwise. Never raise a time limit
to get past one.

**When lint fails**, fix the problem you added. Older ones are counted per file and rule in
`frontend/eslint-suppressions.json`; one more than the count makes lint print every one in that
file, so look for yours. Do not add to that file to get past lint, except to move a count when you
move old code (`npx eslint <new file> --suppress-all`). `npx eslint .` also shows the warnings.

If you changed **any import graph**: `BUILD_TARGET=electron npx vite build` and confirm
`dist/index.html` modulepreloads only `vendor-react` + `vendor-dexie` (startup contract).

Commits follow `agents/TEMPLATES/COMMIT_MESSAGE_TEMPLATE.md`: scoped subject, body = the final
task output verbatim.

## Seeing it run: the web app, the hidden desktop app, or a ship

**Never launch a development Electron** (`electron .`, the `Electron.app` under `node_modules`, a contained `run-app` with its own user data). It shows up in the person's Dock as a second Thinking Space, and they cannot tell which one is real (Anurag, 2026-12-18). Use the first of these that can show the change:

| See it in | When | How |
|---|---|---|
| **The web app** | anything drawn on a page: layout, notes, the editor, a tab, settings | `./build.sh dev` (`/thinking-space/`), or `npm run look` for pictures |
| **The hidden desktop app** | anything the web app does not have: main, preload, an IPC channel, windows, web cards and HTML pages, PDF export, files on disk, quitting | `npm run look:app` |
| **A ship** | signing, the Keychain, notifications, updates, the Dock and its icon, deep links, opening another app, the scheduler, real AI programs, anything on the internet | `./scripts/checkpoint-ship.sh`, only when they say to ship. It replaces the one installed app |

## The real desktop app, unseen: `npm run look:app`

```bash
cd frontend
npm run look:app                        # build, then every check (about two minutes)
npm run look:app -- --pages kept        # main or preload changed, the pages did not (under a minute)
npm run look:app -- note quit           # only these checks
npm run look:app -- --out /tmp/shots    # where the pictures go
npm run look:app -- weigh places        # the app as a weak computer has it: start, page, places or use
```

It starts the real main process and preload with the built pages, on a made-up vault, and shows
nothing: no Dock icon, no window, no sound. The checks: `opens`, `note` (save, quit, open again),
`window` (a second one), `web` (a web card, an HTML drawing), `refuses` (a path outside the vault,
another site in the app's window, another site on the bridge), `pdf`, `settings`, `problems` (the error
log, a killed page, a killed app), `quit` (in the middle of typing). It ends every process it started, also when a check fails, and stops 150
seconds after the build. It is not part of `npm run check`. To check something new,
add a function to `checks` in `frontend/scripts/look-app/look-app.mjs`.

**Why this one is allowed.** Three things in `frontend/scripts/look-app/` keep it off the real computer:

- `sandbox.mjs`, the walls: macOS itself refuses the copy, and everything it starts, to run another
  program, write outside its temporary folder, read the home folder, reach anything but this
  computer, or use the Keychain, clipboard, notifications or sound. Four of the walls are tried before each
  run; if one is open, the app is not started.
- `entry.cjs`, the stand-ins: loaded in place of main, then loads main unchanged. It keeps windows
  hidden and lists what main asked the system for. It is never compiled or packaged, so the shipped
  app has no switch that could be turned from outside. Keep it that way.
- `copy.mjs`: a copy of Electron with its own name and no Dock icon, in `frontend/.cache/look-app/`.
  Never change the one in `node_modules`; every worktree shares it.

What it cannot tell you: whether a window comes to the front or looks right on a real screen, how
Chromium's own sandbox behaves (it is off here, since one cannot sit inside the other), and anything
in the ship row above. Electron also waits a few seconds for the script to let go after a quit; that
wait is not the app's.

## Screenshots without a window: `npm run look`

`npm run look` opens the web app in a headless Chrome on a made-up vault (never a real one) and saves
screenshots, so you can see a screen, or show that a change did not move a pixel:

```bash
cd frontend
npm run look -- home thinking-space --out /tmp/before      # before the change
npm run look -- home thinking-space --out /tmp/after       # after it
npm run look -- compare /tmp/before /tmp/after              # exits 1 and writes *.diff.png if any differ
```

`npm run look -- explorer` times the file list on folders of 500, 2,000 and 5,000 notes: how long
one takes to open, the page elements and memory it leaves, and frame times while scrolling it. Run
it before and after any change to the explorer.

`npm run look -- soak [--minutes N] [--census]` repeats a round of ordinary use (tabs, notes read
and edited, a folder of 2,000 opened and scrolled, settings) in one page that is never reloaded, and
measures memory after every round. It fails when the heap, the page's elements or its listeners keep
climbing over the second half. `--census` also lists what kind of object grew. Run it (3 minutes is
the default; 30 for a real answer) after a change to anything that stays mounted.

A page can also be reached by clicks: `settings@About`, `thinking-space@Files@A page.pdf`, and an icon
button by its name (`thinking-space@Every shape.md@Edit file`). Open folders are remembered from page
to page, so click a folder once.

`--keys` goes through each page with Tab and lists what someone without a mouse cannot see, name or reach, and faint text
(add `--dark` for the night). It judges the page as it opens: try its menus and dialogs yourself.
`--pad` does the same for an upright iPad (820x1180). `--audit` lists, for each page, what a thumb runs into:
controls under 44 points (measured by where a touch lands), text under 13, faint text, things past the edge,
one scroller inside another (`frontend/scripts/look/touchAudit.mjs`). `--keyboard` stands in for the on-screen keyboard
while a field has the focus, and with `--audit` says when that field is under it. `--empty` opens a folder with
nothing in it. `--landscape` turns the
phone or the iPad on its side. `thinking-space@hold:Garden plan.md` holds a finger on that text, and
`home-canvas@hold:200,460` on that place, for a menu. Look at a new screen with these before calling it done.

`--phone` shoots at iPhone size (390x844, touch, an iPhone user agent) and has the dev server lay the
app out as the iPhone app does: list/detail pages, large titles, no web top bar. It fakes the safe
areas (59 top, 34 bottom). The native dock, the top veil and the keyboard are not drawn, so judge those
on a phone. `--samples` turns on the example tabs (`tab/example-interviews` and the rest), which every
build hides until someone tries one in Settings; `--references` those and the tabs to copy from
(`tab/starter-plants`). `--add-files FILE.json` adds made-up files (`{ "path": "text" }`, or `{ "path": { "base64": "…" } }` for a PDF) on top of the fixture,
such as a private tab's folder, which the public fixture must not name.

Options: `--vault small|big` (`big` adds folders of 500, 2,000 and 5,000 notes), `--dark`, `--phone`,
`--url` (use a dev server already running instead of starting one on port 5195), `--wait SECONDS`.
The made-up vault is `frontend/scripts/look/fixtureVault.mjs`: the same files every run. The clock, random
numbers and animations are fixed, so two runs of unchanged code give identical pictures. It also
prints any error the page logged, and fails when the page loaded one package from two addresses. It needs Google Chrome installed (it uses `playwright-core`,
which brings no browser of its own).

## The iPhone Simulator

What a browser cannot show (the native dock and top veil, the keyboard, the drawer) needs the real
app. Build it for the Simulator from your own checkout, with no signing and no ship:

```bash
cd frontend
VITE_LTM_LOOK_START=1 npm run build:ios          # the web build, synced into ios/
xcodebuild -project ios/App/App.xcodeproj -scheme App -sdk iphonesimulator \
  -destination 'id=<device id>' -derivedDataPath <scratch>/dd CODE_SIGNING_ALLOWED=NO build
xcrun simctl boot <device id>; xcrun simctl install <device id> <scratch>/dd/Build/Products/Debug-iphonesimulator/App.app
```

Give it a made-up vault, never the real one or iCloud. Write the files of `frontend/scripts/look/fixtureVault.mjs`
into the app's own Documents (`xcrun simctl get_app_container <device> com.anurag.thinking-space data`),
for example as `Documents/LookVault`. Then, with the app stopped, set two keys in its web storage
(`Library/WebKit/<bundle id>/WebsiteData/Default/*/*/LocalStorage/localstorage.sqlite3`, table
`ItemTable`, values UTF-16LE): `ltm-vault-root` = `LookVault`, a path relative to Documents. Then set
`ltm-look-start-route` to the page to open, such as `/thinking-space?file=Every%20shape.md` or `/settings?tab=ai` (as in the routes: the web's `/thinking-space` prefix is not part of it). Only a
build made with `VITE_LTM_LOOK_START=1` reads that key (`main.tsx`). Such a build also runs `ltm-look-steps`, a JSON list of what a finger would do (`wait`, `scroll` the shell's main, `go` to an address as a tile does, `click` the button of that name), and writes what the shell looked like after each to `ltm-look-result` (`lookStepsBlock.ts`): read it from the same database once the app is stopped. Launch with `xcrun simctl launch`
and photograph with `xcrun simctl io <device> screenshot`. The build rewrites
`ios/App/CapApp-SPM/Package.swift` and `src/data/aiModelPrices.json`: restore them before you commit.

A dev server reads the Tailwind config only when it starts. One left running across a style change serves the old styles, so named sizes fall back to 16 px and the page looks wrong everywhere (a server 8 days old did this, 2026-12-18). So the dev server now restarts itself when `tailwind.config.js` or `postcss.config.js` changes (the `thinking-space-restart-on-style-config` plugin in `vite.config.ts`); a server started before that plugin existed still has to be restarted by hand.

**Each dev server keeps its prebuilt packages to itself**, in `frontend/.cache/vite` (`vite-<port>` when `--port` is given; `viteCacheDir.ts`). They were in `node_modules/.vite`, which worktrees share by symlink. Starting a server in one worktree rewrote the files under every other one, and those then served one package at two addresses: "multiple instances of @codemirror/state are loaded", or "Failed to fetch dynamically imported module", on some loads only (2026-12-22). `tests/devServerPackages.test.ts` holds this. A server started before the change still shares the old folder: restart it.
