# See it on screen

**Use when:** something you built or changed is drawn on a page, and you want to look at it: pictures from a browser nobody sees (`npm run look`), or from the real desktop app, hidden (`npm run look:app`). Both run on a made-up vault, never a real one. Which of them, or a ship: [verify-a-change.md](verify-a-change.md).

## Pictures of a page: `npm run look`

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
it before and after any change to the explorer. It and `switch` take `--throttle 4` too, for an old computer.
Its opening times grow with the folder because the browser is slow to list its private folder, and a dev build to make rows.
The real app opens 500 notes in 16 ms and 5,000 in 34 (61 and 111 slowed four times, 2026-12-24): compare runs, not sizes.

`npm run look -- typing` times 60 keys, one by one, at the end and in the middle of a short note and of one of
5,000 lines (about a minute): the time from a key to the frame that shows it, the work done for it (all, and how much of it was script, style and layout), and long tasks.
Run it three times before and after a change to the editor or to `MarkdownDocumentBlock.tsx`, on a production
build (`npx vite build --outDir DIR`, `npx vite preview --outDir DIR --port 5496`, then `--url http://localhost:5496`),
and compare the long note with the short one of the same run: times on a busy machine move by half.
`--profile long` lists where the time went, `--throttle 4` stands in for an old computer. It types with Reduce
Motion on; `--motion` types without it. It fails when a key costs over three times as much in the long note as in the short one.

`npm run look -- still` types in a note that just fills its window, in Files, in the side drawer and as a new note, with scroll
bars that take room, and fails when the text moves (about a minute). Run it after a change to what stands around the editor.

`npm run look -- walk [--walks N] [--from SEED]` goes through random steps in an open note with the real editor (typing, Done, a rename,
another writer, a slow disk) and fails when a word is lost (12 s a walk). `tests/savingWalk.test.tsx` does thousands, with a stand-in for the editor.

`npm run look -- search [--vault small|lived] [--throttle 4]` times ⌘K, five rounds of it: run it before and after a change to search,
at the same moment on two builds when the Mac is busy.

`npm run look -- soak [--minutes N] [--census]` repeats a round of ordinary use (tabs, notes read
and edited, a folder of 2,000 opened and scrolled, settings) in one page that is never reloaded, and
measures memory after every round. It fails when the heap, the page's elements or its listeners keep
climbing over the second half. `--census` also lists what kind of object grew. Run it (3 minutes is
the default; 30 for a real answer) after a change to anything that stays mounted.

`--keys` goes through each page with Tab and lists what someone without a mouse cannot see, name or reach, and faint text
(add `--dark` for the night). It judges the page as it opens: try its menus and dialogs yourself.
`--names` writes what VoiceOver reads of each page beside its picture, as a tree, and lists what is pressed without a name or a role.
`--pad` does the same for an upright iPad (820x1180). `--text accessibility-large` gives either the system's larger text, by the Simulator's names. `--audit` lists, for each page, what a thumb runs into:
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
(`tab/starter-plants`). `--add-files FILE.json` adds made-up files (`{ "path": "text" }`, or `{ "path": { "base64": "…" } }` for a PDF or a photo) on top of the fixture,
such as a private tab's folder, which the public fixture must not name.

Options: `--vault small|full|big` (`big` adds folders of 500, 2,000 and 5,000 notes), `--dark`, `--phone`,
`--width PIXELS` (the window's width, 1440 without it: look at 1130 and 1600 too), `--height PIXELS` (more of a long page at once), `--motion` (leaves transitions and
animations on, to judge or time a movement),
`--url` (use a dev server already running instead of starting one on a free port: `http://localhost:5173` is enough), `--wait SECONDS`.
`--vault full` opens a vault with a year in it: 300 notes with tables, pictures and drawings, a journal, four months of AI sessions with
usage, a feed half read, a book half read with highlights, a Home board. Judge a page with it as well as empty; with `--samples` or
`--references` the example tabs bring their own files too. It is `fullVault.mjs`, its words `fullSubjects.mjs`; all of it is invented. Its clock runs from the same morning.
The made-up vault is `frontend/scripts/look/fixtureVault.mjs`: the same files every run. The clock, random
numbers and animations are fixed, so two runs of unchanged code give identical pictures. It also
prints any error the page logged, and fails when the page loaded one package from two addresses. It needs Google Chrome installed (it uses `playwright-core`,
which brings no browser of its own).

## Steps: how a page is walked through

A page is its address, then steps after `@`, in both tools: `tab/choir@Songs@Add song@type:Dreams@Save`.

