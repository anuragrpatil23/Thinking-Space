# Starter tabs and other references

Do not start a tab from an empty file. Copy the nearest working one and change it. For things with dates that is `starter-plants`, and [FIRST-TAB.md](FIRST-TAB.md) is all you need to read.

The starters are in `frontend/src/personal_extension/reference-tabs/`. They are real tabs, compiled and checked with the app and listed in no build. To see one, start the dev server with `SHOW_REFERENCE_TABS=1` and photograph it with `npm run look -- tab/starter-plants --references`. Their data goes to `personal-tabs/starter-…/` in the vault.

They are the standard: same frame, same sidebar, same panels as the workspaces the kit was drawn from. Open one beside your tab.

## Which one to copy

| The person wants… | Copy | Data shape | It shows |
|---|---|---|---|
| to keep track of a set of things: books, recipes, trips, job applications, contacts | `starter-reading-list/` | records (a note per thing) | sidebar with three views and the things grouped by status; a view with a month strip, a grouped table and a summary column; a board of columns; **a Map: the things on a canvas, joined by what led to what, with an inspector beside it and a record panel to read one**; a page per thing; one side panel to add and edit; remove with Undo |
| things that each gather their own history: plants, cars, clients, projects, pets | `starter-plants/` | things (a folder per thing), each with a one-row-a-day log and a journal | a "Today" view answered across every thing's own files; a photo for each thing; a page per thing with a month strip and a chart of its log, the log's days to put right, and its journal; a button on the row that writes to one thing's file; set aside instead of remove; add and change in one dialog |
| to choose between a few things: laptops, flats, cars, schools, job offers | `starter-laptops/` | things, each with a photo | a first page that says which one is best and why in a sentence; **a slider between two wishes**; two side by side; stages as a board, whose last column asks why a thing is out; a thing that lacks a figure is said to lack it and is not ranked |
| to log a number over time and see how it is going: weight, spending, hours, mood | `starter-daily-log/` | a log (one CSV) and settings | sidebar with two views and no things; an overview with today's entry on the page, a chart with a range control, and a summary with a goal; the entries as a table; CSV download |
| data that comes from the web by itself: weather, prices, a feed, an account | `starter-weather/` | things (a folder per thing) with a one-row-a-day log, written by a sync | the sync line at the foot of the sidebar; a table of every thing's latest; a page per thing with a chart; adding by looking a name up on a site |
| to bring in files they already have: statements, receipts, exports, a mail's attachments | `starter-statements/` | two logs: the lines, and what came of each file | a drop that takes a spreadsheet, a zip or a PDF; nothing kept twice; a file that cannot be read says why and stops no other; a password asked for at the file; a mail label picked in Settings and marked only by a press; a workbook made from the lines |
| a piece not in those six: cards, a calendar, a timeline, AI, a web service, a key | `starter-kit-gallery/`, the relevant function | none | every remaining piece, each working with sample data. Not a tab to copy whole. |

A tab that is both (books, and pages read per day) takes its frame from one and a data file from the other. Two starters fit? Ask what the person wants to know. Which one to pick: `starter-laptops`, which has photos and stages. When each was last seen to: `starter-plants`, which has photos; its board comes from `starter-laptops`. Only what there is and how far it has come: `starter-reading-list`.

A tab about **several kinds of thing that point at each other** (a band's rehearsals, songs and people; trips, places and bookings) starts from `starter-reading-list/`. Declare one collection per kind in the one data file, and call `useTabRecordsBlock` once for each in the frame. Give each kind a view in the sidebar, and list under the views only the kind the person opens most. Keep the links on that kind, as `list()` fields of ids (`songs`, `coming`); its own page is where they are ticked. Delete the Map, the inspector and the record panel from the copy unless how things led to one another is the question.

## How to copy one

As in [FIRST-TAB.md](FIRST-TAB.md), step 2, with the starter's own folder and words in the command (`starter-reading-list`, `Book`, `Books`, its frame `ReadingListTabOrch`; or `starter-laptops`, `Laptop`, `Laptops`). In `tab.tsx` set `id` to the folder's name and delete the `order` line.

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
| `ToWaterWidgetBlock.tsx` | the tab's widget for Home: one count, a few names, a press that opens Today |
| `PlantsTabOrch.tsx` | reading one figure from each thing's own file for the sidebar and the Today view, followed when another device writes it |
| `TodayPageBlock.tsx` | one question answered across all things; a button on the row that writes to one thing's log, and one that takes it back |
| `PlantPageBlock.tsx` | a page that gives every file in the thing's folder a home; append-only journal; set aside and bring back |
| `HowOftenChartBlock.tsx` | a chart worked out from the log, against what was meant |
| `PlantDialogBlock.tsx` | adding and changing with three fields in one dialog |
| `PlantMarkBlock.tsx` | showing a thing's photo by its path |

`starter-laptops/`

| File | Read it for |
|---|---|
| `laptopsBlock.ts` | what to change for other things: the fields, the stages, the currency, and `WISHES`, the two figures it is chosen by, each with its words ("cheaper", "dearer") and whether the lowest or the highest is best |
| `rankBlock.ts`, `tests/rank.test.ts` | the order and the sentence that says why; nothing in it changes |
| `BestPageBlock.tsx` | an answer that stays first in a narrow window (`lead`); a slider that is followed while it moves and saved when it is let go |
| `ComparePageBlock.tsx` | two things side by side, with their photos |
| `StagesPageBlock.tsx`, `AsideDialogBlock.tsx` | a board whose last column sets aside, with a reason |

`starter-daily-log/`

| File | Read it for |
|---|---|
| `weightLogBlock.ts` | declaring a log; why a log and not records; settings defaults |
| `DailyLogTabOrch.tsx` | a workspace with views and no things; a setting changed from a dialog |
| `OverviewPageBlock.tsx` | the everyday entry on the page; a chart with its range on the section's line; a summary whose colour knows which direction is good |
| `EntriesPageBlock.tsx`, `EntryDialogBlock.tsx` | the same numbers as a table, with remove and export; one put right, also on a phone |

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

`starter-kit-gallery/KitGalleryTabOrch.tsx` has one function per view: `ShowView` (lists, facts, cards, calendar, timeline), `TellView` (states, banners, notices, confirm), `ResultsViewBlock.tsx` (`ScienceChartBlock`, one of each kind, with the shape of its data), `FilesViewBlock.tsx` (a note anywhere in the vault: loaded, listed, and saved without writing over someone else's change; how the person likes the list, remembered on the device), `KeepViewBlock.tsx` (original files taken in, compared, filed and thrown away; a journal), `AskView` (AI, web, vault search), `ConnectView` (a secret and a request with it).

## Keeping the starters honest

The starters are checked like any tab (`npm run tabs:check`) and by `frontend/tests/personalTabsCheck.test.ts`. When a kit piece changes, the starters are where it is seen working, so update them in the same change.
