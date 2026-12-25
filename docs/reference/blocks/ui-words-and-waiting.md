# The look of tables, words, waiting, motion, type and icons

**Open when:** touching a table or list's look, a message, a date or a count on screen, an empty or loading state, an animation, a heading, or an icon.

The rules, one line each, are in [UI-STYLES.md](../../contracts/UI-STYLES.md). This is the whole of each, moved here word for word on 2026-12-24.

## States and edges

- A select is `NativeSelectBlock`: `src/themes/controls.css` draws its arrow, hover, focus and disabled look. Its list is the app's own menu (`SelectMenuBlock`: a 24px row, a tick on the chosen one, a line to find in from 12 choices), never the system's see-through one, except on the iPhone and iPad, which keep the system's wheel. There is one `<select>` in the code, in `ControlsBlock.tsx`: `tests/plainControls.test.ts` fails on a second. Never set a background image or `appearance` on one. A `bare` one with a fill or an edge of its own (a coloured status) adds `ltm-select-pill`, which keeps the arrow off that edge and the finger's 44px.
- A title, its note and its footnote start exactly at the left edge of the panel under them: no `px-1` or `mx-1` on them.
- Controls that share a row share a height, and words and marks in a row share a middle or a baseline. An icon
  before small words beside a heading: the words are `self-baseline`, or the icon's foot becomes the line.
- Names of one list start at one edge, whatever kind of thing each row is, and stay there while renamed.
- A mark before a right-aligned number does not slide with its digits: give the number the width of the longest
  (`min-w-[2ch] text-right tabular-nums`).
- A number on a tint takes the ink that reads on it (`darkInkReadsBetterBlock`), not one chosen by how busy the day was.
- A table's headings lie on a pale tint of the accent (`ltm-table-head`, `themes/table.css`), solid, so rows pass under them. The tint shows while the table is used (pointer or keyboard in it, cells selected, a heading's menu open); at rest they are the card's own colour. Never a grey strip. An arrow in each says that it has a menu; a solid filter sign takes its place while a filter is on.
- The cell that opens a row is known by the weight of its name and the hand over it: no underline and no "Open" button on the row. The tools (the number of rows, Columns, Find, Table and Chart) stand in a tab that grows out of the card's top right corner, in the card's own fill and outline: the card's corner under it is square, its top line runs on, and the headings' colour stops at that line. What a selection comes to stands there in place of the number of rows; a bar over the rows says it only where no tab is in sight. A row of one line is 40px high. What marks a column that stays is a gradient: a box-shadow is never drawn on cells whose borders are collapsed. Selected cells are one rectangle in the accent's line, never a colour per cell.
- A table and its chart are two sides of one card: the whole card turns (`useTurnBlock`, 460 ms in all), at once with Reduce Motion. Nothing else in the app turns.
- A cell being changed has one border, its field's (`ltm-table-editor`); the selection's is away meanwhile.
- On the iPhone a table's rows are cards, and a line of choices scrolls sideways (`ltm-table-line`) instead of wrapping.
- A table has no scroll bars: a soft fade at an edge that has more.
- What names a row is a `TableNameCellBlock`: one size of mark, one quiet line, one way to be set in under a parent. A tab does not lay out its own.
- A second line never repeats the first: `TableCellBlock` leaves out a `secondary` equal to its `primary`.
- Words on a chart never lie behind a bar. An upright mark with no `labelAt` has its words above the plot.
- A strip that is wider than its place opens where something is, not at its empty start.
- "None yet" is said only once the reading is done. Until then a list says what it is loading, in the same place.
- A tab is named after its page, wherever the page was opened from (`getTabLabel`), never "Workspace".

## What pops up over the page

Only errors (`popsUpBlock`). A `console.warn` goes to the debug panel, counted on its button in the menu, and reaches nobody by itself. So a save, sync or post that did not go through is never only a warning: say it on the screen where it happened, or with `tellFailureBlock` in plain words.

## Words, dates and times: one way to write each

`tests/wordsAndFormats.test.ts` guards these.

| What | How | Written by |
|---|---|---|
| how long something took | `45m`, `2h 15m` | `formatTabDurationBlock` |
| how long ago | `just now`, `12 min ago`, `3 h ago`, then the day | `formatTabTimeAgoBlock` (`timeAgoBlock` from ms) |
| a day | `Dec 22`, never `22nd Dec`; the order follows Settings, Dates and numbers | `formatTabDayBlock`, else `appLocaleBlock()` as the locale |
| a clock time | `9:30 PM` or `21:30`, as Settings has it; short under a chart, `9p` or `21` | `formatTabTimeBlock`, `formatTabHourBlock`. Text that is stored, matched or sent to a model keeps `clockTimeBlock`, the same in every region |
| a count | `1 session`, `2 sessions` | `formatTabCountBlock` |
| a command | sentence case; "…" when it asks for something before it acts, not when it only asks "are you sure" | |

An unfinished word ends in "…", never three dots. Words are whole: "messages", not "msgs".
In a menu, Delete comes last, after a line. The Mac's own menu bar and its right-click menu
keep the system's Title Case, since the system writes half of their rows.

## Moments: one small picture

A page with nothing else to show gets Home's Clawd, small and still, standing on the page itself with no scene or box around him (`ClawdMomentBlock`), and gets him from `StateBlock.tsx`, never by hand: nothing yet (he thinks of the page's icon), all done (`done`, his flag), still loading after 0.9 s (asleep, over the placeholder rows). All three take the same room. His bubble has the page's colours, so it is never a white block in the dark. Never in a `compact` state, a working list or panel, or an error: an error is plain words and a way to try again. Placeholder rows do not pulse.

