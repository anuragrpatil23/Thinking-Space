# CLAUDE.md

Canonical operating contract for any coding agent working in `Thinking Space` — Claude Code reads it natively, and `AGENTS.md` points non-Claude agents here so there is exactly one source of truth. Applies only when working inside this repo.

If this file conflicts with an assumption, follow this file + `DEVELOPMENT.md`.

## Start Here, By Task

Find your task; read that, then start. Do not read everything.

| You are asked to… | Read first |
|---|---|
| work for **someone who does not code** | [docs/workflows/README.md](docs/workflows/README.md), its first section: how to talk to them, and which guide fits what they said |
| build or change something **for one person** (a tracker, log, list, dashboard "for me"; "I want this app/artifact in here") | the skill `.claude/skills/build-personal-tab/SKILL.md` |
| change a building block tabs share (table, sidebar, panel, data hook) | [docs/personal-tabs/KIT.md](docs/personal-tabs/KIT.md), then [docs/contracts/CODE-ARCHITECTURE.md](docs/contracts/CODE-ARCHITECTURE.md) |
| add or change a feature of the app itself | [docs/workflows/README.md](docs/workflows/README.md) (pick the one guide for your job), then the contract for that area (table below) |
| find where something is, or where new code goes | [docs/CODEBASE-GUIDE.md](docs/CODEBASE-GUIDE.md) |
| touch Electron main, IPC, files, network or secrets | [docs/contracts/SECURITY.md](docs/contracts/SECURITY.md) |
| touch saving, deleting or the editor | [docs/contracts/DURABILITY.md](docs/contracts/DURABILITY.md), [docs/contracts/EDITOR.md](docs/contracts/EDITOR.md) |
| help someone set up their own copy of the app | [docs/workflows/set-up-a-persons-copy.md](docs/workflows/set-up-a-persons-copy.md) |
| ship | [docs/reference/CHECKPOINT-RITUAL.md](docs/reference/CHECKPOINT-RITUAL.md), and only when told to |
| check a change before saying it is done | `cd frontend && npm run check` ([docs/workflows/verify-a-change.md](docs/workflows/verify-a-change.md)) |
| anything else | [docs/README.md](docs/README.md): every doc, and when to read it |

Before writing any UI: look for the piece in [docs/personal-tabs/KIT.md](docs/personal-tabs/KIT.md) and in `frontend/src/components/lego_blocks/units/ui/`. Extend or generalise what exists; do not write a second one.

## Personal Tabs: When To Offer One

Thinking Space can give a person their own tab: a workspace with its own icon in the side rail, built for one thing they do, with its code in their own git repository and its data as plain files in their vault. Offer it, once, in plain words, when the person asks for something personal (a tracker, a log, a planner, "I keep this in a spreadsheet", "I want this artifact here"):

> Thinking Space can have its own tab for this, built just for you. All I need is a git repository where the tab's code will live — I can create a private one for you. Want me to?

Something for one person is never a fork and never an edit to the app's code: it is a personal tab, in a plain clone of the official repository, with the tab's code in the person's own repository at `my-tabs/`. Fork only when they ask to change the app for everyone.

Do not offer one when the thing touches nothing they would want with their notes (say a separate small app is fine), or when the change is to the app for everyone. Full rule: [docs/personal-tabs/README.md](docs/personal-tabs/README.md).

A personal tab is not the EPIC-3 vault extension platform, and it does not live in the Tools tab.

## Responsibility (Critical)

If Claude learns something durable, Claude must write it down — but **not** into this file by default. This file is the index; it has a hard 40k-char budget and lives in every session's context.

Where new knowledge goes:
- An **enforced rule** (something that must not regress) → the matching file in `docs/contracts/`, then one line here if a new contract file was created.
- A **block-level explanation** (why this code is shaped this way) → the file for that area in `docs/reference/blocks/` (a new area gets a new file and a line in its `README.md`).
- A **workflow** (how to do a kind of job) → its own file in `docs/workflows/`, and a line in that folder's `README.md`.
- A **record** (what was planned or decided at the time) → `docs/history/`. Never status in this file.
- **Active work** (what is being built, what came of it, what is left) → never in this repository. The person's own instructions may say where they keep it; else the commit message and your answer to them.

