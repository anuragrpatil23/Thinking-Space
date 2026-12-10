# CLAUDE.md

Canonical operating contract for any coding agent working in `Thinking Space` — Claude Code reads it natively, and `AGENTS.md` points non-Claude agents here so there is exactly one source of truth. Applies only when working inside this repo.

If this file conflicts with an assumption, follow this file + `DEVELOPMENT.md`.

## Start Here, By Task

Find your task; read that, then start. Do not read everything.

| You are asked to… | Read first |
|---|---|
| build or change something **for one person** (a tracker, log, list, dashboard "for me"; "I want this app/artifact in here") | the skill `.claude/skills/build-personal-tab/SKILL.md` |
| change a building block tabs share (table, sidebar, panel, data hook) | [docs/personal-tabs/KIT.md](docs/personal-tabs/KIT.md), then [docs/contracts/CODE-ARCHITECTURE.md](docs/contracts/CODE-ARCHITECTURE.md) |
| add or change a feature of the app itself | [docs/PLAYBOOKS.md](docs/PLAYBOOKS.md) (pick the numbered recipe), then the contract for that area (table below) |
| find where something is, or where new code goes | [docs/CODEBASE-GUIDE.md](docs/CODEBASE-GUIDE.md) |
| touch Electron main, IPC, files, network or secrets | [docs/contracts/SECURITY.md](docs/contracts/SECURITY.md) |
| touch saving, deleting or the editor | [docs/contracts/DURABILITY.md](docs/contracts/DURABILITY.md), [docs/contracts/EDITOR.md](docs/contracts/EDITOR.md) |
| help someone set up their own copy of the app | [docs/PLAYBOOKS.md](docs/PLAYBOOKS.md) section 12 |
| ship | [docs/reference/CHECKPOINT-RITUAL.md](docs/reference/CHECKPOINT-RITUAL.md), and only when told to |
| anything else | [docs/README.md](docs/README.md): every doc, and when to read it |

Before writing any UI: look for the piece in [docs/personal-tabs/KIT.md](docs/personal-tabs/KIT.md) and in `frontend/src/components/lego_blocks/units/ui/`. Extend or generalise what exists; do not write a second one.

## Personal Tabs: When To Offer One

Thinking Space can give a person their own tab: a workspace with its own icon in the side rail, built for one thing they do, with its code in their own git repository and its data as plain files in their vault. Offer it, once, in plain words, when the person asks for something personal (a tracker, a log, a planner, "I keep this in a spreadsheet", "I want this artifact here"):

> Thinking Space can have its own tab for this, built just for you. All I need is a git repository where the tab's code will live — I can create a private one for you. Want me to?

Do not offer one when the thing touches nothing they would want with their notes (say a separate small app is fine), or when the change is to the app for everyone. Full rule: [docs/personal-tabs/README.md](docs/personal-tabs/README.md).

## Responsibility (Critical)

If Claude learns something durable, Claude must write it down — but **not** into this file by default. This file is the index; it has a hard 40k-char budget and lives in every session's context.

Where new knowledge goes:
- An **enforced rule** (something that must not regress) → the matching file in `docs/contracts/`, then one line here if a new contract file was created.
- A **block-level explanation** (why this code is shaped this way) → `docs/reference/KEY-BLOCKS.md`.
- A **recipe** (how to make a kind of change) → `docs/PLAYBOOKS.md`.
- **Active work** (tasks, plans, handoffs) → the organizer (`thinkspc`), not markdown.

Leave it better, in the same change. If a doc sent you the wrong way, or you had to search for something a doc should have told you, fix that doc. If you built a piece a second tab could use, make it general and put it in the kit. Four checks make drift fail instead of spread; when one fails, fix the cause, not the check:

| Check | Fails when |
|---|---|
| `frontend/tests/docsIntegrity.test.ts` | a doc link is dead, a path named in the core docs is gone, a doc is missing from `docs/README.md`, a contract is missing from the table below, or this file passes 40k chars |
| `frontend/tests/kitCatalog.test.ts` | the kit exports a piece `docs/personal-tabs/KIT.md` does not describe, or the reverse |
| `npm run tabs:check` (in `frontend/`) | a personal tab rebuilds a kit piece, reaches past the kit, or stores data outside the vault |
| `frontend/tests/privateFolderSeam.test.ts` | public code imports a folder most checkouts do not have |

Mirror durable project knowledge to organizer principles/decision records in `lifeblood_systems/thinkingspace.ai/thinking-organizer/*`. `AGENTS.md` needs no mirroring — it is a pointer to this file.

## Working Style

- Think from first principles, then map to concrete code tradeoffs.
- Be concise and direct.
- Challenge weak assumptions with practical alternatives.
- Optimize for implementation momentum without sacrificing safety.

## Product Direction (Non-Negotiable)

The app must be built as all three from the ground up:

