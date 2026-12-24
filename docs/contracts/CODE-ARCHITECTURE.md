# Code Architecture Contract (Enforced)

Code architecture follows lego blocks + orchestrators: reusable primitives in components/hooks/services, page/feature orchestration in orchestrator containers.

## Design Philosophy

- Use lego blocks: small reusable primitives for UI, hooks, and services.
- Use orchestrators: page/feature containers that compose primitives and own flow/state wiring.
- Keep primitives generic and prop-driven; avoid feature-specific branching inside shared components.
- Keep data loading, derived selectors and handlers out of what draws: in an orchestrator, or in a hook that owns that one job with its state.
- If logic or UI is duplicated twice, extract or extend a shared primitive before adding a third copy.
- Do not add one-off editors, viewers, or modals when a shared component can be extended safely.
- Caution: keep orchestrators thin. If an orchestrator starts accumulating reusable domain logic, parsing, or complex transformation code, extract that into lego blocks (components/services/hooks) immediately.

## Data Guardrails

- Keep markdown files with YAML frontmatter as portable source-of-truth content.
- Hierarchy is defined by YAML `parent`/`type`/`level` fields, NOT folder structure.
- IndexedDB is a pure cache layer — can be rebuilt from YAML files at any time.
- Reparent by updating YAML `parent` fields in affected files + syncing IndexedDB.
- Add conflict-safe saves for thought editing (`mtime`/hash checks).
- Avoid destructive migrations without rollback/recovery path.
- No backend: the Python one was removed (2026-12-18), and nothing may bring a server back for a feature.

## Frontend Architecture Contract

- Small reusable UI pieces live in `frontend/src/components/lego_blocks/units/*`. A unit may use other units, hooks and any service; it is a unit because no larger screen piece is inside it.
- A UI piece that has an integration inside it lives in `frontend/src/components/lego_blocks/integrations/*`.
- Component-layer hooks must live in `frontend/src/components/lego_blocks/hooks/*`.
- Page/feature orchestration must live in `frontend/src/components/orchestrators/*`.
- Code for one person never goes in this repository's shared folders. It is a personal tab, or it is in the owner's private repository, which mirrors these same layers.
- Public code reaches the private folder only through `frontend/src/components/lego_blocks/units/privateFolderBlock.ts` (one entry file per view, looked up on disk) or a lookup by the end of a file's name. Keep that list short: what only the private folder uses belongs in it.
- No default, rule, example or placeholder names one person's folders (`frontend/tests/personalNames.test.ts`). Work it out from what the person already set up (their projects, where their notes already are), else make it a setting that starts empty. Comments may name them.
- Do not create `*HelperBlock` or `*HelpersBlock` component files. Prefer concrete domain block names.
- If logic has only one consumer, keep it local.
- If logic is reusable, extract to a domain-specific `*Block`/`use*Block` (for example `MarkdownDocumentContentBlock`) instead of helper-style naming.
- Naming is mandatory:
  - Reusable component files use `*Block` suffix. The three first ones in `units/ui/` (`button`, `switch`, `tooltip`) keep their names.
  - Hook files start with `use`.
  - Orchestrator files use `*Orch` suffix. One without a look of its own is a hook, `use*Orch`.
- Shared UI primitives stay in `frontend/src/components/lego_blocks/units/ui/*`.
- `frontend/src/pages/` is the top layer: which address opens what (`AppRoutesBlock.tsx`), which pages load later (`appPagesBlock.ts`), and thin pages that mount an orchestrator. No feature logic there.
- If an exception is unavoidable, document it in this file in the same change.
- Caution: keep UI orchestrators thin. Extract reusable logic and heavy transformations into lego blocks/hooks/services before orchestrator complexity grows.

## Workspace Tabs and the Kit