Leave it better, in the same change. If a doc sent you the wrong way, or you had to search for something a doc should have told you, fix that doc. If you built a piece a second tab could use, make it general and put it in the kit. Seven checks make drift fail instead of spread; when one fails, fix the cause, not the check:

| Check | Fails when |
|---|---|
| `frontend/tests/docsIntegrity.test.ts` | a doc link is dead, a path named in the core docs is gone, a doc is missing from its index, a workflow or blocks file passes 16k chars, a contract is missing from the table below, or this file passes 40k chars |
| `frontend/tests/kitCatalog.test.ts` | the kit exports a piece `docs/personal-tabs/KIT.md` does not describe, or the reverse |
| `frontend/tests/fileSize.test.ts` | a source file over 1,000 lines grew, or another passed 1,000 (the rule: [CODE-ARCHITECTURE.md](docs/contracts/CODE-ARCHITECTURE.md), "File Size") |
| `npm run tabs:check` (in `frontend/`) | a personal tab rebuilds a kit piece, reaches past the kit, or stores data outside the vault |
| `frontend/scripts/heavy-code.mjs` (part of `npm run check` and `npm run tabs:check`) | a file holds more than it did of what keeps memory or the graphics process busy: caches without an end, layers at rest, text sized by a zoom, glass, endless motion |
| `frontend/tests/privateFolderSeam.test.ts` | public code imports a folder most checkouts do not have |
| `frontend/tests/personalNames.test.ts` | the app's code, defaults or examples name one person's own folders |

A decision goes in the doc it changes. `AGENTS.md` needs no copy of anything: it is a pointer to this file.

## Working Style

- Think from first principles, then map to concrete code tradeoffs.
- Be concise and direct.
- Challenge weak assumptions with practical alternatives.
- Optimize for implementation momentum without sacrificing safety.

## Product Direction (Non-Negotiable)

Thinking Space is a platform. Thinking Space makes it easy to think and act on things that you care about. A tab can use any service, read and write your files, and be a rich application of its own.

Humans and AI work together because everything is plain files that both can read and write.

AI agents building well is at the heart of it. The app is meant to be production grade, easy to build on, and easy for both people and AI to work with. Writing good, clean, performant, efficient and long-term maintainable code is the cornerstone.

Rules this sets:
- Files are the truth.
- Build shared pieces in the kit, not features that serve only one use.
- Any big change says what it makes easier to think about or act on, before it is built.

## Locked Technical Decisions

1. Electron-first runtime for near-term milestones.
2. **YAML frontmatter in Markdown files** as source of truth for hierarchy and metadata.
3. **IndexedDB (Dexie.js)** as rebuildable in-browser cache for fast hierarchy queries.
4. **No SQLite / native DB as a store** — files are the only truth (YAML + IndexedDB). An engine rebuilt from the files and kept only in memory is a cache like IndexedDB and is allowed: a tab's SQL box runs DuckDB over the rows the tab read, writes nothing, and lets it go when the tab closes (2026-12-21).
5. **No backend.** The Python/FastAPI proxy was removed (2026-12-18); nothing runs a server. The web app opens its folder in the browser and has no AI.
6. **Folders are arbitrary** — hierarchy lives in YAML `parent` fields, not folder structure.
7. Related retrieval starts with lexical search via IndexedDB full-text.
8. Local-only extensions first; no early remote code execution.
9. AI local-first: Ollama (Electron) or WASM LLM (web/PWA).
10. One shared markdown orchestrator (`MarkdownViewerOrch.tsx`) for view and edit — no page-specific editor overlays.
11. **Editor = one CM6 engine, decorations on top** — no ProseMirror/Notion block model, ever. See [docs/contracts/EDITOR.md](docs/contracts/EDITOR.md).
12. **Lego blocks + orchestrators** everywhere. See [docs/contracts/CODE-ARCHITECTURE.md](docs/contracts/CODE-ARCHITECTURE.md).
13. **No embedded terminal.** Users run agents in their own terminal. Do not bring it back.
14. **Nothing new goes in the Tools tab.** What one person needs is a personal tab. The AI Chat and Web pages were removed (2026-12-17); live sites belong on the Home canvas as web cards.

