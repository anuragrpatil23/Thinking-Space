# Codebase Guide

Where code lives, what the naming rules mean, and how to find things fast. Companion to
[ARCHITECTURE.md](ARCHITECTURE.md) (system map) and [workflows/](workflows/README.md) (one guide per kind of change).

_The architecture contracts summarized here are enforced in
`CLAUDE.md` (+ `docs/contracts/`) — those win on conflict._

## Repo layout

```
Thinking-Space/
├── frontend/                  # the entire app (renderer + electron + ios)
│   ├── src/                   # renderer (React + TS + Vite + Tailwind)
│   ├── electron/              # Electron main process + preload (own tsconfig)
│   ├── ios/                   # Capacitor iOS project
│   ├── tests/                 # vitest tests (*.test.ts, node environment)
│   ├── scripts/               # build + agent tooling (bundle-cli.mjs, capabilityRunner)
│   └── package.json           # all build/test/package scripts live here
├── docs/                      # this folder — architecture, ADRs, build guides
├── agents/                    # multi-agent protocol + required templates
├── thinkspc / ltm             # agent capability CLI wrappers (repo root)
├── CLAUDE.md                  # contract index — read before coding (AGENTS.md points here)
└── DEVELOPMENT.md             # phases, milestones, agent ops pattern
```

## The two-layer lego rule

Everything follows the same pattern in both the component and service trees:

```
lego_blocks/units/          small, single-purpose primitives (no cross-imports up)
lego_blocks/integrations/   composites that assemble units
lego_blocks/hooks/          (components only) reusable React hooks
orchestrators/              page/feature containers that own flow + state wiring
```

| Layer | UI code | Service code | Electron main |
|---|---|---|---|
| Primitives | `src/components/lego_blocks/units/` | `src/services/lego_blocks/units/` | `electron/src/lego_blocks/` |
| Composites | `src/components/lego_blocks/integrations/` | `src/services/lego_blocks/integrations/` | (same folder) |
| Orchestration | `src/components/orchestrators/` | `src/services/orchestrators/` | none: `index.ts` starts the parts |

Naming is **mandatory** and is how you find things:

- `*Block` — reusable component or service module (`TreeViewBlock.tsx`, `yamlNoteBlock.ts`)
- `use*` — hooks (`useWorkspaceTabsOrch.ts` is the one orchestrator-hook hybrid)
- `*Orch` — orchestrators (`ThinkingSpaceOrch.tsx`, `vaultSyncOrch.ts`)
- Never create `*HelperBlock` / `*HelpersBlock` — name blocks after their domain.
- Shared UI primitives (buttons, panels): `src/components/lego_blocks/units/ui/`.
- One consumer → keep the logic local. Reusable → extract to a domain-named block.
- Keep orchestrators thin: data loading, selectors, and handler wiring only; algorithms and
  transformations belong in blocks.

`frontend/src/personal_extension/` holds what is for one person: the owner's private repository
(`thinkingspace-personal/`, absent in most checkouts, reached only through
`frontend/src/components/lego_blocks/units/privateFolderBlock.ts`), and
the folders of **personal tabs**: `reference-tabs/` (small tabs to copy from, listed in no
build), `example-tabs/` (whole tabs anyone can try from Settings → Your tabs → Example tabs)
and `my-tabs/` (a person's own repository, ignored by this one). Its
`frontend/src/personal_extension/README.md` says which folder is what.

**The kit** (`frontend/src/kit/`: `UIKit`, `DataKit`, `DocumentKit`, `ServiceKit`, `AIKit`)
is all of the app a personal tab imports. It re-exports the general workspace pieces (frame, sidebar, panels, table, fields, data hooks)
from where the rules above put them. Before writing a UI piece, look in
[personal-tabs/KIT.md](personal-tabs/KIT.md): the owner's tabs and every personal tab share those pieces, and a
piece that exists under a feature's own name should be made general, not written twice.

## Renderer tour (`frontend/src/`)

- **`App.tsx`** — the shell's wiring: it calls one hook a job (`hooks/shared/`: the vault-setup gate, the app's places,
  its insets, …) and hands what they return to the screens in `integrations/App*Block.tsx`. The routes are in `AppRoutesBlock`.
