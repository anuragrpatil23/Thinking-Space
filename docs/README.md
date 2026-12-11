# docs/

Every doc in this folder, and when to read it. This is the only full list: a test
(`frontend/tests/docsIntegrity.test.ts`) fails when a doc is not linked here, when a link here
or in `CLAUDE.md` is dead, and when a path named in the core docs no longer exists.

`CLAUDE.md` at the repo root is where an agent starts: it routes by task into the docs below
and overrides them on conflict. Keep it thin (40k-char budget); new detail goes in one of
these files.

## Start here

| Doc | Read when |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | first time in the repo; any change that crosses processes or subsystems |
| [CODEBASE-GUIDE.md](CODEBASE-GUIDE.md) | finding code, or deciding where new code goes |
| [PLAYBOOKS.md](PLAYBOOKS.md) | making a specific kind of change; the verify and ship checklist |

## Contracts (enforced; read the one for the area you touch)

| Doc | Covers |
|---|---|
| [contracts/SECURITY.md](contracts/SECURITY.md) | Electron hardening, vault path guards, outbound bridges, secrets |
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
| [contracts/IOS-NATIVE-CHROME.md](contracts/IOS-NATIVE-CHROME.md) | native iPhone chrome, sync indicator, settings roaming |

## Personal tabs (a workspace built for one person)

| Doc | Read when |
|---|---|
| [personal-tabs/README.md](personal-tabs/README.md) | what a personal tab is, where it lives, when to offer one |
| [personal-tabs/KIT.md](personal-tabs/KIT.md) | choosing a building block; adding one to the kit |
| [personal-tabs/DESIGN.md](personal-tabs/DESIGN.md) | deciding what goes on a tab; the checklist before calling it done |
| [personal-tabs/DATA.md](personal-tabs/DATA.md) | how a tab keeps data, and which structure to pick |
| [personal-tabs/STARTERS.md](personal-tabs/STARTERS.md) | the working tabs to copy from |

The step-by-step version is the skill `.claude/skills/build-personal-tab/SKILL.md`.

## Reference (how a particular part works)

| Doc | Covers |
|---|---|
| [reference/KEY-BLOCKS.md](reference/KEY-BLOCKS.md) | annotated key service, intelligence and Electron-main blocks |
| [reference/THINKSPC-CLI.md](reference/THINKSPC-CLI.md) | the `thinkspc` capability runner and multi-agent discipline |
| [reference/CHECKPOINT-RITUAL.md](reference/CHECKPOINT-RITUAL.md) | the ship scripts and the Telegram notification channel |
| [reference/MODEL-DIAGRAM-ENGINE.md](reference/MODEL-DIAGRAM-ENGINE.md) | the 3D model-diagram engine: files, rules, how to check it |
| [reference/METHOD-DIAGRAMS.md](reference/METHOD-DIAGRAMS.md) | drawing one training step with that engine |
| [reference/TRAINING-PICTURE.md](reference/TRAINING-PICTURE.md) | working notes on the training picture |
| [ADR-004-YAML-Architecture.md](ADR-004-YAML-Architecture.md) | the YAML frontmatter schema (source of truth for hierarchy) |
| [ADR-005-Agent-Capabilities.md](ADR-005-Agent-Capabilities.md) | the agent capability contract |
| [ADR-006-Agent-Workspace-Schema.md](ADR-006-Agent-Workspace-Schema.md) | the organizer workspace schema |
| [BUILD-macOS-LOCAL.md](BUILD-macOS-LOCAL.md), [BUILD-iOS.md](BUILD-iOS.md) | packaging |
| [ai-activity/](ai-activity/) | hand-written gold outputs for the AI-activity day summary, with samples |
| [ios-animation-reference/](ios-animation-reference/) | iOS animation values to keep exactly |

## Records of past work (true when written; check the code before relying on them)

| Doc | About |
|---|---|
| [EPIC-3-LOCAL-EXTENSION-PLATFORM.md](EPIC-3-LOCAL-EXTENSION-PLATFORM.md) | the vault extension platform's design |
| [EPIC-7-SETTINGS-REWORK.md](EPIC-7-SETTINGS-REWORK.md) | the settings schema, primitives and pane consolidation |
| [CAPABILITY_ROLLOUT_MATRIX.md](CAPABILITY_ROLLOUT_MATRIX.md) | capability rollout state (February 2026) |
| [EXCALIDRAW_UPGRADE_PLAYBOOK.md](EXCALIDRAW_UPGRADE_PLAYBOOK.md) | upgrading Excalidraw (February 2026) |
| [OPS_REPO_SYNC_CHECKLIST.md](OPS_REPO_SYNC_CHECKLIST.md) | operating with a separate ops repository |
| [UI-ADAPTIVE-VALIDATION-MATRIX.md](UI-ADAPTIVE-VALIDATION-MATRIX.md) | expected shell layout per device |

Multi-agent protocol: `reference/THINKSPC-CLI.md`; templates in `agents/`.

## Keeping these true

When you learn something durable, write it in the doc where the next agent will look for it
(`CLAUDE.md`, "Responsibility", says which). When a doc sent you the wrong way, fix that doc
in the same change. Adding a doc means adding it here.