## Enforced Contracts

Read the file before touching that area. Each one exists because something already regressed — except Assignment and Highlights, written ahead of their mechanisms because their failure modes are silent rather than a crash.

| Contract | One-line rule | Where |
|---|---|---|
| Security | Renderer is untrusted; main process is the trust boundary. No `nodeIntegration`, no unvalidated vault paths, no unpinned child `cwd`. | [docs/contracts/SECURITY.md](docs/contracts/SECURITY.md) |
| Startup performance | Heavy vendors never statically reachable from the entry; startup JS ≤ 2.4 MB. | [docs/contracts/STARTUP-PERFORMANCE.md](docs/contracts/STARTUP-PERFORMANCE.md) |
| iOS memory | An iOS-only crash with no JS error is a WebContent memory kill until proven otherwise. | [docs/contracts/IOS-MEMORY.md](docs/contracts/IOS-MEMORY.md) |
| Energy and memory | No unconditional periodic timers; reading holds the display awake, nothing else does; a cache has an end, nothing is a layer at rest, a change costs what the change costs, and a page behind another does nothing. | [docs/contracts/ENERGY.md](docs/contracts/ENERGY.md) |
| Durability | Typed text is never only in the buffer, in any save mode; a write never truncates the previous version; emptiness includes canvas; a crash during cleanup never deletes. | [docs/contracts/DURABILITY.md](docs/contracts/DURABILITY.md) |
| Code architecture | Units / integrations / hooks / orchestrators, with mandatory `*Block` / `use*` / `*Orch` naming; UI may import a service block directly, and an `*Orch` is a real workflow, never a pass-through to one block; one general piece shared by F9 and personal tabs, never a second copy; a personal tab imports only the kit. | [docs/contracts/CODE-ARCHITECTURE.md](docs/contracts/CODE-ARCHITECTURE.md) |
| Editor | One CM6 engine + decorations; markdown on disk stays byte-identical. | [docs/contracts/EDITOR.md](docs/contracts/EDITOR.md) |
| Derivation | AI-activity strata are re-derivable from raw sessions; never file a record under a derived address or a position; a hash over inputs cannot see a code change (name the lever); absence is not evidence; derived layers fail loudly; hooks capture, the app derives; authorship changes only when someone speaks — automation never holds a sitting open; whose time it is follows who asked, and no window mixes the person's and an agent's; an automatic run may create a derived record but only a human may replace one. | [docs/contracts/DERIVATION.md](docs/contracts/DERIVATION.md) |
| Assignment | Every session gets a disposition ("not an undertaking" is one); AI proposes, a human mints; never clear the pending ledger; the queue is the product. | [docs/contracts/ASSIGNMENT.md](docs/contracts/ASSIGNMENT.md) |
| Highlights | The `reading/highlights/` store (vault root) is the truth for every format: one folder per source, at most two files per install (text, ink); Pencil ink is first-class in the same store; a highlight is journalled before it is written, shown without opening its source, and never deleted by inference; PDF embedding is an export, and the importer uses deterministic ids. | [docs/contracts/HIGHLIGHTS.md](docs/contracts/HIGHLIGHTS.md) |
| Diagram formats | One description of the model, run and method files (`diagram-formats.schema.json`); a format change is a change to it first, then the writer and the parser; copies by script, never by hand. | [docs/contracts/DIAGRAM-FORMATS.md](docs/contracts/DIAGRAM-FORMATS.md) |
| UI styles | Screens use the named colours, font sizes and shadows, never fixed greys, pixel sizes or one-off values; the style-drift count per file only goes down; a named thing gets its icon from the icon store (`APP_ICONS`), and any other icon is still free. | [docs/contracts/UI-STYLES.md](docs/contracts/UI-STYLES.md) |
| Apple HIG | Behave like a Mac and iPhone app: the arrow over controls, focus rings for the keyboard only, the shared fields, 44pt touch targets, HIG sizes and type; keep the app's own look and never Apple's marks. | [docs/contracts/APPLE-HIG.md](docs/contracts/APPLE-HIG.md) |
| Platforms | Inside the app a vault path has `/` on every computer, turned once where it enters the page; one watch for the whole vault, never one a folder; a program of macOS's has an answer for where it is missing. | [docs/contracts/PLATFORMS.md](docs/contracts/PLATFORMS.md) |
| iOS native chrome | Locked chrome/sync-indicator/settings-roaming design; do not resurrect rejected variants. | [docs/contracts/IOS-NATIVE-CHROME.md](docs/contracts/IOS-NATIVE-CHROME.md) |