- **`index.css`** — only the list of the app's stylesheets, in the order the browser gets them, which
  is part of them. `themes/named/` has one file of colours a theme, `themes/` what follows a theme or is
  shared by every control, `styles/` the app area by area (base, reading, shell, explorer, pages, …).
- **`pages/`** — thin page components; each mounts an orchestrator. `AppRoutesBlock.tsx` says which address opens which. Don't put feature logic here.
- **`components/orchestrators/`** — one per major surface: `ThinkingSpaceOrch` (markdown
  workspace), `HomeCanvasOrch`, `NewNoteOrch`,
  `VaultGraphOrch`, `SettingsOrch`, `SchedulesOrch`, `MarkdownViewerOrch` (the ONE shared
  markdown view/edit provider — never add page-local editors), etc.
- **`services/orchestrators/`** — workflow modules the UI calls: `vaultSyncOrch` (vault→Dexie),
  `fileSystemOrch`, `chatOrch`, `intelligenceOrch`, `capabilityRouterOrch`,
  `vaultGraphOrch`, `aiActivity*Orch`, ... Each one is a real
  workflow (several blocks, state, ordered reads and writes, error handling). When one call to
  one service block is enough, UI imports the block directly; there are no pass-through `*Orch`s.
- **`services/lego_blocks/integrations/`** — the workhorses:
  - `fsBlock.ts` — `getVaultFS()` and the `VaultFS` interface; one file for each platform beside it
    (`electronVaultFsBlock.ts`, `capacitorVaultFsBlock.ts`, `browserVaultFsBlock.ts`).
  - `dbBlock.ts` — Dexie schema + queries (schema changes: `docs/workflows/change-dexie-schema.md`).
  - `aiKeysClientBlock.ts` — the AI keys as the app uses them (held by main, or the Keychain on iOS; never read here).
  - `aiChatBlock.ts`, `aiProviderBlock.ts` — user chat; `intelligence/` — internal AI tasks.
  - `excalidraw*Block.ts`, `telegram*Block.ts`, `vaultGraphBlock.ts`, ...
- **`services/lego_blocks/units/`** — primitives: `yamlNoteBlock.ts` (frontmatter
  parse/stringify/validate), `storageKeyBlock.ts` (localStorage keys + electron write-through
  for the vault root), `electronApiBlock.ts` (the `window.electronAPI` type, put together from one
  `…ApiBlock` for each area, where a new call is typed), `vaultConstantsBlock.ts`, intelligence units
  (`schemaBlock`, `promptContractBlock`, provider profiles), etc.

### Before you write a small helper

These are the one home for their job. Each was several copies that had drifted apart, so add to
the file instead of writing another.

| You need | Use |
|---|---|
| the local calendar day, the Monday of a week, a clock time, "2h 5m" | `services/lego_blocks/units/localDateBlock.ts`. Never `toISOString().slice(0, 10)` for a day: that is the day in UTC |
| "today" in a component that remembers it (state, a memo) | `components/lego_blocks/hooks/shared/useTodayIsoBlock.ts`. The app stays open overnight, so a `new Date()` taken at mount is yesterday by morning |
| to clean up a vault path, or to know what it is called after a folder above it moved | `services/lego_blocks/units/vaultRelPathBlock.ts`. Text only: it does not say a path is safe to open |
| to notice that a file changed | `services/lego_blocks/units/contentHashBlock.ts` |
| frontmatter in a note | `services/lego_blocks/units/yamlNoteBlock.ts`; the block as text, cut off or written back: `frontmatterTextBlock.ts` beside it |
| to read or write one line of CSV | `services/lego_blocks/units/csvLineBlock.ts` |
| a set of things to fetch on a schedule, with a record of what was asked and came back | a tab: `defineTabSyncOrch` (`services/orchestrators/tabSyncOrch.ts`); the engine under it: `services/orchestrators/syncEngineOrch.ts` with `services/lego_blocks/units/syncPlanBlock.ts` ([feed-and-sync-engine.md](reference/blocks/feed-and-sync-engine.md)) |
| to know that a vault file is not there, before writing one | `services/lego_blocks/integrations/readIfThereBlock.ts`. `exists` also says no when it could not tell |
| to write a file from the main process or the command line | `electron/src/lego_blocks/atomicWriteBlock.ts`; a line on a log: `appendLinesBlock.ts`; to change a small JSON file: read it with `jsonFileBlock.ts` ([DURABILITY.md](contracts/DURABILITY.md)) |
| a folder for a child process of the main process | `electron/src/lego_blocks/childProcessCwdBlock.ts`. Pass it to every spawn ([SECURITY.md](contracts/SECURITY.md)) |