- The owner's F9 tab (in their private repository) and every personal tab are drawn from the same general pieces: the frame
  (`WorkspaceShellBlock`, `useWorkspaceShellBlock`), the sidebar (`WorkspaceSidebarBlock`) and
  the visual parts (`frontend/src/components/lego_blocks/units/ui/WorkspacePartsBlock.tsx`).
  A piece that more than one tab could use is written once, under a general name, in the
  shared folders. If it exists under a feature's name (`F9…`, `Webull…`), move it and rename
  it; do not write a second one, and do not leave the old name behind as a re-export: change
  every importer, the private folder's included (it has a branch beside each public one).
- `frontend/src/kit/` holds the only barrel files in the app (the exception to
  "no barrels"): `UIKit.ts`, `DataKit.ts`, `DocumentKit.ts`, `ServiceKit.ts` and `AIKit.ts`, and
  `index.ts`, which hands all five on at once for older tabs. They hold no pieces: those stay in `components/` and `services/`.
  The kit was first at `src/components/kit/`; the files there only hand on, for people's own tabs. Nothing in this repository imports them. The kits are the only
  app import a personal tab may use. A piece is in one kit, and has an entry on that kit's page (`docs/personal-tabs/kit/`), and `docs/personal-tabs/KIT.md` is the
  map to them; `frontend/tests/kitCatalog.test.ts` keeps the two the same list. No app code imports
  a kit, so that one kit does not load another: a piece takes its parts by their own path. A name once
  exported keeps working: other people's tabs cannot be seen from here.
