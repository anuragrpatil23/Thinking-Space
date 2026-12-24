# CLAUDE.md

Canonical operating contract for any coding agent working in `Thinking Space` — Claude Code reads it natively, and `AGENTS.md` points non-Claude agents here so there is exactly one source of truth. Applies only when working inside this repo.

If this file conflicts with an assumption, follow this file + `DEVELOPMENT.md`.

## Start Here, By Task

Find your task; read that one thing, then start. A small change to code that is there needs none of it: see "Spend Few Tokens".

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
| check a change before saying it is done | the table below; more in [docs/workflows/verify-a-change.md](docs/workflows/verify-a-change.md) |
| anything else | [docs/README.md](docs/README.md): every doc, and when to read it |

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

Thinking Space can give a person their own tab: a workspace with its own icon in the side rail, built for one thing they do, with its code in their own git repository and its data as plain files in their vault. Offer it, once, in plain words, when the person asks for something personal (a tracker, a log, a planner, "I keep this in a spreadsheet", "I want this artifact here"):

> Thinking Space can have its own tab for this, built just for you. All I need is a git repository where the tab's code will live — I can create a private one for you. Want me to?

Something for one person is never a fork and never an edit to the app's code: it is a personal tab, in a plain clone of the official repository, with the tab's code in the person's own repository at `my-tabs/`. Fork only when they ask to change the app for everyone.

Do not offer one when the thing touches nothing they would want with their notes (say a separate small app is fine), or when the change is to the app for everyone. Full rule: [docs/personal-tabs/README.md](docs/personal-tabs/README.md).

A personal tab is not the EPIC-3 vault extension platform, and it does not live in the Tools tab.

## Writing Things Down

A small change needs no doc. Write down what would have saved you time, in the same change, and **not** in this file: it is in every session's context, so it holds rules and pointers only, never status, and may only get shorter.

- An **enforced rule** (it must not regress) → the file in `docs/contracts/`; a new file gets a line below.
- **Why code is shaped this way** → `docs/reference/blocks/`. **How to do a kind of job** → `docs/workflows/`. **What was planned or decided** → `docs/history/`.
- **Active work** → never in this repository: the commit message, your answer, and where the person keeps it.
- A doc sent you the wrong way, or did not say what you had to search for: fix it.

Checks make drift fail instead of spread, and say what to do: docs (links, sizes, indexes), the kit's catalogue, file sizes, `tabs:check`, heavy code, private folders and names. Fix the cause, not the check.

## Working Style

- Think from first principles, then map to concrete code tradeoffs.
- Be concise and direct.
- Challenge weak assumptions with practical alternatives.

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

Before touching one of these areas, read the heading that fits in its file; the first five and Derivation whole when you change how they work. Each exists because something regressed, or would silently.

| Contract | In one line | Where |
|---|---|---|
| Security | The page is untrusted, the main process is the boundary: no `nodeIntegration`, no unvalidated vault path, no unpinned child `cwd`. | [docs/contracts/SECURITY.md](docs/contracts/SECURITY.md) |
| Startup performance | Heavy vendors never statically reachable from the entry; startup JS ≤ 2.4 MB. | [docs/contracts/STARTUP-PERFORMANCE.md](docs/contracts/STARTUP-PERFORMANCE.md) |
| iOS memory | An iOS-only crash with no JS error is a memory kill until proven otherwise. | [docs/contracts/IOS-MEMORY.md](docs/contracts/IOS-MEMORY.md) |
| Energy and memory | No unconditional timers, no cache without an end, no layer at rest; a page behind another does nothing. | [docs/contracts/ENERGY.md](docs/contracts/ENERGY.md) |
| Durability | Typed text is never only in the buffer; a write never truncates the previous version; a crash during cleanup never deletes. | [docs/contracts/DURABILITY.md](docs/contracts/DURABILITY.md) |
| Code architecture | Units / integrations / hooks / orchestrators, named `*Block` / `use*` / `*Orch`; one general piece, never a second copy; a personal tab imports only the kit. | [docs/contracts/CODE-ARCHITECTURE.md](docs/contracts/CODE-ARCHITECTURE.md) |
| Editor | One CM6 engine + decorations; markdown on disk stays byte-identical. | [docs/contracts/EDITOR.md](docs/contracts/EDITOR.md) |
| Derivation | AI-activity layers can be made again from the raw sessions and fail loudly; only a human replaces a derived record. | [docs/contracts/DERIVATION.md](docs/contracts/DERIVATION.md) |
| Assignment | AI proposes, a human mints; never clear the pending ledger. | [docs/contracts/ASSIGNMENT.md](docs/contracts/ASSIGNMENT.md) |
| Highlights | `reading/highlights/` in the vault is the truth; journalled before written, never deleted by inference. | [docs/contracts/HIGHLIGHTS.md](docs/contracts/HIGHLIGHTS.md) |
| Diagram formats | A format change is first a change to `diagram-formats.schema.json`; copies by script. | [docs/contracts/DIAGRAM-FORMATS.md](docs/contracts/DIAGRAM-FORMATS.md) |
| UI styles | Named colours, sizes, shadows and icons (`APP_ICONS`), never fixed greys or one-off values. | [docs/contracts/UI-STYLES.md](docs/contracts/UI-STYLES.md) |
| Apple HIG | Behave like a Mac and iPhone app: arrow over controls, focus rings for the keyboard only, 44pt touch targets. | [docs/contracts/APPLE-HIG.md](docs/contracts/APPLE-HIG.md) |
| Platforms | A vault path has `/` on every computer; one watch for the whole vault; what only macOS has gets an answer elsewhere. | [docs/contracts/PLATFORMS.md](docs/contracts/PLATFORMS.md) |
| iOS native chrome | The bars' design is locked; do not resurrect rejected variants. | [docs/contracts/IOS-NATIVE-CHROME.md](docs/contracts/IOS-NATIVE-CHROME.md) |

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

## Shipping

To let the user test a change, start the dev server (`./build.sh dev`, http://localhost:5173) and say it is up. Never launch a development Electron: it shows up as a second app in the Dock. What the web app cannot show (main, preload, windows, web cards, PDF export, quitting) is checked with `cd frontend && npm run look:app`, which runs the real app hidden on a made-up vault. Signing, the Keychain, notifications, updates and the Dock still need a ship ([verify-a-change.md](docs/workflows/verify-a-change.md)). Ship only when the user says to, not on your own initiative. At a major checkpoint (user-visible feature or fix, verified), once told: commit + push, then `./scripts/checkpoint-ship.sh` in the background; add `./scripts/checkpoint-ship-ios.sh` if iOS surfaces changed. Details and caveats: [docs/reference/CHECKPOINT-RITUAL.md](docs/reference/CHECKPOINT-RITUAL.md).

## Scope Boundary

These instructions apply to `Thinking Space` only.