## Where Things Live

| What | Where |
|---|---|
| System map (processes, trust boundaries, data flow) | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Repo layout, how to find code | [docs/CODEBASE-GUIDE.md](docs/CODEBASE-GUIDE.md) |
| Workflows: one guide per kind of job, and the checks before done | [docs/workflows/README.md](docs/workflows/README.md) |
| Personal tabs: what they are, the kit, design, data, starters | [docs/personal-tabs/README.md](docs/personal-tabs/README.md) |
| The kit: what a personal tab imports from, by five names (`UIKit`, `DataKit`, `DocumentKit`, `ServiceKit`, `AIKit`) | `frontend/src/kit/` |
| Working tabs to copy from; whole tabs that show what one can do | `frontend/src/personal_extension/reference-tabs/`, `frontend/src/personal_extension/example-tabs/` |
| Why a part of the code is shaped the way it is, one file per area | [docs/reference/blocks/README.md](docs/reference/blocks/README.md) |
| `thinkspc` CLI + multi-agent discipline | [docs/reference/THINKSPC-CLI.md](docs/reference/THINKSPC-CLI.md) |
| A copy's own name and icon, and the data folder, Keychain name and bundle id that never change | [docs/reference/APP-IDENTITY.md](docs/reference/APP-IDENTITY.md) |
| Checkpoint ship ritual + Telegram notification channel | [docs/reference/CHECKPOINT-RITUAL.md](docs/reference/CHECKPOINT-RITUAL.md) |
| YAML schema (source of truth for hierarchy) | [docs/ADR-004-YAML-Architecture.md](docs/ADR-004-YAML-Architecture.md) |
| Capability system / workspace schema | [docs/ADR-005-Agent-Capabilities.md](docs/ADR-005-Agent-Capabilities.md), [docs/ADR-006-Agent-Workspace-Schema.md](docs/ADR-006-Agent-Workspace-Schema.md) |
| What was built and removed, and why (history) | [DEVELOPMENT.md](DEVELOPMENT.md) |
| Product overview, quick start | [README.md](README.md) |
| Multi-agent handoff protocol | [agents/README.md](agents/README.md) |
| Docs index | [docs/README.md](docs/README.md) |

## Startup Sequence (Claude Sessions)

1. This file is auto-loaded — it holds the locked decisions and points at everything else. Use "Start Here, By Task" above.
2. Read the contract or reference doc for the area you're about to touch. Don't read them all.
3. Asked to pick up or continue a piece of work? Its record is where the person keeps it (their own instructions say), and in the git history; never in this file.

This file records rules, not status. What is done, in progress or next never goes here.

## Quality Bar

Every task completion should answer: how it makes this a better place to think or a better base to build on, which guardrails were preserved, what tests/validations were run, and what docs were updated for the next agent.

## Shipping

To let the user test a change, start the dev server (`./build.sh dev`, http://localhost:5173) and say it is up. Never launch a development Electron: it shows up as a second app in the Dock. What the web app cannot show (main, preload, windows, web cards, PDF export, quitting) is checked with `cd frontend && npm run look:app`, which runs the real app hidden on a made-up vault. Signing, the Keychain, notifications, updates and the Dock still need a ship ([verify-a-change.md](docs/workflows/verify-a-change.md)). Ship only when the user says to, not on your own initiative. At a major checkpoint (user-visible feature or fix, verified), once told: commit + push, then `./scripts/checkpoint-ship.sh` in the background; add `./scripts/checkpoint-ship-ios.sh` if iOS surfaces changed. Details and caveats: [docs/reference/CHECKPOINT-RITUAL.md](docs/reference/CHECKPOINT-RITUAL.md).

## Scope Boundary

These instructions apply to `Thinking Space` only.