- A personal tab (`frontend/src/personal_extension/my-tabs/<id>/`, `reference-tabs/<id>/`, `example-tabs/<id>/`, and the owner's `thinkingspace-personal/tabs/<id>/`) is one
  folder, found on disk (`personalTabsBlock.ts`). Adding one edits no file outside its folder.
  It imports only the kit, `react`, `lucide-react` and its own files, and keeps data only
  through the kit's data hooks. `npm run tabs:check` (`frontend/scripts/personal-tabs-check.mjs`)
  enforces this.
- What an agent copies has to be model code: in the tabs to copy from, a form's fields are one state (`const [draft, setDraft]`, `set({ name })`), slow work goes through `useTabTaskBlock`, and a page of separate parts is separate components, each with its own state.
- Inside a tab's folder the same naming holds: the frame is `…TabOrch.tsx`, everything else
  `…Block.ts(x)` or `use….ts`.

## Service Architecture Contract

- What works things out from what it is given (parsing, rules, formats, this device's settings) is a unit: `frontend/src/services/lego_blocks/units/*`.
- What reads or writes the vault (`getVaultFS()` in `fsBlock.ts`), the cache or another integration is an integration: `frontend/src/services/lego_blocks/integrations/*`.
- Workflow service composition must live in `frontend/src/services/orchestrators/*`.
- Naming is mandatory:
  - Service primitive and integration files use `*Block` suffix.
  - Service workflow files use `*Orch` suffix.
- A component may import a service block directly, values as well as types, when one call to one block is all it needs.
  Example: `ScheduleFormBlock.tsx` saves with `saveScheduleBlock(spec)` from `schedulesBlock.ts`.
- An orchestrator is for a real workflow: it combines blocks, holds state across calls, sequences reads and writes, or owns error handling. UI that needs a workflow calls the orchestrator; it does not rebuild the steps in a component.
  Example: `fireScheduleNowOrch` subscribes to a run's output, fires the schedule, and unsubscribes even when the run fails.
- Do not write a function that only forwards its arguments to one block and returns the result (`export function saveXOrch(x) { return saveXBlock(x) }`), nor a second name for a block (`export const xOrch = xBlock`). Import the block. If the call later gains a second step, write the orchestrator then.
- A direct import must not pull a heavy library into startup or into opening a note ([STARTUP-PERFORMANCE.md](STARTUP-PERFORMANCE.md)).
- Caution: keep service orchestrators thin. Move shared algorithms, scanners, adapters, and transformation logic into service lego blocks.

## Layers

- The folder says what a file rests on. Lowest first: `services/lego_blocks/units`, `services/lego_blocks/integrations`, `services/orchestrators`, `components/lego_blocks/units` and `hooks` (these two may use each other), `components/lego_blocks/integrations`, `components/orchestrators`, `pages`. A file imports from its own layer and the ones before it, never from a later one, also not with `import()`. A type may come from anywhere.
- No circles: two files that need each other to load share something that belongs in a third.
- No file that only hands on another. The kit is the exception, and so is a file in `services/` that hands on one beside the main process (`electron/src/`), because both sides use the same code.
- `frontend/tests/layers.test.ts`, part of `npm run check`, compares the app with `frontend/tests/layersBaseline.json`, the places where this is not true yet. That list gets shorter, never longer; the check takes off what was mended. `npm run layers` says what to do about each.
- The owner's private repository is held to the same, with its own list, `tests/layersBaseline.json` in that folder, which `npm run check` reads when it is there (`node scripts/layers.mjs --root <folder> --baseline <file>`). A file of the app that it imports counts with the layer it has in the app, and the files at the top of that folder may hand on: the app looks them up by name.

## File Size

- A source file (in `frontend/src`, `frontend/electron/src` and `frontend/scripts`) stays at or under 1,000 lines. A longer one cannot be read in one go, so people and agents change it from a part of it.
- A function stays at or under 150 lines, a component and a hook too. One inside another counts with the outer one. A file of 900 lines that is one function is no easier to change than a longer file.
- The files and functions already over that may shrink, never grow. `frontend/tests/fileSize.test.ts`, part of `npm run check`, compares each with its number in `frontend/tests/fileSizeBaseline.json` and `frontend/tests/functionSizeBaseline.json`. A long function that moves to another file keeps its number.
- **It says a file is too long:** move a part with one job into its own block, hook or orchestrator. Do not raise the number, and do not cut a file in two at an arbitrary line.
- **It says a function is too long:** a part with its own state, or its own job, becomes its own hook, block or function. Moving helpers out while the state stays does not make it easier to read.
- **A file or function got shorter:** `npm run check` saves the lower number itself and says so in a line. Commit the list with your change.
- `npm run size` lists the files and functions over the limit. Private folders are not in that count; they are separate repositories. The owner's keeps the same limit with its own lists, `tests/fileSizeBaseline.json` and `tests/functionSizeBaseline.json` in that folder, which `npm run check` reads when it is there.

## Past the Kit

- A personal tab imports only the kit; `npm run tabs:check` holds it to that. A large private workspace older than the kit cannot change over in one go, so what it takes past the kit is counted and may only go down. One is one file taking from one of the app's modules by its own path. `tabs/` and tests are left out.
- The private repository keeps its number in `tests/kitPastBaseline.json`; `npm run check` compares it when that folder is there (`frontend/scripts/kit-past.mjs`).
- **It says the number went up:** take a piece the kit has from its kit (`@/kit/UIKit`, …). `node scripts/kit-past.mjs --root <folder>` lists, file by file, the ones the kit already has. If the kit lacks the piece and a second tab could use it, add it to the kit. Do not raise the number.
- **The number went down:** the check saves it itself, as with file sizes. Commit it.

## Orchestrator Template Rule

- New major screen-level orchestrators should follow `agents/TEMPLATES/ORCHESTRATOR_TEMPLATE.md`.
- Keep section order consistent so agents can scan and modify code quickly.
- If an orchestrator intentionally deviates, document why at the top of the file.

## Architecture Review Checklist (required for frontend changes)

1. Did I place reusable logic in `lego_blocks/{units,integrations,hooks}` and flow wiring in `orchestrators`?
2. Did I keep naming consistent with `*Block` and `*Orch`?
3. Did I avoid page-local one-off variants of existing shared components?
4. Did I update the doc of the area in the same change (`docs/reference/blocks/`, `docs/CODEBASE-GUIDE.md`)?
5. Do `npm run layers` and `npm run size` name nothing I added?
