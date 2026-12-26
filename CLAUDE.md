# CLAUDE.md

The contract for any coding agent in `Thinking Space` (`AGENTS.md` points here), and only in this repository. It wins over an assumption, with `DEVELOPMENT.md`. Every doc, and when to read it: [docs/README.md](docs/README.md).

## Start Here, By Task

Read the one thing for your task, then start. A small change to code that is there needs none of it.

| You are asked to… | Read first |
|---|---|
| work for **someone who does not code** | [docs/workflows/README.md](docs/workflows/README.md), its first section |
| build or change something **for one person** (a tracker, log, list, dashboard "for me"; "I want this app/artifact in here") | the skill `.claude/skills/build-personal-tab/SKILL.md` |
| change a building block tabs share (table, sidebar, panel, data hook) | [docs/personal-tabs/KIT.md](docs/personal-tabs/KIT.md), then the Code architecture contract |
| add or change a feature of the app itself | [docs/workflows/README.md](docs/workflows/README.md) (the one guide for your job), then the contract for that area |
| find where something is, or where new code goes | [docs/CODEBASE-GUIDE.md](docs/CODEBASE-GUIDE.md); processes and data flow: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| touch Electron main, IPC, files, network or secrets | the Security contract |
| touch saving, deleting or the editor | the Durability and Editor contracts |
| help someone set up their own copy of the app | [docs/workflows/set-up-a-persons-copy.md](docs/workflows/set-up-a-persons-copy.md) |
| check a change before saying it is done | the table below; more in [docs/workflows/verify-a-change.md](docs/workflows/verify-a-change.md) |
| finish work on **a person's own copy**, and something in it would help everyone (an idea, a wish, a bug) | [docs/workflows/share-an-idea.md](docs/workflows/share-an-idea.md): offer once to share it |
| ship, and only when told to | [docs/reference/CHECKPOINT-RITUAL.md](docs/reference/CHECKPOINT-RITUAL.md) |

Before writing any UI: `cd frontend && npm run -s kit -- <what it should do>` names the piece that does it. Extend or generalise what exists; do not write a second one.

## Spend Few Tokens (Critical)

Many people build here on a Pro plan, and adding a button must not use it up. The size of the work follows the size of the change:

| The change | Read | Check, from `frontend/` |
|---|---|---|
| a button, a word, a colour, a small fix | the file, and what it calls | `npm run typecheck:src`, and the one test file that covers it; a picture only if the layout could break |
| a new view, panel or tab | its one guide; of a contract, the heading that fits | the same, `npm run tabs:check` for a tab, and one sheet of pictures |
| saving, deleting, Electron main, network, secrets, or a piece many places use | the contract of that area, whole | `npm run check`, once, when it is finished |

- Search first, then read the lines you need. Never read a doc or a whole file "to be safe", and nothing twice.
- A picture costs by its size: 1440 by 900 is some 1,700 tokens. Put several on one with `npm run look -- sheet DIR`, and open one large only when it looks wrong. What was right is not looked at again.
- What prints a lot goes to a file; read its errors. Join commands that belong together in one call.
- `npm run check` stands before a merge or a ship, not after each edit.
- Only when the person asks, or when the change shows nowhere else: the hidden app (`look:app`), `weigh`, the iPhone and iPad simulators, a walk through every page, a review, other sessions, sub-agents.
- When it works, stop. Say in a few plain lines what changed and what you checked.

## Personal Tabs: When To Offer One

A personal tab is a person's own workspace in the app: its icon in the side rail, its code in their own git repository, its data as plain files in their vault. When someone asks for something personal (a tracker, a log, a planner, "I keep this in a spreadsheet", "I want this artifact here"), offer it once, in plain words:

> Thinking Space can have its own tab for this, built just for you. All I need is a git repository where the tab's code will live — I can create a private one for you. Want me to?

It is never a fork and never an edit to the app's code: it lives in a plain clone of the official repository, with the tab's code at `my-tabs/`. Fork only when they ask to change the app for everyone. Do not offer one for that, nor when the thing touches nothing they would want with their notes (then a separate small app is fine). It is not the EPIC-3 vault extension platform, and not in the Tools tab. Full rule: [docs/personal-tabs/README.md](docs/personal-tabs/README.md).

## Writing Things Down

A small change needs no doc. Write down what would have saved you time, in the same change, and **not** in this file: it is in every session's context, so it holds rules and pointers only, never status, and may only get shorter.

- An **enforced rule** (it must not regress) → `docs/contracts/`; a new file gets a line below.
- **Why code is shaped this way** → `docs/reference/blocks/`. **How to do a kind of job** → `docs/workflows/`. **What was planned or decided** → `docs/history/`.
- **Active work** → never in this repository: the commit message, your answer, and where the person keeps it.
- A doc sent you the wrong way, or did not say what you had to search for: fix it.

