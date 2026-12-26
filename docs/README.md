# docs/

The Thinking Space platform makes it easy to think and act on things that you care about. Each person builds
the tabs they need in their own copy, themselves or with their AI agent. The [README](../README.md) says what that means for them; these docs are how it is built.

Every doc in this folder, and when to read it. This is the only full list: a test
(`frontend/tests/docsIntegrity.test.ts`) fails when a doc is not linked here, when a link here
or in `CLAUDE.md` is dead, and when a path named in the core docs no longer exists.

`CLAUDE.md` at the repo root is where an agent starts: it routes by task into the docs below
and overrides them on conflict. Keep it thin (40k-char budget); new detail goes in one of
these files.

## How this folder is laid out

Each kind of knowledge has one home, and each folder has an index that says when to open what.

| Folder | Holds | Its index |
|---|---|---|
| `contracts/` | rules that must never regress | the table in `CLAUDE.md`, and below |
| [workflows/](workflows/) | how to do a kind of job, one guide each | [workflows/README.md](workflows/README.md) |
| [reference/blocks/](reference/blocks/) | why a part of the code is shaped the way it is, one file per area | [reference/blocks/README.md](reference/blocks/README.md) |
| `personal-tabs/` | everything about tabs built for one person | below |
| [history/](history/) | what was planned or decided at the time; not kept current | [history/README.md](history/README.md) |

Status (what is in progress or next) is in none of them. The person's own instructions may say where they keep it.

## Start here

| Doc | Read when |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | first time in the repo; any change that crosses processes or subsystems |
| [CODEBASE-GUIDE.md](CODEBASE-GUIDE.md) | finding code, or deciding where new code goes |
| [workflows/README.md](workflows/README.md) | doing any job: it names the one guide to follow |

## Contracts (enforced; read the one for the area you touch)

| Doc | Covers |
|---|---|
| [contracts/SECURITY.md](contracts/SECURITY.md) | what holds everywhere in Electron, the list of protected files, and which area's file to read |
| [contracts/security/](contracts/security/) | the security rules, one file per area: windows, files, linked folders, network, sessions, secrets, tabs, drawings |
| [contracts/STARTUP-PERFORMANCE.md](contracts/STARTUP-PERFORMANCE.md) | code-split boundaries and the startup JS budget |
| [contracts/IOS-MEMORY.md](contracts/IOS-MEMORY.md) | WebContent memory kills and how to diagnose them |
| [contracts/ENERGY.md](contracts/ENERGY.md) | timers, the screen wake lock |
| [contracts/DURABILITY.md](contracts/DURABILITY.md) | never losing typed text; atomic writes; deleting safely |
| [contracts/CODE-ARCHITECTURE.md](contracts/CODE-ARCHITECTURE.md) | blocks and orchestrators, naming, the kit, personal tabs |
| [contracts/EDITOR.md](contracts/EDITOR.md) | one CM6 engine, decorations on top |
| [contracts/DERIVATION.md](contracts/DERIVATION.md) | AI-activity layers that are re-derived from raw sessions |
| [contracts/ASSIGNMENT.md](contracts/ASSIGNMENT.md) | giving every AI session a disposition |
| [contracts/HIGHLIGHTS.md](contracts/HIGHLIGHTS.md) | the reading highlights store |
| [contracts/DIAGRAM-FORMATS.md](contracts/DIAGRAM-FORMATS.md) | the model, run and method diagram file formats |
| [contracts/UI-STYLES.md](contracts/UI-STYLES.md) | named colours, font sizes and shadows; the style-drift check |
| [contracts/APPLE-HIG.md](contracts/APPLE-HIG.md) | behaving like a Mac and iPhone app: pointer, focus, fields, sizes, menus and sheets, and the kit piece for each |
| [contracts/IOS-NATIVE-CHROME.md](contracts/IOS-NATIVE-CHROME.md) | native iPhone chrome, sync indicator, settings roaming |
| [contracts/PLATFORMS.md](contracts/PLATFORMS.md) | before main walks, watches or names files, or runs a program: what differs on Windows |

## Personal tabs (a workspace built for one person)

| Doc | Read when |
|---|---|
| [personal-tabs/FIRST-TAB.md](personal-tabs/FIRST-TAB.md) | **building one: start here**, from what the person said to a tab that works |
| [personal-tabs/README.md](personal-tabs/README.md) | what a personal tab is, where it lives, when to offer one |
| [personal-tabs/KIT.md](personal-tabs/KIT.md) | choosing a building block; adding one to the kit. Each kit's own page is in [personal-tabs/kit/](personal-tabs/kit/) |
| [personal-tabs/DESIGN.md](personal-tabs/DESIGN.md) | deciding what goes on a tab; the checklist before calling it done |
| [personal-tabs/DATA.md](personal-tabs/DATA.md) | how a tab keeps data, and which structure to pick |
| [personal-tabs/STARTERS.md](personal-tabs/STARTERS.md) | the working tabs to copy from |
| [personal-tabs/EXAMPLES.md](personal-tabs/EXAMPLES.md) | the three whole tabs people can try from Settings, and how trying and removing one works |
| [personal-tabs/COMMANDS.md](personal-tabs/COMMANDS.md) | a tab that brings commands of its own to `thinkspc` |
| [personal-tabs/ENGINES.md](personal-tabs/ENGINES.md) | the rare tab that needs code in the main process, and the person's yes |
| [personal-tabs/TESTS.md](personal-tabs/TESTS.md) | testing a tab; real documents through `TAB_FIXTURES_DIR` |

## Reference (how a particular part works)

| Doc | Covers |
|---|---|
| [reference/blocks/README.md](reference/blocks/README.md) | the index of key blocks, one file per area |
| [reference/THINKSPC-CLI.md](reference/THINKSPC-CLI.md) | the `thinkspc` capability runner and multi-agent discipline |
| [reference/APP-IDENTITY.md](reference/APP-IDENTITY.md) | a copy's own name and icon: the file, what never changes, how each build takes it |
| [reference/SHIP-TOOL.md](reference/SHIP-TOOL.md) | the tool that ships by itself: its shape, its rules, `ship.json` |
| [reference/CHECKPOINT-RITUAL.md](reference/CHECKPOINT-RITUAL.md) | the ship scripts and the Telegram notification channel |
| [ADR-004-YAML-Architecture.md](ADR-004-YAML-Architecture.md) | the YAML frontmatter schema (source of truth for hierarchy) |
| [ADR-005-Agent-Capabilities.md](ADR-005-Agent-Capabilities.md) | the agent capability contract |
| [ADR-006-Agent-Workspace-Schema.md](ADR-006-Agent-Workspace-Schema.md) | the organizer workspace schema |
| [ai-activity/](ai-activity/) | how to judge the AI-activity day summary against hand-written answers (the samples are private) |
| [ios-animation-reference/](ios-animation-reference/) | iOS animation values to keep exactly |

Multi-agent protocol: `reference/THINKSPC-CLI.md`; templates in `agents/`.

## Keeping these true

When you learn something durable, write it in the doc where the next agent will look for it
(`CLAUDE.md`, "Writing Things Down", says which). When a doc sent you the wrong way, fix that doc
in the same change. Adding a doc means adding it to its folder's index (or here, for a doc outside those folders).
