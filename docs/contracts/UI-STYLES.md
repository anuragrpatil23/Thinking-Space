# UI Styles Contract (Enforced, 2026-12-16)

Every screen uses the app's named styles. A colour, font size or shadow is
chosen once, in `frontend/src/themes/named/` (each theme's colours), `frontend/src/index.css`
(what all themes share) and
`frontend/tailwind.config.js` (the names), and screens use the names.

## Why

Most of the app was styled one value at a time: `text-zinc-500` here,
`text-[12.5px]` there, a hand-tuned `shadow-[…]` somewhere else. Each choice
was fine on its own; together they are why screens feel slightly unrelated,
and why a theme (Kraft, Ink, the Settings colours) changes only part of the
app. Two code surveys in December 2026 counted thousands of these, and found
that `--destructive` was used by about 230 classes before it existed, so
error text rendered with no colour at all.

The look itself is not what this contract fixes. It keeps today's look and
makes it one look: once every screen reads the names, changing the look is a
change to one file.

## Simple first

A screen is as simple as it can be without losing anything a person can do. Before
adding a button, a line, a heading or a word, look whether a colour, a place or what
is already there says it. When two things say the same, one goes. What only a screen
reader needs stays in the label.

## Plain elements

What a bare `button`, `img`, `iframe` or `video` looks like before a class is `frontend/src/themes/elements.css`:
a button is `inline-flex` and answers at once, a picture has the small corner. Every rule there names only an element, so any class
wins. Never import someone else's whole theme: until 2026-12-24 one written for Obsidian (330 KB) reached in by
accident, eased every plain button for a third of a second and hid the lines between table rows.

## The names

| Need | Use | Not |
|---|---|---|
| text, secondary text | `text-foreground`, `text-muted-foreground` | `text-zinc-500`, `text-gray-600` |
| surfaces | `bg-background`, `bg-card`, `bg-muted`, `bg-accent`; plus the six below | `bg-zinc-100`, `bg-[#f5f5f5]` |
| lines | `border-border` (the default), `divide-border`; a fainter row line is `border-border/60` | `border-gray-200`, `border-[#EFEFF2]` |
| a link | `text-link`, `hover:text-info-strong` | `text-sky-700 dark:text-sky-400` |
| status | `success`, `warning`, `destructive`, `info` (running, selected, focus), each in four steps, below | `text-red-600`, `bg-emerald-50`, `border-amber-300` |
| a chart's axis, grid and series, the heatmap, the graph | `chartPaletteBlock.ts` ([themes.md](../reference/blocks/themes.md), "Charts and the graph") | `rgba(148,163,184,0.7)` |
| a category (a tag, a kind of thing) | `tone-blue`, `indigo`, `violet`, `fuchsia`, `rose`, `orange`, `brown`, `lime`, `teal`, `cyan`, `slate`, in the same four steps: `text-tone-violet` | `text-violet-700 dark:text-violet-300` |
| font size | `text-nano` 9px, `micro` 10, `caption` 11, `label` 12 (both 13 on the iPhone), `body` 13, `reading` 14, `title` 15, `lead` 16, `section` 17, `heading` 20, `page` 24, `display` 26, `hero` 40 (and `mini` 7, for a number drawn inside an icon); Tailwind's `text-3xl` / `4xl` between them | `text-[11.5px]` |
| shadow | `shadow-hairline` (a 0.5px edge), `card-over` (a card under the pointer), `edge` (a sidebar's or pinned column's side), `lift` (the picked part of a switch), `float` (a popover or toolbar), `menu` (a menu with its own edge), `modal` (a dialog), or `shadow-sm` / `md` / `lg` | `shadow-[0_6px_24px…]` |

Single-purpose shadows: `page` (a PDF page), `knob` and `swatch` (a marker,
a colour dot), `inset-top` and `inset-both` (an opened row), `drop-before` and
`drop-after` (where a dragged row lands), `picked` (something selected), `halo` (a lit box), `book` (a cover).

**The four steps of a status or category.** The same step is right in light and
dark, so no `dark:` partner is written:

| Step | For | Example |
|---|---|---|
| plain | text on the page | `text-success`, `text-tone-teal` |
| `-strong` | text on its own pale fill | `bg-warning/10 text-warning-strong` |
| `-vivid` | a dot, bar, ring, icon; with an alpha, a soft fill or line | `bg-success-vivid`, `bg-info-vivid/10`, `border-warning-vivid/50` |
| `-solid` | a fill under white text | `bg-tone-teal-solid text-white` |

Never put white text on a plain step: it turns pale in dark mode.

**The six other surfaces:** `sheet` (a white page, near black in dark),
`ground` (what sheets lie on), `band` (an opaque row strip that covers what
scrolls under it), `raised` (the picked part of a switch), `glass` (a floating
toolbar, as `bg-glass/85` with a blur) and `ink` with `text-ink-foreground`
(dark in both modes: tooltips, consoles). On `ink`, `foreground` and
`muted-foreground` are wrong: they follow the theme and the surface does not.

**At night a surface is told by its step, not by a shadow:** page (`background`, `ground`, `sheet`), then `card`,
then `control` and `muted`, then `popover`, then `raised`. `tests/themeContrast.test.ts` holds the least step between
them in every theme (1.15 for a card on its page; it was 1.08 in Classic until 2026-12-23, and a card melted into the
page). What is read (a note, a document viewer, the Feed) lies on `paper`, between the page and a card, and so do the heads that
stick to it. So a card is `bg-card`, never `bg-sheet`; a button, a field or a resting chip is `bg-control`, with
`bg-control-over` and `bg-control-press`. Never lift a surface with a `dark:` colour of your own.

**The themes.** Classic (the default), Kraft, Ink and Moon
(`uiThemeBlock.ts`; a person picks one in Settings). A theme is one file,
`frontend/src/themes/named/<id>.css`, that gives **every** name a value, light and
dark; `tests/themeNames.test.ts` fails when it leaves one out, when another file
sets one, or when a fixed grey is back in the shell. A screen never asks which
theme is on, and a theme never names the Mac app. Which name is which surface, and
how to make a theme: [themes.md](../reference/blocks/themes.md). Moon takes its colours from the Home scene: navy from
the night sky, text from the suit, blue from the visor; by day a light page in
a window of that navy (rail, sidebars, top bar). The creature's orange is not a name, so it cannot be mistaken
for a warning. `frontend/tests/themeContrast.test.ts` works out every theme's
contrast, light and dark: 4.5:1 for text, 3:1 for a focus ring, and that what is
selected stands out from what it lies on. A new theme is
checked by being in the list.

**What is selected** has two looks, from `units/ui/selectedStyleBlock.ts`: where you are,
and which item is open or picked. Never a solid block of the text colour: that is the main
action button's, and only its.

| Where | Class | Look |
|---|---|---|
| a rail icon, a sidebar row, the explorer's open file, the top tab | `SELECTED_ROW_CLASS_BLOCK`, `SELECTED_FILE_CLASS_BLOCK`, `SELECTED_TAB_CLASS_BLOCK` | **a white tile with dark text, by day and at night** (`bg-tile`; Kraft's own cream). By day a hairline and a soft shadow show it, a little firmer in Classic and Kraft; at night the fill does, with no shadow |
| a switch's picked choice | `SELECTED_CLASS_BLOCK` | a raised surface: `raised` with `shadow-picked`; in the dark a lighter fill, no shadow |
| the item that is open or picked, in a list, a table, a tree in a dialog or a set of cards | `SELECTED_ITEM_CLASS_BLOCK` | the tile's family: raised (`bg-picked`, white by day, at night a step above a card) with a thin line in the accent the person chose |
| a filter that is on, among others ("Unread", "By theme") | `filterChipClassBlock(on)` | a pale `info` chip; a grey one when off |

