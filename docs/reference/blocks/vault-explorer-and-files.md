# The vault explorer and the file layer

Part of the [key blocks reference](README.md). **Open when:** touching the explorer tree, reading or writing vault files, creating, renaming, moving or deleting a path, how a platform reaches the vault, or a folder's `_map.md`.

Three layers, top to bottom. `VaultExplorerBlock` draws the tree and knows nothing about disks: everything arrives as a prop. `fileSystemOrch` says what a file operation means (a free name, links that must follow a move). `fsBlock` moves the bytes, once per platform. The cache, sync, search and linked code folders are in [vault-sync-search-and-graph.md](vault-sync-search-and-graph.md); the save path of an open document is in [document-viewer-and-saving.md](document-viewer-and-saving.md).

Paths are under `frontend/src/`.

## The file layer: one interface, four platforms

- `services/lego_blocks/integrations/fsBlock.ts` — **`getVaultFS()` is how any code reaches a vault file.** It returns one `VaultFS`, made on first use and kept. The interface and the choice are there; each class has its own file beside it (`electronVaultFsBlock.ts`, `capacitorVaultFsBlock.ts`, `browserVaultFsBlock.ts`):

  | Class | Used when | Reaches the disk through |
  |---|---|---|
  | `ElectronVaultFS` | the desktop app | `window.electronAPI`, main process |
  | `CapacitorVaultFS` | iPhone and iPad | the Capacitor Filesystem plugin |
  | `BrowserVaultFS` | a browser where the person opened a folder | the File System Access API |
  | `NoVaultFolderFS` | a browser before a folder is opened | nothing: every call but `exists` refuses (the Python backend that served this was removed 2026-12-18) |

  Do not ask which platform it is in order to read or write a file. If one platform needs something special, it belongs in that class.
- **The vault root is read once, when the instance is made.** `setVaultRoot` drops the instance so the next call makes a new one. Code that stores a new root by hand keeps writing to the old vault. Tests put their own in with `setVaultFSInstance`; `tests/helpers/memoryVaultFsBlock.ts` is a ready one that lives in memory.
- **The browser folder is kept apart.** A browser hands over a folder only from a click, or from a permission given earlier. So `initBrowserVaultFS` tries quietly, and may prompt only when the caller says a click is behind it (`{ prompt: true }`).
- **Every path is checked before use** (`assertValidVaultPathBlock` in `units/vaultPathCheckBlock.ts`), on every platform. In Electron this is a courtesy that gives an early, clear error: the real boundary is the guard in the main process ([SECURITY.md](../../contracts/SECURITY.md)). Never drop the second because the first exists.
- **Some paths are not in the vault.** Linked code folders and linked documents are read through the same interface, and a write to one is refused. A folder that lives on GitHub reads through `githubRepoSourceBlock` on every platform (`linkedCodeOnGithubBlock.ts` sends it there). So "the read worked" does not mean "I may write".
- **Every write says so.** On the desktop it is noted as our own (`recordSelfWriteBlock`), for listeners to the disk watcher; that watcher tells every window of the vault, so an open note in another window reads again within about a second. A browser has no watcher: there a tab tells the others what it saved (`units/savedInOtherTabBlock.ts`), and `subscribeExternalVaultChangesBlock` hears it. A new way to write in `BrowserVaultFS` must tell them too.

### What iPhone and iPad do differently

- **A stored root has two forms.** With the `cap-picker:` prefix it is a real folder the person picked. Without it, it is a folder name inside the app's own Documents. An absolute path without the prefix is a leftover from another device, and `normalizeCapacitorStoredVaultRoot` sends it back to the default folder.
- **`exists` counts a file iCloud has not downloaded yet.** iCloud leaves `.name.icloud` in its place. Before this was counted, code that creates a file "if it is missing" wrote an empty one over a note that was only not here yet.
- **A write goes to a temporary file, then takes the name of the real one.** The old file is removed first only if the platform refuses to rename over it. Why: [DURABILITY.md](../../contracts/DURABILITY.md).
- **Walking the vault is one native call** (the `VaultWalk` plugin), with a folder-by-folder walk when the plugin is absent. The plugin handle is kept inside a small object on purpose. Returned bare from a promise, JavaScript asks it for `.then`, and the bridge answers by calling a native method named "then".

## What an operation means

`services/orchestrators/fileSystemOrch.ts`.

