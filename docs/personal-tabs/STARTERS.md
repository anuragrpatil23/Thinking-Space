# Starter tabs and other references

Do not start a tab from an empty file. Copy the nearest working one and change it.

The starters are in `frontend/src/personal_extension/reference-tabs/`. They are real tabs, compiled and checked with the app and listed in no build. To see one, start the dev server with `SHOW_REFERENCE_TABS=1` and photograph it with `npm run look -- tab/starter-plants --references`. Their data goes to `personal-tabs/starter-…/` in the vault.

They are the standard: same frame, same sidebar, same panels as the workspaces the kit was drawn from. Open one beside your tab.

## Which one to copy

| The person wants… | Copy | Data shape | It shows |
|---|---|---|---|
| to keep track of a set of things: books, recipes, trips, job applications, contacts | `starter-reading-list/` | records (a note per thing) | sidebar with three views and the things grouped by status; a view with a month strip, a grouped table and a summary column; a board of columns; **a Map: the things on a canvas, joined by what led to what, with an inspector beside it and a record panel to read one**; a page per thing; one side panel to add and edit; remove with Undo |
| things that each gather their own history: plants, cars, clients, projects, pets | `starter-plants/` | things (a folder per thing), each with a one-row-a-day log and a journal | a "Today" view answered across every thing's own files; a page per thing with a month strip of its log and its journal; a row action that writes to one thing's file; set aside instead of remove; add in a dialog |
| to log a number over time and see how it is going: weight, spending, hours, mood | `starter-daily-log/` | a log (one CSV) and settings | sidebar with two views and no things; an overview with today's entry on the page, a chart with a range control, and a summary with a goal; the entries as a table; CSV download |
| data that comes from the web by itself: weather, prices, a feed, an account | `starter-weather/` | things (a folder per thing) with a one-row-a-day log, written by a sync | the sync line at the foot of the sidebar; a table of every thing's latest; a page per thing with a chart; adding by looking a name up on a site |
| to bring in files they already have: statements, receipts, exports, a mail's attachments | `starter-statements/` | two logs: the lines, and what came of each file | a drop that takes a spreadsheet, a zip or a PDF; nothing kept twice; a file that cannot be read says why and stops no other; a password asked for at the file; a mail label picked in Settings and marked only by a press; a workbook made from the lines |
| a piece not in those five: cards, a calendar, a timeline, AI, a web service, a key | `starter-kit-gallery/`, the relevant function | none | every remaining piece, each working with sample data. Not a tab to copy whole. |

A tab that is both (books, and pages read per day) takes its frame from one and a data file from the other.

