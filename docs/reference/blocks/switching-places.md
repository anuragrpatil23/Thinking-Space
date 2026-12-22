# Switching places

Part of the [key blocks reference](README.md). **Open when:** touching how the rail's places are mounted, kept, hidden or shown again; a page that feels slow to come back to; a timer or loop in a page that can be hidden.

A return visit to a place must be drawn within a frame or two (under ~50 ms to usable), and a first visit must show its frame at once. Measured 2026-12-22 before this was so: Vault graph blocked the page 3-8 s on every visit, Home took ~700 ms and Reading ~450 ms on every return, and each switch anywhere redrew 1,000-46,000 components inside the places hidden behind the screen.

## How places are kept

- **The shell's own three** (Explorer, organizer, New Note) stay mounted once opened: `persistentRouteMounts` in `useWorkspaceTabsOrch`, drawn in `AppRoutesBlock`.
- **A personal tab with `keepMounted: true`** in its `tab.tsx` (F9) is kept by `KeptPlacesBlock` once opened and never let go, outside the budget below (`alwaysKept`, from `AppRoutesBlock`). It gets every guard of a kept place: frozen, its own address, no navigation, sheets hidden, keys gated. There is no other way to keep a tab loaded.
- **Some other single-page places** are kept by `KeptPlacesBlock` (units): Home when it is the dashboard, Vault graph, Settings, si-research, the Home sections, personal tabs `/tab/<id>`. The 6 most recently visited on desktop, 2 on iPhone and iPad (`KEPT_PLACES_BUDGET_BLOCK`, `keptPlacesBlock.ts`; WebKit kills the page past a memory limit, IOS-MEMORY.md). Nested routes (Tools, Schedules) are never kept. A place that hands off at once with a replace (a `<Navigate replace>`) is let go, because a redirect only runs when it mounts.
- **Never kept: a place holding a reader, an editor or media**, which must stop when you leave, not hide: Reading and Textbooks (the readers' page keys, the pacer, reading time, the keep-awake lease), Feed (reels video and audio, the phone's immersion lease), the Home canvas (live web cards, its notes' editors; Home is the canvas in the Mac app unless Settings says otherwise). Notes open in the one app-level viewer (`MarkdownViewerProvider`), not inside a kept place, so no kept place holds a second editor on a file (DURABILITY). Adding one of these to the kept list needs each of those stopped on hide first, with a test.
- A hidden place: `visibility: hidden` (never `display: none` or `content-visibility: hidden`: charts and canvases that watch their size redraw), its React tree frozen (`FrozenRouteBlock`), `useRouteActivityBlock()` false, and navigation from inside it dropped (`InactiveNavigationGuardBlock`), so a late `navigate()` from a page you left cannot pull you back.
- **Portals and keys.** A sheet, dialog or menu is portaled to the page, outside the hidden place, and window key listeners hear every key. `SheetFrameBlock`, `DialogBlock`, `WorkspaceWidePanelBlock`, the AI activity transcript and session-graph slide-overs and si-research's run sheet stay mounted but hidden and deaf while their place is hidden, so what is typed in them survives (DURABILITY); `ContextMenuBlock` closes; the kit's tab notices are drawn by the tab in front only. A page's own window key listener checks `useRouteActivityListenerBlock` first (si-research, F9's diagram zoom, the AI activity transcript, the freeform board, the table filter and colour menus). A new portal or window key listener in a kept page does the same. Known gap, older than kept places: readers' own popovers (PDF link peek, reading-mark bars) in the shell's kept Explorer are not gated.

## Why nothing hidden redraws

Each of these was a measured cause; `tests/placeSwitchWork.test.tsx` fails if one comes back.

- **The router's location is frozen for a hidden page.** A memo does not stop a context, and pages read the address (`useLocation`, `useNavigate`, `useRouteStateBlock`). `FrozenRouteBlock` provides the location of the moment the page was hidden; a kept place provides its own (below).
- **One location object per address.** react-router hands its pages a new location object every time the route table draws, and every `useNavigate` caller redraws on it. A kept place gets the same object for as long as it stays at the same address (`visitKeptPlaceBlock`), and the route table is memoised in `AppRoutesBlock`: a new table draws every kept page again.
- **Timers listen, they do not read.** `useVisibleIntervalBlock` pauses while its page is hidden by subscribing to the route-activity store (`RouteActivityStoreContextBlock`, `useRouteActivityListenerBlock`), not by reading the context, which redrew the page holding the timer on each switch. Shown again, it ticks only if a tick was missed. Use the listener for any "stop while hidden" in a page that is costly to draw.
- **Background data waits.** `useAiActivityBlock` applies a fresh result only when its place is shown again, and the AI activity charts do not animate while hidden: drawn behind the screen, Home's charts replayed every bar.
- **Route pages are memoised** (`AppRoutesBlock`: Home, Home canvas, Feed, Vault graph, Home sections, personal tabs, si-research).

## Per page

- **Vault graph**: force-graph runs its 80 warm-up ticks synchronously inside `graphData()`. They are turned off when every note is already placed (cached data, or a rebuild while kept, which starts from where the notes were); that was the 2-5 s on every visit. Hidden, its frame loop and a replay stop, and a refresh waits until it is shown and then does what a visit would (the cached graph while fresh).
- **Home**: the AI activity panel and tile are memoised with stable props, so a redraw of Home does not replay their charts. Home's shooting stars stop while hidden.

## Measuring

`npm run look -- switch` (`scripts/look/switchBench.mjs`) times every rail switch, both ways, on the made-up vault, and counts per switch: React commits, components drawn by region (rail, shell, the place, the hidden places), where a redraw started, files read and folders listed, code chunks fetched. `--extra FILE` adds made-up files (a JSON of path to text, for a private tab's data), `--phone` runs at iPhone size, `--profile PATH` prints a CPU profile of that return switch, `--why NAME` lists which hooks and contexts of a component changed when it redrew. Compare the counts between runs; times on a busy machine move. Measure a production build (`vite build` to a scratch folder, `vite preview`), not only the dev server: React's dev mode inflates both.

A first visit's work can land in a later row: F9 fetches every company's logo, Vault graph lays out its notes after its code arrives. The bench waits for 1.5 s of quiet, but read first-visit rows together.

Still open (2026-12-22): a first visit to Vault graph lays out every note (2-3 s blocking on 7,500 notes; a worker or a smaller warm-up would fix it, a visible change).