- **Renaming or moving also repairs links.** `rewriteMovedPathReferencesOrch` (`movedPathReferencesOrch.ts`) asks the link index which notes point at the old path; `movedPathLinksBlock.ts` rewrites their wikilinks, markdown links and paths held in frontmatter, each in the form it was written in. What `./` and `../` mean in a link is in `units/linkPathBlock.ts`, the same for finding, listing and repairing links. A move waits for it. A rename does not, because it can be slow and the row should answer at once; a failure there is logged and the rename stands. Never move a vault file with `fs.write` and `fs.delete`: the links would break with no error.
- **Rename, move, recursive delete and copy run only in the desktop app**, through Electron's API; elsewhere they say so (the Python backend that once did them in a browser was removed, 2026-12-18). There is no version for `CapacitorVaultFS` or `BrowserVaultFS`, and the explorer does not hide the actions there. `fs.delete` removes one file or an empty folder; `deleteVaultPathOrch` removes a folder with what is in it.
- **A new file never takes an existing name.** Create and duplicate add " (2)", " (3)" and so on, compared without regard to capitals, because a Mac disk treats `Note.md` and `note.md` as one file. A rename or a move onto an existing name is refused instead.
- **To list the notes, call `listMarkdownPaths` or `listMarkdownFileIndexEntries`.** They answer from the IndexedDB cache and walk the disk only if it is empty. Never walk for names alone: it asks every file for its date and size.
- **Resting on a file shows nothing.** A card with the file's summary, its map reason and its dates used to open there; it covered the note being read and was removed (2026-12-17). `readFileSummaryOrch` (`linkPreviewOrch.ts`) stays for the graph's detail card, one file at a time.

## The folder map, `_map.md`

A person can give a folder an order and a reason for each file, by writing a note called `_map.md` in it. Parsed by `services/lego_blocks/units/folderMapBlock.ts`, joined to the folder's files there too, for `listFolderEntries`, drawn by the explorer.

```markdown
## Start here
- [[First file]] — why it comes first
- [[Second file]]

## Later
- [[Third file]]
```

- A bullet with a wikilink is an entry. The **first** link names the file, by its name without folder or `.md`. The text after it is the reason, for whoever reads the map; the explorer does not show it. A `##` heading starts a section. Nested bullets are flattened. Frontmatter, the title and plain prose are ignored, so a map can also be read as a note.
- **The folder is the truth, the map only arranges it.** A file the map does not name still shows, after the rest, under "Unmapped". A name with no file behind it draws no row. Named twice, the first wins. No map, an unreadable one, or a bad line means the ordinary alphabetical list. Keep it so: a typing mistake in a map must never hide a file.
- Matching is by exact name, capitals included, and ignores the extension.
- `_map.md` is pinned at the top, and numbers start again in each section. Without a map, only the folder the person is in is numbered, folders first (`numberedFolderBlock`); a map outranks that. A file's number is a pale disc with a darker digit, so the names stand out first (Anurag, 2026-12-17); a numbered folder stays a solid folder.
- The file name is written in two places, `fileSystemOrch.ts` and `vaultExplorerPartsBlock.ts`. Change both. `tests/folderMapBlock.test.ts` holds the parsing rules.

## The tree

`components/lego_blocks/integrations/VaultExplorerBlock.tsx`, given its data and its actions by `components/orchestrators/ThinkingSpaceOrch.tsx`.

The block holds what is open and picked, and puts its parts together. Each part has one job:

| To change | Open |
|---|---|
| what a row looks like, and what pressing it does | `hooks/shared/useExplorerRowsBlock.tsx` |
| which folders are read, and when again | `hooks/shared/useExplorerFoldersBlock.ts` |
| renaming; dragging; the filter; one AI session's files | `hooks/shared/useExplorerRenameBlock.ts`, `useExplorerDropBlock.ts`, `useExplorerSearchBlock.ts`, `useExplorerTelemetryBlock.ts` |
| when a row's menu opens, and what follows an action; what it offers | `hooks/shared/useExplorerMenuBlock.ts`; `units/explorerRowMenuBlock.ts` |
| the header on the desktop and iPad; on the iPhone; how the greeting answers scrolling | `integrations/ExplorerCalmHeaderBlock.tsx`; `integrations/ExplorerToolbarBlock.tsx`; `hooks/shared/useExplorerGreetingBlock.ts` |
| the grid view; the path bar; the file's tags | `integrations/ExplorerGridBlock.tsx`; `units/ExplorerPathBarBlock.tsx`; `units/ExplorerFileInfoBlock.tsx` |
| the shapes and small sums they share | `units/vaultExplorerPartsBlock.ts` |

`ThinkingSpaceOrch.tsx` stands around it, and puts these together:

| To change | Open |
|---|---|
| what is open beside the list and its address (`?file=`, `?notebook=`, `?ruledNotebook=`), the last three notes kept loaded, the iPhone's push and back | `hooks/shared/useDocumentStageBlock.ts`; the list of loaded notes: `services/lego_blocks/units/mountedDocumentsBlock.ts` |
| what New, Rename, Move, Delete and the rest do | `hooks/shared/useExplorerFileActionsBlock.tsx` |
| pane or drawer, folded or not, the top bar's buttons, the swipes | `hooks/shared/useExplorerPaneBlock.ts`; `integrations/ExplorerDrawerBlock.tsx` |
| its width | `hooks/shared/useExplorerWidthBlock.ts`; `units/ExplorerResizeEdgeBlock.tsx` |

What a person does to the rows is held by `tests/vaultExplorerActions.test.tsx`, the keys by `tests/fileTreeKeys.test.tsx`.