The line of a picked item is drawn over it (`.ltm-picked` in `themes/selection.css`), so it moves
nothing, takes no room and is not cut off by the panel; a table's row has it round the whole row. The
whole look is set in that one place. A row under the pointer is a quiet grey, a card gets a slightly
firmer edge: a hover never looks like selected, and a picked one does not change under the pointer.
A highlight that the arrow keys move in a menu or a pick dialog is a hover (`bg-accent`).

A tile carries `ltm-tile`: inside it every colour name has its light value, at night
too (`themes/selection.css`, `themes/tones.css`), so a count, a dot or an icon in a
selected row reads without a rule of its own. Do not put a `dark:` colour in one.

The only colour on the open file's tile is its number's disc, or its icon: the colour
picked in Settings, else the Mac's accent, brought down just far enough for a white
digit (`--selected-accent-solid`). Yellow stays bright and takes a dark digit, since a
dark yellow is mud.

Anurag chose the tile for every theme on 2026-12-17, after seeing a grey fill, flat
tints and solid black and white in its place, and the white one for the dark after
seeing it beside a lighter grey. A tint of the accent under the whole file row was
tried the same day and turned down. If it hardly shows somewhere, firm up
its edge (`--shadow-picked-row`), not the ground under it.

**A hover label or card** ends with the hover, however that ends. Labels are
`units/ui/tooltip.tsx`, a card at the cursor is `CursorTooltipBlock`; anything else
that opens on a hover calls `useHoverGoneBlock(open, close)`. It closes when the
pointer leaves the window or enters an embedded page, when the window loses focus or
is hidden, on a scroll under it and on a key. A label opens for the pointer or for
Tab, never for focus the program moved. `tests/hoverLabel.test.tsx` has each case.

