# The organizer and its backlog

Part of the [key blocks reference](README.md). **Open when:** touching the Thinking Organizer tab: its four views, the backlog list and its rows, the node detail panel or the drawers, how a node edit reaches the screen, or the state saved per project.

Two kinds of record meet in this tab. **Nodes** (program, epic, task, idea) are markdown files under `<project root>/thinking-organizer/`, written by hand, the app and the CLI. **Undertakings** are the judged record of what AI sessions were for, under `ai-activity/thinking-organizer/<project id>/`. The rules for the second are in [ASSIGNMENT.md](../../contracts/ASSIGNMENT.md); where they come from is in [ai-activity-map.md](ai-activity-map.md).

Paths are under `frontend/src/`.

## What is on screen

| Part | File |
|---|---|
| The tab: project sidebar, view switch, header, drawers | `components/orchestrators/ThinkingOrganizerOrch.tsx` |
| Index (the default view): undertakings and tasks by section | `components/lego_blocks/integrations/UndertakingIndexBlock.tsx` |
| Lineage: undertakings as a graph of "grew out of" | `components/lego_blocks/integrations/UndertakingDagBlock.tsx` |
| List and Canvas: the node tree | `components/orchestrators/BacklogOrch.tsx` |
| The tree itself | `components/lego_blocks/integrations/BacklogListBlock.tsx`, rows in `units/BacklogProgramRowBlock.tsx` and `units/BacklogNodeRowBlock.tsx` |
| What a row says (labels, icons, sorting, which type may sit under which) | `components/lego_blocks/units/BacklogListDomainBlock.tsx` |
| One node, opened from the tree | `components/lego_blocks/integrations/NodeDetailPanelBlock.tsx` |
| One undertaking or one task, opened from the index | `UndertakingDetailDrawerBlock.tsx`, `TaskDetailDrawerBlock.tsx` in `integrations/` |
| The assignment queue, a count in the app's tab header | `components/lego_blocks/integrations/AssignmentQueueDockBlock.tsx`, mounted in `App.tsx` |

- **The two drawers are one slot.** A task links to the undertaking it fed and back, so opening one closes the other. The index stays mounted behind them, so a look costs no place in the scan.
- **The queue is not a fifth view.** The four views are lenses on the same records; the queue is a chore, so it announces itself in the header. It is for all projects at once on purpose: sessions land under project ids nothing has adopted yet, and a per-project count would hide them. It does one read and hands it down, so the number and the cards cannot disagree.
- **`BacklogListBlock` is also F9's company table.** Most of its many optional props exist for that second user. Changing a default here changes a table in the private extension; look there before you do.

## How an edit reaches the row

- `BacklogOrch.tsx` **`runNodeUpdate` is the one way to edit one node.** It shows the node as busy, runs the write, puts the result in the list and the panel, shows a failure, and throws it on so the control can put its old value back. Status, task status, priority, tags, notes and rename all go through it. Priority and rename once did not, and the row stayed old until a reload. `tests/backlogOrchNodeEdits.test.tsx` runs the real organizer and list to hold this. The epic completion date keeps its own handler, because it also refreshes the timeline; it uses the same `applyUpdatedNode`.
- **The row and the panel hold separate copies.** Programs are state in `BacklogOrch`. Everything below a program is cached inside `BacklogListBlock` (`childrenByNode`), loaded when a row is opened. So `applyUpdatedNode` sends a program to the first, and any other node through `externallyUpdatedNode`, which `patchCachedNode` puts into every child list that holds it.
- **Two things clear that cache.** `treeRevision`, raised after a move, a task status change and a global sync, drops the child lists. A change in any program's id or `updatedAt` drops them and closes the open rows too. Reloading on window focus does neither when no program changed, so an epic edited outside the app can stay old in an open branch until a sync.
- **An edit can change more than the node you edited.** The capability router applies the epic status policy after a create, update, move or delete, and may write a parent epic. Only the edited node is returned. A task status change therefore drops the child lists, so the epic's row is read again. An edit that does not raise `treeRevision` leaves such a row as it was.
- **A caller that awaits an edit must catch.** A failure is already shown by the organizer; an uncaught one also reaches the app's error report.
- `handleLoadEpics`, `handleSelectNode` and the other callbacks given to the list are stable on purpose. The list is memoised, and one inline function at the call site redraws the whole hierarchy on every keystroke elsewhere.

## What a write does

Every read and write goes through `invokeCapabilityOrThrow` (`organizer.node.*`), never straight to the file layer, so the CLI and the app follow the same checks. `yamlHierarchyBlock.ts` then writes the YAML file first and syncs that one file into IndexedDB, and returns the cached record. The file is the truth.

- **A rename changes the title, not the file name and not the key.** The key is the address children point at.
- **Comments and the description live in the body**, under their own headings, and old `comments` frontmatter is moved there on the next save.
- **Deleting a node does not delete its file.** `deleteYamlNode` removes the record from the cache and leaves the markdown on disk. Do not write code, or tell a person, as if the file were gone.
- **Reordering is one write per row that moved** (`sort_order`), because each row is its own file.

## Which project, and what is saved for it

- `useOrganizerProjectsBlock` **finds projects by looking.** localStorage remembers a list; `organizerProjectDiscoveryBlock.ts` corrects it from the vault, from a named `organizer-ui-state.json` or a folder in the undertaking registry. Both the tab and the backlog call it. The tab alone is not enough, since the backlog broadcasts its own copy down; the backlog alone is not either, since it does not mount in Index.
- **A project's AI id may differ from its folder name.** The index looks up `aiProjectId`; there is no fallback to the folder name, because a guess would show an empty project instead of an unknown one. The name and mission in the header come from the project registry, edited in Settings.
- `<root>/thinking-organizer/organizer-ui-state.json` (`organizerUiStateBlock.ts`) holds the project's name, preset tags, tag colours and program groups. The vault copy wins; localStorage is a cache and seeds the file only when there is none. `BacklogOrch` writes only after it has read the file for that root, and only when a signature of those fields changed, so opening a project writes nothing.
- A write merges into the file as it is now. Keep that: `aiProjectId` and the old `missionStatement` are in the file and not in `BacklogOrch`'s state.
- **A program's group is in two places**: the file above, and `program_group` in the program's own YAML. The YAML wins when they are merged.
- The chosen project and node are in the address (`projectRoot`, `selectedNode`). The view and the sidebar are per device, in localStorage. The open rows are in sessionStorage, per project.

## The index, the drawers, and who may write what

- `services/orchestrators/aiActivityUndertakingOrch.ts` joins the stored judgment (title, section, tags, head) with the sessions worked out from the record. Sections come first; filters only hide rows, they never regroup.
- **A drawer edits only what a human typed.** In an undertaking: title, section, tags, the head, its "grew out of" edges, comments. In a task: title, description, tags, comments. Sessions, density and the edges between the two are worked out, so typing into them would be inventing facts.
- `services/lego_blocks/integrations/taskEditBlock.ts` **refuses a file it cannot write back intact.** Task files have three authors, so a save must not tidy what nobody asked to change. A few files with a duplicated section do not survive a round trip, and they are refused with a message.
- Which folder a project's tasks are in is set per project (`epics` unless it says otherwise); a wrong one shows the wrong records rather than none.

## Check a change

```
cd frontend
npx vitest run tests/backlogOrchNodeEdits.test.tsx tests/yamlHierarchyBlock.test.ts tests/organizer*.test.ts tests/aiActivityUndertaking*.test.ts tests/assignment*.test.ts
```

On screen: edit a node's status, priority and title in the panel and watch its row; switch project and back; then look at the file on disk.