| Step | Does |
|---|---|
| `Songs`, `Edit file`, `Every shape.md` | clicks what reads exactly that: a button or a field by its name (an icon's too), then a row, tab or link, then any other text; in the open dialog, panel or menu first, then behind it. So `Songs` is the sidebar's row, not a heading that says the same |
| `drop:made-up` | gives the page a file, or every file in a folder, as if dropped or chosen: to the last place for files on screen |
| `type:some words` | types into the field that has the focus, or the open dialog's first when none in it has |
| `press:Meta+k` | presses a key or a shortcut (search, here) |
| `see:7 meter readings` | waits up to 30 seconds until the words are there; the page fails when they never come |
| `hold:Garden plan.md`, `hold:200,460` | holds a finger on that text or place, for a menu (`look` only) |

Quote a step with spaces. Open folders are remembered from page to page in `look`, so click a folder once. A tab, too, opens where the last page left it: begin each walk with its first view (`tab/plants@Today@…`).
A picture is taken a few seconds after the last step, when a notice such as "Saved" has gone: `--wait 1` shows it.

## A page that needs the desktop app: `npm run look:app -- <page>`

For what a browser cannot do, such as a tab that reads the PDFs, spreadsheets or zips dropped on it, or a key and a password that are kept:

```bash
cd frontend
npm run look:app -- "tab/electricity@Add files@drop:/tmp/bills@see:4 bills" "tab/electricity@Files@Enter password@type:abc@Open" --out /tmp/shots
npm run look:app -- --pages kept "tab/electricity@Months" --dark --out /tmp/shots     # the pages built last time
```

One picture at the end of each page. Each page is loaded anew in the same made-up vault, so the second finds what the first brought in; the next run starts empty. `--add-files FILE.json` puts files in the vault first, as for `look`, `--wait SECONDS` is the rest after each step (1.5). It ends with 1 when a step failed. Nothing it needs is on screen or in the Dock, and it cannot reach the internet. After a change to a page, leave `--pages kept` out: it builds them again (half a minute).

## The checks of the desktop app: `npm run look:app`

```bash
cd frontend
npm run look:app                        # build, every check, then each place against its memory limit (about two and a half minutes)
npm run look:app -- --pages kept        # main or preload changed, the pages did not (under a minute)
npm run look:app -- note quit           # only these checks
npm run look:app -- --out /tmp/shots    # where the pictures go
npm run look:app -- weigh places        # each place and tab against its memory limit (70 s); --places /tab/<id> for one (under a minute)
npm run look:app -- weigh page          # the app as a weak computer has it: start, page, use or rest
npm run look:app -- weigh start --vault real --profile   # memory with years of notes and AI sessions, and who asked for it; keeps 4 GB in .cache/look-app
npm run look:app -- weigh rest --sessions 30   # what it does while nobody touches it, by name: timers, frames, files, requests
```

It starts the real main process and preload with the built pages, on a made-up vault, and shows
nothing: no Dock icon, no window, no sound. The checks: `opens`, `note` (save, quit, open again),
`window` (a second one), `web` (a web card, an HTML drawing), `refuses` (a path outside the vault,
another site in the app's window, another site on the bridge), `engine` (what an engine may do with a file in the vault), `pdf`, `settings`, `problems` (the error
log, a killed page, a killed app), `quit` (in the middle of typing). It ends every process it started, also when a check fails, and stops 150
seconds after the build. The weighing waits until no `npm run check` runs on this computer, tries a place that broke off once more, and weighs one over its limit again alone; if the computer is busy even then, it says so and judges nothing. It is not part of `npm run check`. To check something new,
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

## When the pictures look wrong everywhere

A dev server reads the Tailwind config only when it starts. One left running across a style change serves the old styles, so named sizes fall back to 16 px and the page looks wrong everywhere (a server 8 days old did this, 2026-12-18). So the dev server now restarts itself when `tailwind.config.js` or `postcss.config.js` changes (the `thinking-space-restart-on-style-config` plugin in `vite.config.ts`); a server started before that plugin existed still has to be restarted by hand.

**Each dev server keeps its prebuilt packages to itself**, in `frontend/.cache/vite` (`vite-<port>` when `--port` is given; `viteCacheDir.ts`). They were in `node_modules/.vite`, which worktrees share by symlink. Starting a server in one worktree rewrote the files under every other one, and those then served one package at two addresses: "multiple instances of @codemirror/state are loaded", or "Failed to fetch dynamically imported module", on some loads only (2026-12-22). `tests/devServerPackages.test.ts` holds this. A server started before the change still shares the old folder: restart it.