The label is semibold and the icon takes the text colour, so it never rests on
colour alone. No mark or line on the edge: four of them on one screen read as
stray brackets (2026-12-17). A scrolling list clips sideways as well as up and
down: give one that holds a raised row at least 4px of its own padding on all
sides (`-mx-1.5 px-1.5` moves nothing), or the shadow is sliced flat. Where the row is only as wide as its words, wrap
them in `KeepWidthBlock`, so going semibold moves nothing. Focus has its own
ring, all the way round (`FOCUS_RING_CLASS_BLOCK`).

Half-pixel sizes go to the nearest step. When a step really is missing, add
it to `tailwind.config.js` and to this table; do not write a one-off.

**Palette files.** Six files are many colours on purpose, and the check skips
their colours (not their sizes or shadows): `tagBlock.ts` (tag colours, hashed
from the name), `chipColorBlock.ts` (chip colours), `boardPaletteBlock.ts`
(the canvas boards' fills, sampled from Freeform),
`settingsThemePreviewPaletteBlock.ts` (Settings ▸ Appearance: the selection colours; the
themes' pictures are painted with the themes' own names), `chartPaletteBlock.ts` (charts, heatmap, graph: data has its own
colours, the same in every theme) and
`connectionMarkPaletteBlock.ts` (Settings ▸ Accounts: each service's mark in its
own colours, so Claude, OpenAI, GitHub and Google are told apart at a glance). A palette file is plain data
in a `.ts` file, starts with the line `// style-drift: palette`, and is named
here; a test fails if it is not. Reach for the `tone-` names first, and for
`chartPaletteBlock.ts` when it is a chart: a new chart does not bring a palette of its own.

## Buttons

Every button is `Button`, or `IconButtonBlock` when it is only an icon (`units/ui/`). Round (`rounded-press`) means it can be
pressed, so a button and a chip are capsules and nothing else with words is. The fills and edges are in `themes/buttons.css`.

| Kind | Write | For |
|---|---|---|
| main | `<Button>` | the one main thing of a view |
| ordinary | `variant="outline"` | every other button with words, Cancel too |
| delete, last step | `destructive` | in the dialog that asks |
| remove | `variant="outline" destructive` | anywhere else |
| Done | `variant="accent"` | only the one button that ends a mode in a bar: filled with the person's accent. The main action of a page or a dialog stays near-black |
| link | `variant="link"` | words that only lead somewhere |
| only an icon | `IconButtonBlock` | bars and rows; bare until it is touched |

- **Every button with words has an edge or a fill** (2026-12-23). There is no `ghost`.
- **Heights** are the fields': `sm` 28px, `md` 32px (the usual one), `lg` 36px. Buttons that stand together have one height.
  Never a height, a corner or a text size by class. Not `ltm-touch-target` either: it is 36px on the Mac too.
- **States** come with it: over, pressed, disabled (no fill, faint words and a faint edge, so it is never taken for one that works; its `title` still shows), `on` for a toggle,
  `busy` (held at once, cannot be pressed again and keeps the focus; after 0.3 s a spinner in place of its icon, at the same width, with `busyLabel` where words help) and `done` ("Copied", with a tick).
- `tests/button.test.tsx` holds the behaviour, `tests/themeContrast.test.ts` the colours in every theme.

## Corners: by what a thing is

`rounded-press` (round) for a button and a chip. `rounded-control` (10px) for what is typed in or picked: a field, a row, a
selected tile. `rounded-panel` (14px) for what holds them: a card, a list, an opened
menu's frame. `rounded-dialog` (18px) for a dialog. What lies inside has the smaller
corner; Tailwind's `rounded-lg` and `rounded-xl` are the same 12px here. `rounded-label` (6px) for a label, `rounded-tab` (6px) for
a tab in a strip, `rounded-full` for dots and avatars, `rounded` for a checkbox.

## Labels and chips

Round ends mean it can be pressed; a square corner only says something. One exception, chosen when conversations were drawn
(2026-12-23): the day over the messages of a conversation is a heading in a pill on its line (`ConversationBlock`).

- **It only says something** (a state, a kind, a tag, a count): `ChipBadgeBlock`, a small square corner (`rounded-label`), 22px (`md`) or 18px (`sm`), in a `tone` by meaning: `neutral`, `info`, `good`, `warning`, `bad`; a category colour is for a kind, never for a state. The words, or an icon with them, say it without the colour.
- **It is pressed** (a filter, a chip with a menu, a thing to take away): `ChipBlock`, a capsule (`rounded-press`) of 28px or 24px. At rest it has a pale fill and a bordered button's edge (`shadow-press-edge`), so it shows without a hover that it can be pressed. One that only opens a menu to pick from (Me, All, 7d) may stand without edge and fill (`clear`): its arrow says what it is, and an edge is kept for what does something when pressed. On is `ltm-on` (`themes/selection.css`), a pale fill of the accent the person chose, with a check as well as the colour; the width does not change. A disabled chip looks as a disabled button does: no fill, faint words, a faint edge.
- **At night** a tint has more colour and light than by day (`ltm-tint`, the `--night-…` values in `themes/tones.css`), or amber turns brown and green black. A component writes no `dark:` for it.
- `tests/themeContrast.test.ts` measures all of it in every theme.

## Tabs, a segmented control or chips

Ask what changes when it is pressed:

| What changes | Use | Look |
|---|---|---|
| **where you are**: another sheet, another page of the same record. There can be many, and the person may add one | `ViewTabsBlock` | separate tabs, the picked one raised and bold, the others flat with a fine edge, their words at full strength (faint words mean switched off) |
| **the whole of a page, a pane or a sheet**: another view of the one thing its header names (a topic's conversation, record and files) | `tabs` on `PageHeaderBlock` | words on the header's own hairline, the picked one darker with a line under it |
| **one setting**, out of two to five fixed choices that all show: a range, list or grid | `WorkspaceSegmentedBlock` | one track, the picked choice raised in it |
| **what is left in a list**: each is on or off by itself, and several can be on | `ChipBlock` | capsules, a check on what is on |

Both looks of a tab are one piece (`ViewTabsBlock`, `look`), so the keys, touch and scrolling are the same. Underlined only
in a header, over all that it changes; raised wherever something else shares the page with what the tabs change. Never both
in one header, and never a row of underlined words made by hand.

Round ends mean it can be pressed; a tab shows where you are, so it has a tab's corner (`rounded-tab`, 6px), and so
has the "+ Sheet" that ends a strip.

## Cards: one, with its states

A card is `WorkspacePanelBlock`; a thing with a name, a line about it and small facts is `InfoCardBlock`, which stands
on it. A piece that must draw its own element (a dragged `article`, a card with buttons in it) takes `panelClassBlock()`.
Never a corner, an edge and a fill by hand.

| State | Look |
|---|---|
| rest | `bg-card`, `rounded-panel`, `shadow-hairline` |
| over (only when a press does something) | `shadow-card-over`: a slightly firmer edge, quieter than the picked one |
| pressed | `bg-muted` and a hair smaller |
| picked (`picked`) | `SELECTED_ITEM_CLASS_BLOCK`: raised, with a thin line in the accent the person chose, and `aria-current` |
| keyboard focus | the ring, 2px off the card, so it shows on a picked one too |
| dragged (`dragged`) | the place it left, at 40% |

A box inside a card is `quiet`: `bg-muted/60`, `rounded-control`, no edge. Padding is 16px, 12px in a dense page.
Rightly different: a sheet of paper (PDF, ink, a book's cover), the canvas boards' cards, a menu or a chart's
tooltip (`ltm-popover`), a field, a coloured notice (`BannerBlock`).

## Fields, focus and pressed

How each behaves follows Apple's guidelines ([APPLE-HIG.md](APPLE-HIG.md)); here is how it looks.

- **A field** is `InputBlock`, `TextAreaBlock`, `NativeSelectBlock` or `PasswordInputBlock` (`units/ui/ControlsBlock.tsx`), or a `FieldsBlock` field built on them. Never a plain `<input>`, `<textarea>` or `<select>`: `tests/plainControls.test.ts` fails on one. At rest a hairline (`border-input`) on the card colour; hovered a firmer edge; focused the accent's border with a 3px halo (`ring-ring/20`), after a click too; wrong (`aria-invalid`) a red edge and halo, the message under it. Heights 28, 32, 36px (`controlSize` `sm`, `md`, `lg`); 16px text on a touch screen. A field with no frame (a title, a cell, a find bar) is `bare`.
- **Focus** for anything that is not a field shows only while moving with the keyboard: `focus-visible:` classes and the outline in `themes/focus.css` wait for `data-keyboard-nav`, which only Tab and F6 set. It is the accent the person chose (`ring`, which is `--accent-line`: held to 3:1 on every ground in every theme), never the text colour: a near-black ring after a click was the black flash (2026-12-22). Never write `focus:ring-…` on a button or row; use `FOCUS_RING_CLASS_BLOCK`.
- **On** (a ticked box, a picked radio, a switch, a slider's fill, a picked day) is `--control-on` (`bg-control-on`), the accent. Checkbox, radio, slider and colour well are drawn by `themes/controls.css` (`ltm-check`, `ltm-radio`, `ltm-range`, `ltm-color`), which `InputBlock` adds by `type`.
- **Pressed** is a step darker or smaller (`active:`), on every control that has a hover; a hover alone is not a press.
- **The pointer** is the arrow over every control (`tests/pointerCursor.test.ts`).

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

## Motion

Things open once, in 140 to 190ms, with opacity, `scale` and `translate` only
(`themes/motion.css`), and not at all with reduced motion. A dialog grows from where it
was asked for (`ltm-opens` with `useOpensFromBlock`), a menu from the corner it hangs
on (`ltm-popover` does it), a side panel from its edge. Under them lies `ltm-scrim`, a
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

## The check

`frontend/tests/styleDrift.test.ts`, part of `npm run check`, counts eight
kinds per file: fixed greys, fixed status colours, pixel font sizes, hex
values, one-off shadows, labels in capitals, buttons made by hand (a rounded `<button>`
with its own fill, edge or padding; a row, a tab or a menu item is something else that is
pressed and does not count) and labels drawn by hand (a `<span>` with its own fill and
rounded corner around words: use `ChipBadgeBlock`, or plain quiet text)
(`frontend/scripts/style-drift.mjs`). It compares
them with `frontend/tests/styleDriftBaseline.json`:

- **A count rose, or a new file has any:** use the names above.
- **A count fell:** run `npm run style:tighten` in `frontend/` and commit the
  baseline, so the count cannot creep back.

The baseline only goes down. Never raise it to make a change pass. Do not
add a file to it by hand either. The private folder
(`personal_extension/thinkingspace-personal`) is a separate repository and is
not counted here: it has its own guard and baseline in its `tests/`, run by
the same `npx vitest run` (`style-drift.mjs --root <folder> --baseline <file>`).

`npm run style:drift` prints the totals and the files with the most.

`npm run style:migrate -- --write` does the swaps that keep the look by
itself: the six named pixel sizes, and a fixed grey, status colour or shadow
that comes with its own dark partner in the same class string
(`text-zinc-500 dark:text-zinc-400` becomes `text-muted-foreground`). What it
leaves (a lone grey, an odd size such as `text-[10.5px]`) changes how dark mode
or a theme looks, so a person picks the name. `--judged` applies the names
picked once for every screen (2026-12-17): a lone grey by its shade (400 is
`muted-foreground/70`, 500–600 `muted-foreground`, 700–900 `foreground` at
80/90/100), the black selected pill as `bg-foreground text-background`,
status text and soft fills as `success`/`warning`/`destructive` with their
alpha, a pale box (`bg-red-50`) as `/10`, a half-pixel size to the nearest
name. `--tones` (the same day) applies the rest: links, status dots, category
hues, always-dark fills, white sheets, the Mac hex greys, the gap boards' hex
colours and every odd size and shadow, from the tables in the script. Read the
diff after it: a class split over two strings keeps its dark partner, and a
pale fill on something that floats must become opaque by hand. Pass a folder to
run it on the private repository, `--skip=<regex>` to leave files alone.

**A menu, a list that opens, a card under the pointer** is `ltm-popover`
(`themes/popover.css`) plus its radius and padding, never its own fill, border
and shadow. In the dark a shadow does not show, so the surface is lighter than
the page and has a hairline, and what is hovered or picked in it is lighter
again. A new dark theme sets `--popover`; `tests/themeContrast.test.ts` checks it.

A line that is cut off at the right (`truncate`, `line-clamp-*`) never has
`leading-none`, its own or a parent's: the box hides the bottoms of g, y and p
too. Our named sizes set no line height, so `leading-tight` or more goes with
them (`tests/clippedText.test.ts`).

`cn()` (`frontend/src/lib/utils.ts`) must know every named font size and
shadow, or tailwind-merge reads `text-body` as a colour and drops it beside
`text-muted-foreground`. A new name goes in `tailwind.config.js` and in `cn()`;
`frontend/tests/cnNamedStyles.test.ts` fails until both have it.