- **Folders load when opened.** `nodes` holds only folders seen so far; the open paths, the selection and the view are kept in localStorage under `persistenceKey`. Anything that needs the whole vault must ask the index, not `nodes`.
- **Only the rows near the view are drawn** (`WindowedRowsBlock`, 2026-12-18) once the tree has 400 rows or more. The tree is one flat list of sibling rows; it is cut into blocks of 100, and blocks more than 1,200 px from the view become an empty spacer of the same height (measured once drawn). There is no wrapper, so the selection boxes that join across neighbouring rows draw exactly as before (`npm run look -- explorer --out DIR`, then `compare`). The selected row, the one being renamed or dropped on, always keep their block, so `rowRefs` finds them. Anything that walks rows in the DOM sees only the drawn ones. On a folder of 5,000 notes: open 779 → 105 ms, slow scroll frames 46 of 120 → none.
- **A reload keeps the old rows on screen** until the new ones arrive. A refresh reloads the folders already loaded, in place. `refreshRoot` is the other thing: it folds the whole tree.
- **A file made outside the app re-lists only its parent folder**, and only if that folder is loaded. Edits to content are ignored, since they change no row. Bursts are collected for 250 ms, because agents write several files at once.
- **After creating a folder, do not send the app-wide refresh.** The explorer already reloads the parent. The app-wide one re-reads every loaded folder together, and on an iCloud vault that froze the window. Creating a file still sends it, because other surfaces need the new note.
- **Typing in the filter searches the whole vault** (`useVaultSearchBlock`), not the rows on screen, and lays the hits out as a tree. A folder that matches by name shows everything in it. Folding a branch during a search does not change which folders are open afterwards.
- **Guides show only while a folder is being picked** (`explorerGuidesBlock.ts`, 2026-12-13): the level being picked from and the one above, gone once a file opens. Folders on the way to what is picked or open lose their arrow and get a light grey box from their icon to the row's right edge, so the left edges step in with depth; a light grey line steps down beside them through the arrows' space, touching none, drawn as separate L's with a small gap between steps , and boxes in consecutive rows run together as one shape. The open file keeps its full-width bar. Closing a folder moves the selection to the folder around it. Those folders have no arrow, so the folder icon says open or shut: a sheet of paper shows when it is open (`ExplorerFolderIconBlock`, our own drawing; the Outline icon style keeps its line icons). Tried and turned down the same day: that line in the accent colour beside the arrows, light and dark text for levels, merging single-child folders, and stepping into a folder.
- **A project's folder wears the project's colour** (`explorerProjectFolderColorsBlock.ts`, 2026-12-16): each in-vault root in `.thinking-space/projects.json` gets the colour picked for the project, else its automatic AI Activity colour, softened to a pastel of the same hue (`folderPastelBlock`: the chart palette looks neon as a solid fill; picked colours are softened too, charts keep the full colour), and so does every folder inside it; rules are written shallowest first so a project nested in another keeps its own colour. It is written after the Settings ▸ Explorer folder rules, so it wins over them. Known catch: automatic colours ignore picked ones, so two projects can share a colour.
- **Folder colour rules start empty** (Settings, Explorer; 2026-12-22). They used to start as the app author's own thirteen folders, and the first saved preference wrote them into each vault's `ui.json`. `vaultUiPreferencesBlock.ts` knows that untouched list by its fingerprint and reads it as empty; an edited list is kept.
- **A "section" in Home's file activity is a top folder, or the folder below it when the top one only holds projects** (`projectContainerFoldersBlock` in `vaultConstantsBlock.ts`): one with a project directly inside it that is not a project itself. It is read from `.thinking-space/projects.json`, so no folder name is special.
- **The selected colour follows the Mac** (`useSelectionColorBlock`, `systemSelectionColorBlock.ts`) until one is picked in Settings, and is macOS's blue on other platforms. It is one variable, `--ltm-explorer-selected-color`, also used by the caret, selected text and RSS rows. The open file's row is not that colour thinned out: the Mac reports a deep shade, and thinned it was a dull beige. `themes/selection.css` keeps its hue and gives it a fixed lightness, with the old mix for a browser that cannot; the disc behind its number is the accent itself.
- **`listenToGlobalSyncRefresh` marks the explorer that speaks for the app.** Only that one follows app-wide refreshes and outside changes, and publishes the words it is filtering by, which opened notes then highlight. It is off by default; `ThinkingSpaceOrch` turns it on for the main explorer and for its drawer form on small screens.
- **The notebook view saves an order in two places**: `sort_order` in each markdown file, and `.notebook.yaml` in the folder for files that have no frontmatter. It is separate from `_map.md`.
- A dragged row carries its vault path for the app, and its absolute path as plain text, so it can be dropped into a terminal.
- `useFileTreeKeysBlock.ts` — the file list by keys, as in Finder's list: arrows, Home, End, Enter; to a screen reader a tree whose folders say whether they are open. The list is one Tab stop, and the stop is the tree itself, which sends the focus on to a row: a row that holds the stop could be scrolled away with its block (`WindowedRowsBlock`), and Tab would pass the list by. An arrow draws nothing again, it only moves the focus. It turns the focus ring on, since here the ring is the only sign of where one is. The attributes stand written out on each row: spread in from a helper they cost a folder of 5,000 a sixth more script time to open (2026-12-24).
