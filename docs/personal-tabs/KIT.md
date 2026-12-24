# The kit

Everything a personal tab is built from, in five kits. Import a piece from the kit that has it:

```tsx
import { TabPageBlock, DataTableBlock } from '@/kit/UIKit'
import { useTabRecordsBlock, tabField } from '@/kit/DataKit'
```

A tab imports from the five, `react`, `lucide-react` (icons) and its own folder. Nothing else. `npm run tabs:check` enforces it. Tabs written with an older address, `@/kit` without a kit's name or anything under `@/components/kit`, keep working; `tabs:check` names them, and `npm run kit:imports -- <folder>` (in `frontend/`) rewrites them.

**This page is the map. Find what you need in the tables, then open the one page its heading names.** Each page stands by itself. If nothing here fits, see [When the kit is missing something](README.md#when-the-kit-is-missing-something).

| Kit | For | Page |
|---|---|---|
| **UIKit** | what is on screen: the tab, pages, panels, buttons, fields, dialogs, icons, loading and errors | [uikit-pages.md](kit/uikit-pages.md) |
| | tables, lists, days, numbers, charts | [uikit-tables.md](kit/uikit-tables.md); only when a table must do more than show, sort and open its rows: [uikit-table-more.md](kit/uikit-table-more.md) |
| | boards: cards in columns, or a canvas | [uikit-boards.md](kit/uikit-boards.md) |
| **DataKit** | what the tab keeps: records, logs, settings, files, SQL, finding notes | [datakit.md](kit/datakit.md) |
| **DocumentKit** | notes, handwriting, PDFs, spreadsheets, zips | [documentkit.md](kit/documentkit.md) |
| **ServiceKit** | the web, keys and sign-ins, mail, fetching by itself | [servicekit.md](kit/servicekit.md) |
| **AIKit** | asking an AI; the AI sessions on this Mac; So Far | [aikit.md](kit/aikit.md) |

**UIKit here is Thinking Space's own, imported from `@/kit/UIKit`. It is not Apple's UIKit, which only the Swift files in `frontend/ios` use (`import UIKit`).**

The pieces came from the app owner's F9 workspace (private), made general: it and every personal tab are built from the same ones, which is why a tab looks like part of the app. To see every piece working, open the kit gallery, one of the tabs to copy from ([STARTERS.md](STARTERS.md)). Each piece's own file has a comment saying what it is for; the paths are in the kits' files, `frontend/src/kit/UIKit.ts` and its four siblings.

## Find a piece by what you need

### UIKit: the tab, its pages and typing: [open its page](kit/uikit-pages.md)

| I need to… | Use |
|---|---|
| start a tab | `TabWorkspaceBlock` (always, exactly one): the frame with the sidebar |
| list the tab's views and things in the sidebar | `sections` on `TabWorkspaceBlock` (`WorkspaceNavSectionBlock[]`; `waiting` while its things are still being read) |
| start a page (a view, or one thing's page) | `TabPageBlock` |
| divide a page into parts | `TabSectionBlock` |
| put anything on a white panel | `WorkspacePanelBlock` |
| open one thing | its own page: select it in the sidebar (`TabWorkspaceBlock`) |
| add or edit one thing in a form | `SidePanelBlock` |
| look at one row's full detail without leaving the page | `SidePanelBlock` with `wide` |
| open one thing to read at length, over the page | `RecordPanelBlock` |
| open a thing's own page over the page you are on | `PagePanelBlock` |
| show the way back up to what holds this ("Project › Topic › this") | `PathBlock` |
| show something beside the page, as wide as the person drags it | `ResizablePaneBlock` in the frame's `inspector` |
| switch between the tab's views | sidebar items (`sections`) |
| switch between two to four choices on a page | `WorkspaceSegmentedBlock` |
| switch between several things that share one place on a page (a table's sheets, a record's pages) | `ViewTabsBlock` |
| head one thing that has several views (a conversation, its record, its files), on a page, in a pane or a sheet | `PageHeaderBlock` |
| offer several actions | an `actions` list (`TabActionBlock[]`), drawn by `ActionBarBlock` |
| offer a single action | `Button`, or `IconButtonBlock` when it is only an icon |
| let a name or a few words in a sentence, a list or a grid open something | `TextLinkBlock` |
| show several things side by side as small tiles, each opening one | `TileBlock` |
| offer actions on a row | `rowActions` on the table, or `OverflowMenuButtonBlock` |
| ask a short question before going on | `DialogBlock` |
| choose one of many by typing part of its name | `PickDialogBlock` |
| show a picture that has to be read first, large when it is clicked | `OpeningPictureBlock` |
| confirm something that cannot be undone | `ConfirmDialogBlock` |
| show a small panel under a button | `PopoverBlock` |
| show more about something while the pointer is on it | `HoverCardBlock` |
| take typed input | the fields: `TextFieldBlock`, `NumberFieldBlock`, `DateFieldBlock`, … (a time of day: a `TextFieldBlock`, kept as `19:30` in a `text()` field) |
| show text that is written over by clicking it (a summary, a description) | `TextInPlaceBlock` |
| show a state or a label on a thing | `ChipBadgeBlock` |
| filter a list by something that is on or off, or show a thing that can be taken away | `ChipBlock` |
| give a thing of the person's its own colour | `TONE_CLASS_BLOCK` |
| join class names | `cn` |
| draw the icon for a place, a kind of thing or a common action (delete, copy, refresh, back, a note, a folder, Settings) | `APP_ICONS` |
| handle loading, empty and failed | `DataStateBlock` (wraps all three); in one line, `StateLineBlock` |
| say something that passes | `showTabNoticeBlock` / `showTabErrorNoticeBlock` |
| let the person undo for a few seconds before something is sent | `openTabUndoBlock` |
| say something that stays | `BannerBlock` |
| show progress toward something | `ProgressBarBlock` |
| do something slow from a button, and show that it is being done | `useTabTaskBlock`, its `busy` on the `Button` |
| show that something is being done to one tile or row (stored, moved, opened), also when it was picked from a menu | `useTabTaskBlock` with `on`, and a `StateLineBlock` (`waiting`, `inline`) on the thing |
| give the tab a page in Settings | `settings` in `tab.tsx`, drawn with `SettingsGroupBlock` + `SettingsRowBlock` |
| show a glance of the tab on Home, as a card the person places | `widgets` in the manifest (`TabWidgetBlock`), `WidgetGlanceBlock` |
| keep which view is open or which thing is selected, so Back steps through it | `useTabPlaceBlock` |
| let ⌘K find the tab's own things by their words, and open them in their place | `find` in `tab.tsx` |
| write a date, number or amount | the formatters: `formatTabDayBlock`, `formatTabNumberBlock`, … |

### UIKit: tables, lists, days and charts: [open its page](kit/uikit-tables.md)

| I need to… | Use |
|---|---|
| show things to compare across columns | `DataTableBlock` |
| group a table's rows under headings | `groups` + `groupOf` on `DataTableBlock` |
| fold a long table by year, with each year's totals | `groups` with `totals`, and `foldGroups`, on `DataTableBlock` |
| show rows that sit under other rows | `childrenOf` on `DataTableBlock`, first cell a `TableNameCellBlock` |
| show a value with a quieter line under it, in a table | `TableCellBlock` |
| show a small grid of figures (years across, measures down), nothing to sort or open | `NumberGridBlock` |
| show things with a name and one detail | `ListGroupBlock` + `ListRowBlock` |
| tick several of a list (songs to play), or give each one an answer (coming, can't, no answer) | `ListRowBlock`s with a `CheckboxBlock` in `leading`, or a `WorkspaceSegmentedBlock` in `trailing` |
| show things browsed by sight | `CardGridBlock` + `InfoCardBlock` |
| go through a list and read each thing without leaving the page, as in a mail app | `ListAndReadingBlock` |
| give a thing with no picture a mark | `InitialMarkBlock` |
| show who said something: a person, an AI session | `InitialMarkBlock` with `kind="speaker"` |
| show a conversation, with who, when and what, and a place to answer | `ConversationBlock` |
| show things by date | `CalendarMonthBlock` |
| show what happened, in order | `TimelineBlock` |
| show when things happened, month by month | `MonthStripBlock` |
| put the page's answer in a few numbers beside it | `SummaryPanelBlock` in the page's `aside` |
| show the facts about one thing | `SummaryPanelBlock` (rows of label and value; `WorkspaceFactRowBlock` for one row) |
| show one important number | a `StatCellBlock`; with facts under it, `SummaryPanelBlock` and its `value` |
| show where things stand, two to four figures across the top of a page | `StatCellBlock`s in a `StatStripBlock` |
| show a number changing over time | `ChartBlock` (`kind="line"`) |
| show bars against a line, a target range, "today", a bar per gain or loss | `ChartBlock`: a series' `draw`, `colorOf`, `valueLabel`; `marks` |
| show shares of one whole | `DonutChartBlock` |
| name what a chart draws, in a heading of your own | `ChartLegendBlock` |
| show a small trend beside a number | `SparklineBlock` |

### UIKit: boards: [open its page](kit/uikit-boards.md)

| I need to… | Use |
|---|---|
| show things moving through stages | `BoardBlock` |
| show things joined by what led to what, on a canvas you can move and zoom | `LinkedBoardBlock` on a `BoardSheetBlock`, inside a `BoardPageBlock` |
| show what is selected on a board, beside it | `InspectorPanelBlock` in the frame's `inspector` |
| draw a board's boxes yourself, in its colours and lettering | `BOARD_FILL_BLOCK`, `BOARD_SERIF_STYLE_BLOCK` |

### DataKit: what the tab keeps, finds and works out: [open its page](kit/datakit.md)

| I need to… | Use |
|---|---|
| keep a set of things, one note each | `defineTabCollectionOrch` + `useTabRecordsBlock` |
| keep things that each gather their own files | `defineTabThingsOrch` + `useTabThingsBlock` |
| keep a running log of entries | `defineTabLogOrch` + `useTabLogBlock` |
| keep one row a day | `defineTabLogOrch` with `key: 'day'` |
| keep dated entries that are only added to | `defineTabJournalOrch` + `useTabJournalBlock`; on the page UIKit's `ComposerBlock` to write one, `TimelineBlock` to read them (as in `starter-plants`) |
| keep the tab's own choices | `useTabSettingsBlock` |
| save what is typed or drawn as it happens, with no Save button | `useTabDraftBlock` |
| remember how the person likes to look at something, on this device (table or board, what is folded) | `useTabChoiceBlock` |
| remember something else for this visit only (a draft, what is folded) | `useSessionStateBlock` |
| load anything else a page shows, and follow it when it changes | `useTabLoadBlock` |
| keep something slow to work out (totals over every record, a chart's series) so the tab opens with it | `useTabCachedBlock` |
| read a file or a download once for many rows, or keep a download between visits | `defineTabReadCacheBlock` |
| keep original files (PDFs, statements, receipts): take them in, list, fingerprint, file them away | `dataFolders` in the manifest + `FileDropBlock`, `listTabFilesOrch`, `hashTabFileOrch`, `moveTabFileOrch` |
| read, list or change any text file in the vault (the person's own notes, a CSV another program writes) | `readTabVaultNoteOrch`, `readTabVaultTextOrch`, `listTabVaultFilesOrch`, `writeTabVaultTextOrch` |
| let the person delete files they ticked (to the Trash, after the app asks them) | `trashTabFilesOrch` |
| let the person ask the tab's tables in SQL (an Access-like query page) | `useTabSqlBlock` + `SqlQueryFieldBlock`, the answer in a `DataTableBlock` (UIKit) |
| find or open the person's notes | `searchTabVaultOrch`; from DocumentKit `useReadVaultFileBlock` (over your page), `useOpenVaultFileBlock` (goes to it) |

### DocumentKit: notes, handwriting, PDFs and spreadsheets: [open its page](kit/documentkit.md)

| I need to… | Use |
|---|---|
| show a note's text with its lists, tables and code | `MarkdownTextBlock` |
| show a line or two the AI wrote (bold, italic, bullets) | `LightMarkdownTextBlock` |
| let someone type in place (a note on a value, a cell, a box on a board) | `InlineEditorBlock` |
| let the person mark passages in a text (a transcript, a letter, an answer) | `MarkableTextBlock` |
| let the person write by hand, with the Pencil | `InkSheetBlock`, kept with `joinInkFencedBlock` |
| guess which topic, person or project a new text belongs to | `nearestTextBlock` |
| bring in files the person already has (statements, receipts, exports) | copy `starter-statements` ([STARTERS.md](STARTERS.md)) |
| read a PDF's text with positions, a spreadsheet's cells, a zip's files (protected ones too) | `readTabPdfTextOrch`, `readTabSheetOrch`, `readTabZipOrch` + `useTabDocumentPasswordsBlock` |
| show a PDF's real pages in the tab (protected ones too) | `TabPdfViewBlock` |
| give the person an Excel workbook (several sheets, dates and numbers formatted, header frozen) | `saveTabWorkbookOrch` |

### ServiceKit: the web, keys, mail, and data that fetches itself: [open its page](kit/servicekit.md)

| I need to… | Use |
|---|---|
| fetch something from the web by itself, on a schedule, and keep it (prices, a feed, weather, an account; background sync, auto-refresh, polling) | `defineTabSyncOrch` |
| say how fresh fetched data is, and fetch it again | `TabSyncLineBlock` in `sidebarFooter` |
| read a web address | `fetchTabWebJsonOrch` / `fetchTabWebTextOrch` |
| download a file (a zip, a spreadsheet, a PDF) and read it | `fetchTabWebBytesOrch`, then from DocumentKit `readTabZipOrch` / `readTabSheetOrch` / `readTabPdfTextOrch` with its `bytes` |
| read a site that may want a key or say no (an account, a private repository, a limit) | `readTabSiteOrch` + `useTabSecretBlock` + `SecretFieldBlock`; `requestWithTabSecretOrch` to send something to it |
| ask for a key, a password or a sign-in | `accounts` in `tab.tsx`, drawn with `ConnectionRowBlock` |
| fetch mail and its attachments, mark it read or label it | `TabMailAccountRowBlock` + `TabMailLabelFieldBlock` + `fetchTabMailOrch` + `markTabMailOrch` |

### AIKit: asking an AI, and the AI sessions on this Mac: [open its page](kit/aikit.md)

| I need to… | Use |
|---|---|
| ask the AI | `askTabAiOrch` |
| get an AI's answer in a shape, or check its quotations | `askTabAiShapeOrch`, `findQuotationBlock` |
| ask an AI about something that must not leave the computer | `askTabAiOrch` with `onlyOnThisMac`, and `readTabLocalAiOrch` to say whether there is one |
| show which AI sessions are open, or go to one in iTerm | `useOpenSessionsBlock` |
| show what an AI session is doing, or read its transcript | `useNamedSessionsBlock`, `SessionTranscriptBlock` |
| list AI sessions that are over: what each did, its transcript, a way to resume it | `SessionTimelineBlock` |
| see the pictures and mockups an AI session showed | `SessionShownFilesBlock` |

## Adding a piece to the kit

1. If F9 or another tab already has the piece under its own name, move that one and give it a general name; do not write a second. Otherwise write it where the architecture contract puts it (`docs/contracts/CODE-ARCHITECTURE.md`): on-screen pieces in `frontend/src/components/lego_blocks/units/ui/`, hooks in `frontend/src/components/lego_blocks/hooks/`, services in `frontend/src/services/`.
2. Start the file with a comment that says what it is for and what it is not for.
3. Export it under its real name from the one kit it belongs to (`frontend/src/kit/UIKit.ts`, …), under its page's heading. It imports its own parts by their path, never from a kit.
4. Describe it on its kit's page under `docs/personal-tabs/kit/`: a row in the table of its group. Which kit: by what the person building wants to do, never by whether the piece draws something. Then a row under that kit in "Find a piece by what you need" above.
5. Use it in a starter tab, so it can be seen working. The gallery takes a few lines. If it cannot be shown there, end its row with *Not yet proven: no tab here uses it.*, and take that away once one does.

`frontend/tests/kitCatalog.test.ts` fails until steps 3 and 4 agree, and while a piece is neither used nor marked.
