# UI Styles Contract (Enforced)

Every screen uses the app's named styles. A colour, font size or shadow is
chosen once, in `frontend/src/themes/named/` (each theme's colours), `frontend/src/index.css`
(what all themes share) and
`frontend/tailwind.config.js` (the names), and screens use the names.

Each line is a rule. The whole of a heading, with its tables: up to "Fields, focus and pressed" in [ui-pieces.md](../reference/blocks/ui-pieces.md), from "States and edges" on in [ui-words-and-waiting.md](../reference/blocks/ui-words-and-waiting.md). Read the heading you are about to touch.

## Simple first

- As simple as can be without losing anything a person can do. When two things say the same, one goes.

## Plain elements

What a bare `button`, `img`, `iframe` or `video` looks like before a class is `frontend/src/themes/elements.css`:
a button is `inline-flex` and answers at once, a picture has the small corner. Every rule there names only an element, so any class
wins. Never import someone else's whole theme: until 2026-12-24 one written for Obsidian (330 KB) reached in by
accident, eased every plain button for a third of a second and hid the lines between table rows.

## The names

- Colours, font sizes and shadows come from the names (tables below), never a fixed grey, pixel size or one-off. A missing step goes into `tailwind.config.js`, `cn()` and the table.
- White text goes on a `-solid` step, never a plain one. Write no `dark:` partner, and never lift a surface with one.
- A card is `bg-card`, never `bg-sheet`; a button, a field or a resting chip is `bg-control`. On `ink`, `foreground` is wrong.
- A theme gives every name a value. A screen never asks which theme is on; a theme never names the Mac app.
- Contrast in every theme: 4.5:1 for text, 3:1 for a focus ring.
- What is selected uses `selectedStyleBlock.ts`, never a solid block of the text colour. Hover never looks like selected. No `dark:` colour in an `ltm-tile`, no mark on the edge.
- A hover label ends with the hover: `tooltip.tsx`, `CursorTooltipBlock` or `useHoverGoneBlock`. It never opens for focus the program moved.
- A menu, an opening list or a card at the pointer is `ltm-popover`, never its own fill, border and shadow.
- Cut-off text never has `leading-none`.
- Many colours on purpose live only in a named palette file. A new chart uses `chartPaletteBlock.ts`.

## Buttons

- Every button is `Button` or `IconButtonBlock`; every one with words has an edge or a fill. Never a height, corner or text size by class.
- Buttons that stand together have one height. One main button in a view; `accent` only for the Done that ends a mode.

## Corners: by what a thing is

- `press` for what is pressed, `control` for what is typed in or picked, `panel` for what holds them, `dialog`, `label`, `tab`. Inside is smaller.

## Labels and chips

- Round ends mean it can be pressed: `ChipBlock`. A square corner only says something: `ChipBadgeBlock`, whose words or icon say it without the colour.

## Tabs, a segmented control or chips

- Where you are: `ViewTabsBlock`. The whole of a page: `tabs` on `PageHeaderBlock`. One setting: `WorkspaceSegmentedBlock`. What is left in a list: `ChipBlock`. Never both looks of a tab in one header.

## Cards: one, with its states

- `WorkspacePanelBlock`, `InfoCardBlock` or `panelClassBlock()`, never a corner, an edge and a fill by hand. A box inside a card is `quiet`.

## Fields, focus and pressed

- A field is a `ControlsBlock` or `FieldsBlock` piece, never a plain `<input>`, `<textarea>` or `<select>`.
- Focus shows only while moving with the keyboard (`FOCUS_RING_CLASS_BLOCK`, never `focus:ring-…`); a field shows it always.
- On is the accent. What has a hover has a pressed look. The pointer is the arrow.

## States and edges

- What shares a row shares a height and a middle or baseline. A title, its note and its footnote start at the panel's left edge; the names of a list start at one edge.
- A select is `NativeSelectBlock`, with no background image or `appearance` set on it.
- A mark before a number does not slide with its digits. A number on a tint takes the ink that reads on it (`darkInkReadsBetterBlock`).
- A table: headings on `ltm-table-head`, never a grey strip; no underline or "Open" button on a row; no scroll bars; one border on a cell being changed; cards on the iPhone.
- What names a row is `TableNameCellBlock`. A second line never repeats the first.
- Only a table and its chart turn. Words on a chart never lie behind a bar. A strip wider than its place opens where something is.
- "None yet" only once the reading is done. A tab is named after its page.

## What pops up over the page

- Only errors. A save, sync or post that failed is never only a warning: say it where it happened, or with `tellFailureBlock`.

## Words, dates and times: one way to write each

- Use the `formatTab…Block` for each. Whole words, sentence case, "…". Delete comes last in a menu, after a line.

## Moments: one small picture

- Clawd comes from `StateBlock.tsx`, never by hand, and never in a `compact` state, a working list or an error.

## Waiting, and how it ends

- Say what is being done, never only "Loading". Under 0.2 s show nothing but keep the room. A bar only for a wait whose share can be known. An error is plain words and a way to try again.
- **Hand on the message as it is.** `ErrorStateBlock`, `BannerBlock`, a failed `StateLineBlock` and `showTabErrorNoticeBlock` put a system's words into a person's (`errorWordsBlock.ts`). A case it lacks is one line there, never a second translation in a screen.
- **"None yet" is only said after a good read.** A list that could not be read says so, with a way to try again and no "Add".
- A wait of `LoadingStateBlock` says after fifteen seconds that it is long (`.ltm-waiting-long`, no timer). A folder that cannot be read at all is one banner over the app (`App.tsx`, from the sync's last error).

## Motion

- Things open once, 140 to 220 ms, and are gone at once. With reduced motion nothing moves: one rule in `themes/motion.css` stops every transition. Nothing loops, nothing moves because of data.

## Type: four levels

- `page`, `section`, `group`, `label`, by their piece or `HeadingBlock`. Under 12px only a true detail; never capitals; `tabular-nums` for numbers that change.

## Icons: one for each meaning

- A thing the app names is `APP_ICONS.<meaning>`, changed only in the store; other icons are free.

## The check

- The style-drift baseline only goes down. Never raise it, never add a file to it by hand.

## Why, and the details

### The names, in full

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

### The check, in full

`frontend/tests/styleDrift.test.ts`, part of `npm run check`, counts eight
kinds per file: fixed greys, fixed status colours, pixel font sizes, hex
values, one-off shadows, labels in capitals, buttons made by hand (a rounded `<button>`
with its own fill, edge or padding; a row, a tab or a menu item is something else that is
pressed and does not count) and labels drawn by hand (a `<span>` with its own fill and
rounded corner around words: use `ChipBadgeBlock`, or plain quiet text)
(`frontend/scripts/style-drift.mjs`). It compares
them with `frontend/tests/styleDriftBaseline.json`:

- **A count rose, or a new file has any:** use the names above.
- **A count fell:** `npm run check` saves the lower one itself and says so in a
  line, so it cannot creep back. Commit the baseline with your change.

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