1. **Thinking space for individuals** — fast, local, hierarchical thinking. For knowledge workers, researchers, writers, founders who arrive at "I need a better way to organize my thoughts."
2. **Place where humans and AI work together** — thinking and AI assistance in one contextual workspace. For AI-savvy users who arrive at "AI tools are useful but disconnected from where I actually think."
3. **AI agent management space for humans** — agent orchestration/visibility integrated with human thought workflows. For power users and multi-agent operators who arrive at "I'm running AI agents but have nowhere to manage them alongside my own thoughts."

These are architecture constraints, not optional positioning variants:
- Do not design isolated feature silos serving only one pillar.
- Prefer shared primitives that strengthen all three.
- Any major change must state pillar impact before implementation.

## Phase Order

`DEVELOPMENT.md` is source of truth for implementation phases and detailed architecture.

Current status (v2.8) — DONE: Phase 0–5, Agent Capability Transport, EPIC-3 (Extension Platform), Live Source Mode + Rebuild Pipeline, Notebook workspace upgrades, native iPhone shell/chrome.

The Embedded Terminal was **removed** on 2026-12-10 (decided 2026-07-16: overkill; users run agents in their own terminal). Do not bring it back. The Tools tab was emptied the same day and is being retired: its rail icon is hidden for every profile (once; Settings → Navigation can show it again), the page stays routable until it is removed, and nothing new goes in it (the password manager went too, all of its code; the encrypted vault file `.thinking-space/password-manager/vault.ltm-passwords.json` in the notes vault is left in place); AI Chat and Web are reached from ⌘K. The pages for Insights, Excalidraw++, AI Capabilities, AI Steward queue, AI Integrity Fix and Heading Assignments are gone; their services remain for `thinkspc`.

Personal tabs (added 2026-12-10) are how the app is extended for one person: a folder found on disk, its own rail icon, the same frame and pieces as F9. They are not the EPIC-3 vault extension platform, and they do not live in the Tools tab. The four sample tabs (`starter-tabs/`) show in the dev server; in the installed app, Settings → Developer → "Show sample tabs" turns them on.

Next up: EPIC-5 (AI Actions Everywhere), then EPIC-6 (Optional Remote/Agent Backends, later).

## Locked Technical Decisions

1. Electron-first runtime for near-term milestones.
2. **YAML frontmatter in Markdown files** as source of truth for hierarchy and metadata.
3. **IndexedDB (Dexie.js)** as rebuildable in-browser cache for fast hierarchy queries.
4. **No SQLite / native DB** — removed in favor of YAML + IndexedDB.
5. **No backend required** for core features (hierarchy, editing, AI actions).
6. **Folders are arbitrary** — hierarchy lives in YAML `parent` fields, not folder structure.
7. Related retrieval starts with lexical search via IndexedDB full-text.
8. Local-only extensions first; no early remote code execution.
9. AI local-first: Ollama (Electron) or WASM LLM (web/PWA).
10. One shared markdown orchestrator (`MarkdownViewerOrch.tsx`) for view and edit — no page-specific editor overlays.
11. **Editor = one CM6 engine, decorations on top** — no ProseMirror/Notion block model, ever. See [docs/contracts/EDITOR.md](docs/contracts/EDITOR.md).
12. **Lego blocks + orchestrators** everywhere. See [docs/contracts/CODE-ARCHITECTURE.md](docs/contracts/CODE-ARCHITECTURE.md).

## Enforced Contracts

Read the file before touching that area. Each one exists because something already regressed — except Assignment and Highlights, written ahead of their mechanisms because their failure modes are silent rather than a crash.

