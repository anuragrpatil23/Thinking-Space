# Key blocks

Why a part of the code is shaped the way it is: the decisions that are not obvious from
reading it, and the rules each one learned the hard way. One file per area. Open the one for
the area you are about to touch; do not read them all.

For where code lives, see [CODEBASE-GUIDE.md](../../CODEBASE-GUIDE.md). For rules that must
never regress, see the contracts in `CLAUDE.md`.

| File | Open when |
|---|---|
| [ai-activity.md](ai-activity.md) | touching the AI-activity caches, session telemetry, the trend and project rows, or the session digests |
| [ai-activity-map.md](ai-activity-map.md) | you need to find which file owns a step between a raw AI session and the screen: parser, caches, chains, digests, queue |
| [ai-cost.md](ai-cost.md) | touching the price table or how tokens are turned into dollars |
| [ai-plan-usage.md](ai-plan-usage.md) | touching the vault mirror of AI usage, the share of a plan limit, usage history, or the status-line connection |
| [app-shell-and-navigation.md](app-shell-and-navigation.md) | touching the nav rail, the explorer header, slide-over sheets, or the "a model is working" mark |
| [back-and-forward.md](back-and-forward.md) | touching back and forward, the menu on Back, how links open, or where a page keeps its place |
| [switching-places.md](switching-places.md) | how places are kept mounted, hidden and shown again; a page slow to come back to; a timer or loop in a page that can be hidden |
| [this-mac.md](this-mac.md) | touching what runs by itself on the Mac: the memory guard, bringing sessions back, the page This Mac |
| [weak-computers.md](weak-computers.md) | touching what runs at the start, decoration that moves, work done at every key press, or anything slow on a small machine |
| [personal-tabs-in-the-shell.md](personal-tabs-in-the-shell.md) | how a tab's `tab.tsx` becomes a rail icon, a page (kept loaded or not), and an answer to its old address |
| [schedules.md](schedules.md) | touching scheduled runs, their notices, catching up after a sleep, or waking the Mac |
| [page-frame-and-sidebar.md](page-frame-and-sidebar.md) | touching the frame or the side menu of Settings, Schedules or a personal tab |
| [capabilities.md](capabilities.md) | touching the capability registry or router |
| [document-viewer-and-saving.md](document-viewer-and-saving.md) | touching how a file opens, which viewer a kind of file gets, autosave, conflicts, revision history, or what loads when a file opens |
| [excel-files.md](excel-files.md) | touching how an Excel file is shown, edited or saved: what a save keeps, formulas, what is refused |
| [drawings.md](drawings.md) | touching the drawing kit, `thinkspc drawing new / check / build`, or how a page tells the app what is in it |
| [drawing-check.md](drawing-check.md) | touching `thinkspc drawing check`, its headless Chrome, or the kit's labels on a page not written for the kit |
| [drawing-kit-components.md](drawing-kit-components.md) | touching `kit.component` or `thinkspc drawing components / add / update / share`: the drawing kit's shared components |
| [electron-main.md](electron-main.md) | touching profiles, the vault path guard, live source mode, vault-write prefs, or the update notice for custom builds |
| [problems.md](problems.md) | something went wrong after a ship, or you touch the error log, the crash reports or Settings, About, Problems |
| [settings-from-outside.md](settings-from-outside.md) | touching `thinkspc settings`, the queue of waiting changes, or how the app reads `ui.json` again |
| [science-chart.md](science-chart.md) | The chart to work with (`ScienceChartBlock`): its layers, its statistics, its colours, what draws again on what |
| [shared-table.md](shared-table.md) | The shared table: what draws again on what, selecting cells, sorting, stored values, the remembered layout |
| [epub-reader.md](epub-reader.md) | touching EPUB page turns, live slots, or the vendored reader |
| [files-beside-a-page.md](files-beside-a-page.md) | touching how a vault HTML page loads a file that lies beside it, or why one loads on one device and not on another |
| [feed-and-sync-engine.md](feed-and-sync-engine.md) | touching the Feed's reading notes and day log, where they are kept, or the engine that fetches things on a schedule |
| [home-widgets.md](home-widgets.md) | adding a widget, or touching what a card on Home's canvas can hold |
| [intelligence.md](intelligence.md) | adding or changing an internal AI task, the local engine, its cache, or the incognito Claude CLI provider |
| [method-diagrams.md](method-diagrams.md) | adding or changing a method part kind, the method file format, its checker, or where a method's parts stand |
| [method-diagram-examples.md](method-diagram-examples.md) | writing a method file for reinforcement learning with a checker, or a teacher that marks the student's words |
| [model-diagram-engine.md](model-diagram-engine.md) | touching how a 3D model, method or training picture is mounted, rendered, themed, exported or checked |
| [model-diagram-layout.md](model-diagram-layout.md) | changing where something stands in a model drawing, adding an op kind, labels, or surfaces |
| [model-diagram-compose.md](model-diagram-compose.md) | touching `kind: use`: a model made of other models |
| [notes-and-editor.md](notes-and-editor.md) | touching post-its, the New Note composer, or text selection in the rich editor |
| [pdf-reader.md](pdf-reader.md) | touching how PDF pages are laid out, rastered, themed, zoomed, or how their links and header work |
| [reading-pacer.md](reading-pacer.md) | touching the reading pacer, its three-minute baseline, or `reading/pace/` |
| [reading-attention.md](reading-attention.md) | touching how the app decides what the person is reading or working on, and for how long |
| [reading-marks-ink-and-position.md](reading-marks-ink-and-position.md) | touching highlights, Apple Pencil capture, PDF annotations, or where a reader resumes |
| [rss-feeds.md](rss-feeds.md) | touching the feed store, article state, the merged views, or scroll position in the RSS reader |
| [themes.md](themes.md) | making or changing a theme, choosing which surface colour to use, or touching the colours of charts, the heatmap or the graph |
| [ui-pieces.md](ui-pieces.md) | touching what is selected, a hover label, a button, corners, a label or chip, tabs, a card, a field, or focus |
| [ui-words-and-waiting.md](ui-words-and-waiting.md) | touching how a table or list looks, a message, a date or count on screen, an empty or loading state, motion, headings or icons |
| [ios-chrome.md](ios-chrome.md) | touching the native top or bottom bar, the tab switcher, the drawer or the keyboard's bar on the iPhone or iPad |
| [ios-back.md](ios-back.md) | touching the edge swipe, or where Back leads from a page on the iPhone |
| [ios-tab-pictures.md](ios-tab-pictures.md) | a tab card on the iPhone or iPad shows the wrong page, an old one or only an icon |
| [ios-phone-pages.md](ios-phone-pages.md) | touching how a page looks or scrolls on the iPhone: list pages, the large title, room for the dock, Home's tiles |
| [ios-thought.md](ios-thought.md) | touching the dock's +, New Note on iOS, coming back after iOS ended the app, haptics, or the iPad's keyboard commands |
| [training-picture.md](training-picture.md) | touching the picture of a real training run: its loop, Play, the numbers inside the model |
| [vault-explorer-and-files.md](vault-explorer-and-files.md) | touching the explorer tree, reading or writing vault files on any platform, renaming, moving or deleting, or `_map.md` |
| [vault-sync-search-and-graph.md](vault-sync-search-and-graph.md) | touching the YAML note block, the Dexie cache, vault sync, vault search, find-in-note, or the vault graph |
| [vault-auto-commit.md](vault-auto-commit.md) | touching the setting that commits and pushes the open folder by itself |
| [notes-without-a-uuid.md](notes-without-a-uuid.md) | touching what decides which notes get a row in the index, or anything that asks "which notes are there" |
| [linked-code-folders.md](linked-code-folders.md) | touching code folders linked from a disk or from GitHub |
| [where-the-kit-came-from.md](where-the-kit-came-from.md) | wanting to know which file a kit piece is in, and which workspace it began in |

Other deep references sit beside this folder: the `thinkspc` CLI and the ship ritual ([docs index](../../README.md)).

## Adding to these

Write the explanation in the file for its area, as a bullet that starts with the file path. A
new area gets a new file, with a first line like the others (`**Open when:** …`), and a row
here. A test fails if a file is missing from this table or grows past 16k characters: split it
by area before it gets there.