A personal tab takes its helpers from the kit, not from these paths.

## Electron main tour (`frontend/electron/src/`)

- **`index.ts`** — the start of the app in order, then the list of what is registered. It holds no
  handler: a channel is in its area's `lego_blocks/*IpcBlock.ts`
  ([add-ipc-channel.md](workflows/add-ipc-channel.md)), such as `vaultFilesIpcBlock` (reading and changing
  files), `vaultFolderIpcBlock` (which folder, and watching it), `linkedFoldersIpcBlock`, `schedulesIpcBlock`,
  `sourceIpcBlock` (Live Source and the rebuild), `profilesIpcBlock`, `windowsIpcBlock`, `networkIpcBlock`.
  Vault-scoped handlers must use `vaultPathGuardBlock` (see Security in ARCHITECTURE.md).
- **`preload.ts`** — the contextBridge. Sandboxed: single file, only `require('electron')`.
- **`setup.ts`** — the app's windows: creating them (multi-window), their security flags, whose profile each
  is. Beside it: `contentPolicyBlock` (what the page may run and reach), `webviewRulesBlock` (what a web page
  in the app may do), `windowGuardBlock` (where a window may go), `contextMenusBlock`, `windowShapeBlock`.
- **`lego_blocks/`** — one block per concern; the names say it all: `vaultPathGuardBlock`,
  `vaultWatcherBlock`, `scheduleRunnerBlock`/`launchdPlistBlock`/`schedulerProvisionBlock`, `aiCredentialBlock`, `aiKeysCoreBlock`/`aiKeysStoreBlock`/`aiKeysIpcBlock`,
  `nativeAiSessionsBlock`, `claudeCliBlock`, `intelligenceCacheStoreBlock`,
  `sourceConfigBlock`/`viteServerBlock`/`viteRebuildBlock` (Live Source Mode),
  `appleScreenTimeBlock`/`goodnotesReadingBlock` (opt-in personal harvesters).
- **`cliProvisionBlock`** (in `lego_blocks/`) — installs the `thinkspc` command on launch. The CLI's own code is
  `frontend/scripts/agent/capabilityRunner.ts`, bundled by `frontend/scripts/bundle-cli.mjs`.

## How to find things

The conventions make grep reliable:

```bash
# Who implements an IPC channel?
grep -rn "ipcMain.handle('vault:read'" frontend/electron/src

# Who calls it from the renderer?
grep -rn "vault:read\|vaultRead" frontend/electron/src/preload.ts frontend/src

# Where is a feature's orchestrator?
ls frontend/src/components/orchestrators | grep -i graph

# Which service block owns a domain?
ls frontend/src/services/lego_blocks/{units,integrations} | grep -i excalidraw

# Full IPC surface
grep -rnE "ipcMain\.(handle|on)\(" frontend/electron/src
```

Search the organizer for prior work and decisions before starting anything non-trivial:

```bash
./thinkspc search --query "<topic>" --limit 10
```

## Docs index

[README.md](README.md) in this folder lists every doc and when to read it. It is the only
full list; a test (`frontend/tests/docsIntegrity.test.ts`) fails when a doc is missing from it.