| Contract | One-line rule | Where |
|---|---|---|
| Security | Renderer is untrusted; main process is the trust boundary. No `nodeIntegration`, no unvalidated vault paths, no unpinned child `cwd`. | [docs/contracts/SECURITY.md](docs/contracts/SECURITY.md) |
| Startup performance | Heavy vendors never statically reachable from the entry; startup JS ≤ 2.4 MB. | [docs/contracts/STARTUP-PERFORMANCE.md](docs/contracts/STARTUP-PERFORMANCE.md) |
| iOS memory | An iOS-only crash with no JS error is a WebContent memory kill until proven otherwise. | [docs/contracts/IOS-MEMORY.md](docs/contracts/IOS-MEMORY.md) |
| Energy | No unconditional periodic timers; reading holds the display awake, nothing else does. | [docs/contracts/ENERGY.md](docs/contracts/ENERGY.md) |
| Durability | Typed text is never only in the buffer, in any save mode; a write never truncates the previous version; emptiness includes canvas; a crash during cleanup never deletes. | [docs/contracts/DURABILITY.md](docs/contracts/DURABILITY.md) |
| Code architecture | Units / integrations / hooks / orchestrators, with mandatory `*Block` / `use*` / `*Orch` naming; one general piece shared by F9 and personal tabs, never a second copy; a personal tab imports only the kit. | [docs/contracts/CODE-ARCHITECTURE.md](docs/contracts/CODE-ARCHITECTURE.md) |
| Editor | One CM6 engine + decorations; markdown on disk stays byte-identical. | [docs/contracts/EDITOR.md](docs/contracts/EDITOR.md) |
| Derivation | AI-activity strata are re-derivable from raw sessions; never file a record under a derived address or a position; a hash over inputs cannot see a code change (name the lever); absence is not evidence; derived layers fail loudly; hooks capture, the app derives; authorship changes only when someone speaks — automation never holds a sitting open; whose time it is follows who asked, and no window mixes the person's and an agent's; an automatic run may create a derived record but only a human may replace one. | [docs/contracts/DERIVATION.md](docs/contracts/DERIVATION.md) |
| Assignment | Every session gets a disposition ("not an undertaking" is one); AI proposes, a human mints; never clear the pending ledger; the queue is the product. | [docs/contracts/ASSIGNMENT.md](docs/contracts/ASSIGNMENT.md) |
| Highlights | The `reading/highlights/` store (vault root) is the truth for every format: one folder per source, at most two files per install (text, ink); Pencil ink is first-class in the same store; a highlight is journalled before it is written, shown without opening its source, and never deleted by inference; PDF embedding is an export, and the importer uses deterministic ids. | [docs/contracts/HIGHLIGHTS.md](docs/contracts/HIGHLIGHTS.md) |
| Diagram formats | One description of the model, run and method files (`diagram-formats.schema.json`); a format change is a change to it first, then the writer and the parser; copies by script, never by hand. | [docs/contracts/DIAGRAM-FORMATS.md](docs/contracts/DIAGRAM-FORMATS.md) |
| iOS native chrome | Locked chrome/sync-indicator/settings-roaming design; do not resurrect rejected variants. | [docs/contracts/IOS-NATIVE-CHROME.md](docs/contracts/IOS-NATIVE-CHROME.md) |

## Where Things Live

| What | Where |
|---|---|
| System map (processes, trust boundaries, data flow) | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Repo layout, how to find code | [docs/CODEBASE-GUIDE.md](docs/CODEBASE-GUIDE.md) |
| Change recipes + verify/ship checklist | [docs/PLAYBOOKS.md](docs/PLAYBOOKS.md) |
| Personal tabs: what they are, the kit, design, data, starters | [docs/personal-tabs/README.md](docs/personal-tabs/README.md) |
| The kit (the one import a personal tab uses) | `frontend/src/components/kit/index.ts` |
| Working tabs to copy from | `frontend/src/personal_extension/starter-tabs/` |
| Annotated key blocks (services, intelligence, Electron main) | [docs/reference/KEY-BLOCKS.md](docs/reference/KEY-BLOCKS.md) |
| `thinkspc` CLI + multi-agent discipline | [docs/reference/THINKSPC-CLI.md](docs/reference/THINKSPC-CLI.md) |
| Checkpoint ship ritual + Telegram notification channel | [docs/reference/CHECKPOINT-RITUAL.md](docs/reference/CHECKPOINT-RITUAL.md) |
| YAML schema (source of truth for hierarchy) | [docs/ADR-004-YAML-Architecture.md](docs/ADR-004-YAML-Architecture.md) |
| Capability system / workspace schema | [docs/ADR-005-Agent-Capabilities.md](docs/ADR-005-Agent-Capabilities.md), [docs/ADR-006-Agent-Workspace-Schema.md](docs/ADR-006-Agent-Workspace-Schema.md) |
| Phases, internal dev docs | [DEVELOPMENT.md](DEVELOPMENT.md) |
| Product overview, quick start | [README.md](README.md) |
| Multi-agent handoff protocol | [agents/README.md](agents/README.md) |
| Docs index | [docs/README.md](docs/README.md) |

## Startup Sequence (Claude Sessions)

1. This file is auto-loaded — it holds the locked decisions and points at everything else. Use "Start Here, By Task" above.
2. Check active tasks: `./thinkspc organizer.nodes.search --query "status active" --limit 10`
3. Read the contract or reference doc for the area you're about to touch. Don't read them all.

## Quality Bar

Every task completion should answer: which pillar(s) improved, which guardrails were preserved, what tests/validations were run, and what docs were updated for the next agent.

## Shipping

To let the user test a change, start the dev server (`./build.sh dev`, http://localhost:5173) and say it is up. Ship only when the user says to, not on your own initiative. At a major checkpoint (user-visible feature or fix, verified), once told: commit + push, then `./scripts/checkpoint-ship.sh` in the background; add `./scripts/checkpoint-ship-ios.sh` if iOS surfaces changed. Details and caveats: [docs/reference/CHECKPOINT-RITUAL.md](docs/reference/CHECKPOINT-RITUAL.md).

## Scope Boundary

These instructions apply to `Thinking Space` only.