## Waiting, and how it ends

| The wait | What shows | Piece |
|---|---|---|
| a page or a panel, for the first time | the shape of what will come; after 0.9 s Clawd asleep, with what is being done | `LoadingStateBlock` (`rows`, `text`, `pane`) |
| a small part: a folder in a tree, a menu, more of a list | the turning mark and its words, in one line | `StateLineBlock` |
| a button's own work | the mark in the button | `SpinnerBlock` |
| work on one of many (a tile, a row, what a menu's entry does) | a line on that thing, in place of its time or detail | `StateLineBlock` `waiting` `inline`, its words from `useTabTaskBlock`'s `doing` |
| long, and the share is known | a bar with "3 of 12" | `ProgressBarBlock` |
| long, and the share is not known yet | the same bar, empty, the mark beside its words | `ProgressBarBlock value={null}` |
| long, and it never will be | no bar: what is being done now | `StateLineBlock` |
| the same thing read again, or work in the background | what was there stays; at most the refresh icon turns, or the line that reports on it says so | `SpinnerBlock icon turning` |
| nothing there, failed, all done | what would be here; what failed and a way to try again; it is done | `EmptyStateBlock`, `ErrorStateBlock`, or `StateLineBlock` |

A wait under 0.2 s shows nothing but keeps its room (`ltm-waiting-soon`, no timer). The words say what is being done or what to do next, never only "Loading". The mark turns only while something small is really being done, and stands still with reduced motion. The bar is the accent the person chose (`ltm-bar-fill`, its lightness held so that it shows on every ground); green when all is done and red when it stopped, each with its mark and a word in `detail`, since an accent can be green or red too. A bar is for a wait: a share that is a figure is a chart and stays one.

`ErrorStateBlock`, `BannerBlock`, a failed `StateLineBlock` and `showTabErrorNoticeBlock` put a system's words into a person's, so a screen never translates a second time. After fifteen seconds `LoadingStateBlock` says that the wait is long (`.ltm-waiting-long`, no timer). A folder that cannot be read at all is one banner over the app (`App.tsx`, from the sync's last error).

## Motion

Things open once, in 140 to 220ms, with opacity, `scale` and `translate` only
(`themes/motion.css`), and not at all with reduced motion: no transition runs
then either, from one rule there, so a piece needs no `motion-reduce:` of its own. What closes is gone at once. A dialog grows from where it
was asked for (`ltm-opens` with `useOpensFromBlock`), a menu from the corner it hangs
on (`ltm-popover` does it), a side panel from its edge (`animate-slide-in`). A sidebar beside the
page steps in while the page takes its new width at once (`SIDEBAR_COMES_IN_CLASS_BLOCK`): with the width itself in motion every
line of a note broke anew on several frames (2026-12-24). Under them lies `ltm-scrim`, a
plain dim: blurring the whole window is redone for every change beneath it. Nothing
loops, and nothing moves in a list or a table because of data.

## Type: four levels

| Level | For | Look | Above, below | Piece that has it |
|---|---|---|---|---|
| `page` | the page's title, once | `text-page`, bold | 0, 16px | `TabPageBlock` |
| `section` | a part of a page | `text-title`, semibold | 24, 8px | `TabSectionBlock` |
| `group` | a part inside a dense page, a list's or panel's group | `text-body`, semibold | 16, 6px | `ListGroupBlock` |
| `label` | the words over a few rows; a count or a date beside something has the same look | `text-label`, medium, `muted-foreground` | 12, 4px | `StatBlock` |

A heading none of those pieces draws is `HeadingBlock` with its `level`, which brings the size, the space and the
right `h1` to `h4`. The first one in its place has no space above. A dialog's or sheet's title is its piece's own.
Rightly different: what is read (an article, a textbook, a note, a book's cover) and a title written on a canvas.

Reading text is `text-body` or `text-reading` (13 to 14px). Below 12px only for a
true detail: a digit in a circle, an axis, a badge. A label is in sentence case, never
in capitals: capitals made every small label on a page as loud as the next. Numbers
that stand under each other, or that change, are `tabular-nums`.

## Icons: one for each meaning

A thing the app names (a place, a kind of thing, a common action) has one icon, kept in
the icon store, `frontend/src/components/lego_blocks/units/ui/appIconsBlock.ts`: Thinking
Space is the compass in the rail, in ⌘K and in Settings; delete is the bin everywhere;
back is the left chevron (Apple's HIG). Draw it as `APP_ICONS.<meaning>` (`import * as
APP_ICONS` in the app, `APP_ICONS` from the kit in a personal tab), never by importing
the same glyph again, and change it only in the store. Each meaning's note says when to
use it (`appIconNotesBlock.ts`).

It is not a fence. For a meaning the store does not have, import any lucide icon or draw
your own (24 box, 2 wide, round ends, `currentColor`). When the meaning is likely to be
shared, add it to the store in one line and give it a note. The store holds only
re-exports, so it adds nothing to startup; do not turn it into an object.
`frontend/tests/appIcons.test.ts` fails when a place in the store is listed with another
icon, or when two meanings share one icon without a note saying why.

**A notice is seen on every page** (2026-12-25). A `TabNoticeHostBlock` draws what `showTabNoticeBlock` says for its own page; `AppNoticeHostBlock`, once in `AppRoutesBlock`, does it wherever the page in front has none (a new note, an open note, the graph, the Mac's file list, where "Moved to … Undo" was never seen). Never both. It stands at the foot, above the iPhone's dock and the keyboard, and under the bars while the line being typed is at the foot. `onShown` is for what must have been seen before it counts as said: the folder's new name.
