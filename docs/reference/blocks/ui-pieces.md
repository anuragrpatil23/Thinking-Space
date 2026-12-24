# The look of the pieces

**Open when:** touching a theme's selected look, a hover label, a button, a corner, a label or chip, tabs, a card, a field, or focus.

The rules, one line each, and the tables of names are in [UI-STYLES.md](../../contracts/UI-STYLES.md). This is the whole of each, moved here word for word on 2026-12-24.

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

## Themes, what is selected, hover labels

**The themes.** Classic (the default), Kraft, Ink and Moon
(`uiThemeBlock.ts`; a person picks one in Settings). A theme is one file,
`frontend/src/themes/named/<id>.css`, that gives **every** name a value, light and
dark; `tests/themeNames.test.ts` fails when it leaves one out, when another file
sets one, or when a fixed grey is back in the shell. A screen never asks which
theme is on, and a theme never names the Mac app. Which name is which surface, and
how to make a theme: [themes.md](themes.md). Moon takes its colours from the Home scene: navy from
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
| a filter that is on, among others ("Unread", "By theme") | `ChipBlock` with `on` (below) | the accent the person chose, with a check; an edge and a pale fill when off |

The line of a picked item is drawn over it (`.ltm-picked` in `themes/selection.css`), so it moves
nothing, takes no room and is not cut off by the panel; a table's row has it round the whole row. The
whole look is set in that one place. A row under the pointer is a quiet grey, a card gets a slightly
firmer edge: a hover never looks like selected, and a picked one does not change under the pointer.
A highlight that the arrow keys move in a menu or a pick dialog is a hover (`bg-accent`).

A tile carries `ltm-tile`, and `themes/selection.css` paints it in the style picked in Settings >
Appearance (`selectionStyleBlock.ts`, an attribute on the page): Automatic, white by day and the theme's
`raised` grey at night; White, also at night; Flat, a grey without a shadow made of the ground it
lies on; Colour, the selection colour at one fixed lightness, which
also fills a picked item. By day one grey for all was tried as the default and is worse than the white tile: dull in
Classic, dirty in Kraft and Moon. In a white tile every colour name has its light value, at night too
(`themes/tones.css`); on grey and on colour a tone takes its strong step. So a count, a dot or an icon in
a selected row reads without a rule of its own. Do not put a `dark:` colour in one.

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

How each behaves follows Apple's guidelines ([APPLE-HIG.md](../../contracts/APPLE-HIG.md)); here is how it looks.

- **A field** is `InputBlock`, `TextAreaBlock`, `NativeSelectBlock` or `PasswordInputBlock` (`units/ui/ControlsBlock.tsx`), or a `FieldsBlock` field built on them. Never a plain `<input>`, `<textarea>` or `<select>`: `tests/plainControls.test.ts` fails on one. At rest a hairline (`border-input`) on the card colour; hovered a firmer edge; focused the accent's border with a 3px halo (`ring-ring/20`), after a click too; wrong (`aria-invalid`) a red edge and halo, the message under it. Heights 28, 32, 36px (`controlSize` `sm`, `md`, `lg`); 16px text on a touch screen. A field with no frame (a title, a cell, a find bar) is `bare`.
- **Focus** for anything that is not a field shows only while moving with the keyboard: `focus-visible:` classes and the outline in `themes/focus.css` wait for `data-keyboard-nav`, which only Tab and F6 set. It is the accent the person chose (`ring`, which is `--accent-line`: held to 3:1 on every ground in every theme), never the text colour: a near-black ring after a click was the black flash (2026-12-22). Never write `focus:ring-…` on a button or row; use `FOCUS_RING_CLASS_BLOCK`.
- **On** (a ticked box, a picked radio, a switch, a slider's fill, a picked day) is `--control-on` (`bg-control-on`), the accent. Checkbox, radio, slider and colour well are drawn by `themes/controls.css` (`ltm-check`, `ltm-radio`, `ltm-range`, `ltm-color`), which `InputBlock` adds by `type`.
- **Pressed** is a step darker or smaller (`active:`), on every control that has a hover; a hover alone is not a press.
- **The pointer** is the arrow over every control (`tests/pointerCursor.test.ts`).
- What a screen reader finds its way by: a `DataTableBlock` is called by its first three headings, since it has no title of its own; a task's box in a note is "Task" (`rehypeNameTaskBoxesBlock`; its words follow it); Thinking Space and New note have a heading that is not drawn (`AppRoutesBlock`).

## Plain elements: why no theme of someone else's

Until 2026-12-24 a theme written for Obsidian (330 KB) reached the app by accident. It eased every plain button for a third of a second and hid the lines between table rows. What the app wants of a bare element is in `themes/elements.css`, and names only the element.