A tab about **several kinds of thing that point at each other** (a band's rehearsals, songs and people; trips, places and bookings) starts from `starter-reading-list/`. Declare one collection per kind in the one data file, and call `useTabRecordsBlock` once for each in the frame. Give each kind a view in the sidebar, and list under the views only the kind the person opens most. Keep the links on that kind, as `list()` fields of ids (`songs`, `coming`); its own page is where they are ticked. Delete the Map, the inspector and the record panel from the copy unless how things led to one another is the question.

## How to copy one

```bash
cd frontend/src/personal_extension
cp -R reference-tabs/starter-reading-list my-tabs/recipes
```

Then, in `my-tabs/recipes/`:

1. `tab.tsx`: set `id` to the folder's name (`recipes`), and the `label`, `icon`, `description`, `load`. Delete the `order` line.
2. Rename the files to the new thing: `RecipesTabOrch.tsx`, `recipesBlock.ts`, `RecipePageBlock.tsx`, ….
3. In the data file: set `tab` to the same id, rename the collection, replace the fields and the groups.
4. Replace every `starter-reading-list` string (the `tab=` on `TabWorkspaceBlock`, session-state keys, panel keys).
5. Delete the `STARTER` comments; keep the ones that explain a choice that still holds.
6. `npm run tabs:check` until it prints `ok`.

## What each starter file teaches

`starter-reading-list/`

| File | Read it for |
|---|---|
| `tab.tsx` | the whole of what the app needs to know about a tab |
| `booksBlock.ts` | declaring a collection; stored words versus shown words; the groups used by both the sidebar and the table |
| `ReadingListTabOrch.tsx` | the frame: the data hook, what is selected, the sidebar's sections, which page shows, the one add/edit panel, the inspector for what is selected on the Map, and the record panel |
| `LibraryPageBlock.tsx` | a view that reads as an answer: month strip, a table with a choice of which books (`views`), summary column, one `DataStateBlock` |
| `StagesPageBlock.tsx` | the same things as a board of columns, as a second view |
| `MapPageBlock.tsx` | a linked board on a canvas as the whole page; places worked out from the links, never stored |
| `BookPageBlock.tsx` | a thing's own page: facts beside it, a one-click status, a gap said in words |
| `BookPanelBlock.tsx` | a form in a side panel: local state until Save, an error only after the first try, a field that appears when it applies |

`starter-plants/`

| File | Read it for |
|---|---|
| `plantsBlock.ts` | declaring things; one fact, one file; a per-thing log with a key and a per-thing journal; a value that is worked out, not stored |
| `PlantsTabOrch.tsx` | reading one figure from each thing's own file for the sidebar and the Today view |
| `TodayPageBlock.tsx` | one question answered across all things; a row action that writes to one thing's log |
| `PlantPageBlock.tsx` | a page that gives every file in the thing's folder a home; append-only journal; set aside and bring back |
| `AddPlantDialogBlock.tsx` | adding with three fields in a dialog |

`starter-daily-log/`

| File | Read it for |
|---|---|
| `weightLogBlock.ts` | declaring a log; why a log and not records; settings defaults |
| `DailyLogTabOrch.tsx` | a workspace with views and no things; a setting changed from a dialog |
| `OverviewPageBlock.tsx` | the everyday entry on the page; a chart with its range on the section's line; a summary whose colour knows which direction is good |
| `EntriesPageBlock.tsx` | the same numbers as a table, with remove and export |

`starter-weather/`

| File | Read it for |
|---|---|
| `weatherSyncOrch.ts` | everything a tab says to fetch by itself; a source with nothing to give, told apart from a failure |
| `weatherBlock.ts` | reading a site's answer into rows, with a wrong shape an error and a missing number left missing; days counted where the thing is, not where the person is |
| `WeatherTabOrch.tsx` | the sync line; a page that shows the vault and is read again when something came in |
| `AddCityDialogBlock.tsx` | looking something up on a site from a dialog |
| `tests/forecast.test.ts` | testing the reading of an answer without asking the site |

`starter-statements/` (files are read in the desktop app only; `node scripts/made-up-statements.mjs FOLDER` makes some to drop)

| File | Read it for |
|---|---|
| `readStatementBlock.ts` | the file to change for a real statement: cells and printed words into lines, an error that says where when one cannot be read, and the name that tells one line from another |
| `bringInOrch.ts` | the way in, which holds for any file: each read by itself, what is new worked out from what is kept, a zip's files read without unpacking them to disk, mail's attachments treated like a drop |
| `FilesPageBlock.tsx` | what came of each file; the mail marked from a button and nowhere else |
| `PasswordDialogBlock.tsx` | a password tried on the file before it is kept |
| `LinesPageBlock.tsx` | the lines as a table, and a workbook made from them |
| `StatementsAccountsOrch.tsx` | a mail sign-in and saved passwords in Settings, Accounts |
| `tests/readStatement.test.ts` | testing the reading without a file |

`starter-kit-gallery/KitGalleryTabOrch.tsx` has one function per view: `ShowView` (lists, facts, cards, calendar, timeline), `TellView` (states, banners, notices, confirm), `FilesViewBlock.tsx` (a note anywhere in the vault: loaded, listed, and saved without writing over someone else's change; how the person likes the list, remembered on the device), `KeepViewBlock.tsx` (original files taken in, compared, filed and thrown away; a journal), `AskView` (AI, web, vault search), `ConnectView` (a secret and a request with it).

## Where the pieces came from

The kit's frame, visual parts and boards began in the app owner's two workspaces, F9 (markets) and si-research, whose code is private. They were moved to shared files under general names so that those two and every personal tab use the same ones. si-research now runs on the shared frame and sidebar too.

| Piece | File | First used by |
|---|---|---|
| the frame and its behaviour | `frontend/src/components/lego_blocks/integrations/WorkspaceShellBlock.tsx`, `frontend/src/components/lego_blocks/hooks/useWorkspaceShellBlock.ts` | F9's workspace |
| the sidebar | `frontend/src/components/lego_blocks/units/ui/WorkspaceSidebarBlock.tsx` | F9's sidebar of views and businesses |
| panels, labels, segmented control, fact rows | `frontend/src/components/lego_blocks/units/ui/WorkspacePartsBlock.tsx` | every F9 page |
| the month strip | `frontend/src/components/lego_blocks/units/ui/MonthStripBlock.tsx` | F9's Study, Noticed and Gaps |
| the wide panel to look at something in (`wide`) | `frontend/src/components/lego_blocks/units/ui/SidePanelBlock.tsx` | F9's company rows |
| the canvas (move, zoom, small map) | `frontend/src/components/orchestrators/FreeformCanvasOrch.tsx`, `frontend/src/components/lego_blocks/units/ui/BoardSheetBlock.tsx` | F9's gap boards |
| the boards' palette and hand font | `frontend/src/components/lego_blocks/units/ui/boardPaletteBlock.ts` | F9's gap boards |
| a board that is the whole page | `frontend/src/components/lego_blocks/units/ui/BoardPageBlock.tsx` | F9's and si-research's record pages |
| the linked board and its layout | `frontend/src/components/lego_blocks/units/ui/LinkedBoardBlock.tsx`, `frontend/src/services/lego_blocks/units/linkedBoardLayoutBlock.ts` | si-research's project board |
| the inspector | `frontend/src/components/lego_blocks/units/ui/InspectorPanelBlock.tsx` | si-research's record panel beside its board |
| the record panel and the markdown text | `frontend/src/components/lego_blocks/units/ui/RecordPanelBlock.tsx`, `frontend/src/components/lego_blocks/units/ui/MarkdownTextBlock.tsx` | si-research's experiment pages |

When a tab needs something F9 or another tab already has under its own name, move that piece and give it a general name ([KIT.md](KIT.md#adding-a-piece-to-the-kit)). Do not write a second one.

## Keeping the starters honest

The starters are checked like any tab (`npm run tabs:check`) and by `frontend/tests/personalTabsCheck.test.ts`. When a kit piece changes, the starters are where it is seen working, so update them in the same change.