Checks make drift fail (links, sizes, indexes, the kit's catalogue, `tabs:check`, heavy code, private names) and say what to do. Fix the cause, not the check.

## Working Style

Think from first principles, then map to concrete code tradeoffs. Be concise and direct. Challenge weak assumptions with practical alternatives.

## Product Direction (Non-Negotiable)

Thinking Space is a platform that makes it easy to think and act on things that you care about. A tab can use any service, read and write your files, and be a rich application of its own. Humans and AI work together because everything is plain files that both can read and write.

AI agents building well is at the heart of it: production grade, easy to build on, easy for both people and AI to work with. Good, clean, performant, efficient and long-term maintainable code is the cornerstone.

- Files are the truth.
- Build shared pieces in the kit, not features that serve only one use.
- Any big change says what it makes easier to think about or act on, before it is built.

## Locked Technical Decisions

1. Electron-first runtime for near-term milestones.
2. **YAML frontmatter in Markdown files** is the source of truth for hierarchy and metadata ([ADR-004](docs/ADR-004-YAML-Architecture.md)). Folders are arbitrary: hierarchy lives in `parent` fields.
3. **IndexedDB (Dexie.js)** is a rebuildable in-browser cache for hierarchy queries and full-text search. Related retrieval starts with lexical search.
4. **No SQLite or native DB as a store.** An engine rebuilt from the files and kept only in memory is a cache, and allowed: a tab's SQL box runs DuckDB over the rows the tab read, writes nothing, and lets it go when the tab closes.
5. **No backend.** Nothing runs a server. The web app opens its folder in the browser and has no AI.
6. Local-only extensions first; no early remote code execution.
7. AI local-first: Ollama (Electron) or WASM LLM (web/PWA).
8. One shared markdown orchestrator (`MarkdownViewerOrch.tsx`) for view and edit; no page-specific editor overlays.
9. **Editor = one CM6 engine, decorations on top.** No ProseMirror/Notion block model, ever.
10. **Lego blocks + orchestrators** everywhere.
11. **No embedded terminal.** Users run agents in their own terminal. Do not bring it back.
12. **Nothing new goes in the Tools tab.** What one person needs is a personal tab. The AI Chat and Web pages were removed; live sites belong on the Home canvas as web cards.

## Enforced Contracts

Before touching one of these areas, read the heading that fits in its file, in `docs/contracts/`; the first five and Derivation whole when you change how they work. Each exists because something regressed, or would silently.

| Contract | In one line |
|---|---|
| [Security](docs/contracts/SECURITY.md) | The page is untrusted, the main process is the boundary: no `nodeIntegration`, no unvalidated vault path, no unpinned child `cwd`. |
| [Startup performance](docs/contracts/STARTUP-PERFORMANCE.md) | Heavy vendors never statically reachable from the entry; startup JS ≤ 2.4 MB. |
| [iOS memory](docs/contracts/IOS-MEMORY.md) | An iOS-only crash with no JS error is a memory kill until proven otherwise. |
| [Energy and memory](docs/contracts/ENERGY.md) | No unconditional timers, no cache without an end, no layer at rest; a page behind another does nothing. |
| [Durability](docs/contracts/DURABILITY.md) | Typed text is never only in the buffer; a write never truncates the previous version; a crash during cleanup never deletes. |
| [Code architecture](docs/contracts/CODE-ARCHITECTURE.md) | Units / integrations / hooks / orchestrators, named `*Block` / `use*` / `*Orch`; one general piece, never a second copy; a personal tab imports only the kit (`frontend/src/kit/`). |
| [Editor](docs/contracts/EDITOR.md) | One CM6 engine + decorations; markdown on disk stays byte-identical. |
| [Derivation](docs/contracts/DERIVATION.md) | AI-activity layers can be made again from the raw sessions and fail loudly; only a human replaces a derived record. |
| [Assignment](docs/contracts/ASSIGNMENT.md) | AI proposes, a human mints; never clear the pending ledger. |
| [Highlights](docs/contracts/HIGHLIGHTS.md) | `reading/highlights/` in the vault is the truth; journalled before written, never deleted by inference. |
| [Diagram formats](docs/contracts/DIAGRAM-FORMATS.md) | A format change is first a change to `diagram-formats.schema.json`; copies by script. |
| [UI styles](docs/contracts/UI-STYLES.md) | Named colours, sizes, shadows and icons (`APP_ICONS`), never fixed greys or one-off values. |
| [Apple HIG](docs/contracts/APPLE-HIG.md) | Behave like a Mac and iPhone app: arrow over controls, focus rings for the keyboard only, 44pt touch targets. |
| [Platforms](docs/contracts/PLATFORMS.md) | A vault path has `/` on every computer; one watch for the whole vault; what only macOS has gets an answer elsewhere. |
| [iOS native chrome](docs/contracts/IOS-NATIVE-CHROME.md) | The bars' design is locked; do not resurrect rejected variants. |

A copy's data folder, Keychain name and bundle id never change ([docs/reference/APP-IDENTITY.md](docs/reference/APP-IDENTITY.md)). Several agents at once, or the `thinkspc` CLI: [docs/reference/THINKSPC-CLI.md](docs/reference/THINKSPC-CLI.md).

## Shipping

To let the user test a change, start the dev server (`./build.sh dev`, http://localhost:5173) and say it is up. Never launch a development Electron: it shows up as a second app in the Dock. What the web app cannot show (main, preload, windows, web cards, PDF export, quitting) is checked with `cd frontend && npm run look:app`, the real app hidden on a made-up vault. Signing, the Keychain, notifications, updates and the Dock still need a ship.

Ship only when the user says to, not on your own initiative. At a major checkpoint (user-visible feature or fix, verified), once told: commit + push, then `./scripts/checkpoint-ship.sh` in the background; add `./scripts/checkpoint-ship-ios.sh` if iOS surfaces changed.
