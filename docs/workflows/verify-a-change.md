# Verify a change

**Use when:** a change is finished and you want to know how much checking it needs.

## As much as the change needs

| The change | Check |
|---|---|
| small, in code that is there | `npm run typecheck:src` and the test file that covers it (`npx vitest run tests/<name>.test.ts`). The layout could break? One picture of that page (`npm run look -- <page>`) |
| a view, a panel, a tab | the same; for a tab `npm run tabs:check`; one sheet of pictures (`npm run look -- sheet DIR`) |
| saving, deleting, the main process, security, a piece many places use | the whole check, once, when it is finished |
| what is about to be merged or shipped | the whole check |

Everything else on this page is for when you need it. More checks than these cost the person's plan and find nothing.

## The whole check

One command runs every part at the same time and reports each one, so one failure does not hide another:

```bash
cd frontend && npm run check
```

It passes on unchanged code, so a failure is yours
until you have shown otherwise. The parts, when you want one alone (from `frontend/`):

| Part | Covers | First run | After that |
|---|---|---|---|
| `npm run typecheck` | `src`, the private and personal tab folders in it, `tests` | 18 s | 3 s; 18 s again after changing what a widely imported file exports |
| `npm run typecheck:electron` | the main process | 1 s | 1 s |
| `npm run lint` | all of `frontend/`, errors only | 11 s | 1 s |
| `npm run tabs:check` | the personal-tab rules | under 1 s | under 1 s |
| `npm run look:app -- weigh places --places /tab/<id>` | what one place or tab holds in memory, against its limit; not part of `check`: for a change to a cache, a canvas or thousands of rows, and with `look:app` before a ship | 3 min | under a minute |
| `npm test` | vitest: `tests/` and the private folder's tests | 13 s | 11 s |

`npm run check` (`frontend/scripts/check.mjs`) runs them side by side, and the private style-drift count when the
private folder is there. It prints one line per part, its time and test count, and what broke in any part that
failed, short, with the file that has all of it. What it buys is every failure in one run.

**Test files share a program.** One takes the next file when nothing of the last one is left in it, and is ended when
something is (`frontend/scripts/test-pool/`); the app's modules, the mocks and the page are new for each file. A test
that fails only in the check: `OWN_PROCESS=1 npx vitest run` gives each file its own program and shows whether sharing
is why. `TEST_POOL_SAYS=1` prints what each file left and what it cost.

It keeps every core busy, and often several agents work on one computer. So only one runs at a time (the next one waits and says for whom), it gives way to what the person is doing, and commits that passed on this computer in the last twelve hours are not checked again: it says so and ends well. That holds only when everything is committed, in the personal tabs' repositories too. So commit first, then check: whoever merges those commits as they are need not check them a second time. `npm run check -- --again` runs it all the same.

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

How to use the first two, and to walk through a page by steps: [see-it-on-screen.md](see-it-on-screen.md).
What shows only in the person's own app, with their yes: [steer-the-installed-app.md](steer-the-installed-app.md).
Whether it made the app heavier, and why: [find-what-holds-memory.md](find-what-holds-memory.md).
What only an iPhone shows (the dock, the keyboard): [look-in-the-iphone-simulator.md](look-in-the-iphone-simulator.md).
