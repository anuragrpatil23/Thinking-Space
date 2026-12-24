# UIKit: the tab, its pages and typing

What a tab is made of on screen: its frame, pages, panels, buttons, fields, questions, and what it says while it loads or when something breaks. Tables, lists and charts: [uikit-tables.md](uikit-tables.md). Boards: [uikit-boards.md](uikit-boards.md).

Everything on this page comes from UIKit: `import { TabPageBlock } from '@/kit/UIKit'`. The other kits, and which piece answers which need: [the map](../KIT.md).

**UIKit here is Thinking Space's own, imported from `@/kit/UIKit`. It is not Apple's UIKit, which only the Swift files in `frontend/ios` use (`import UIKit`).**

On this page: [The tab itself](#the-tab-itself), [Pages and panels](#pages-and-panels), [Buttons and typing](#buttons-and-typing), [Asking and floating](#asking-and-floating), [Labels, colours and icons](#labels-colours-and-icons), [Nothing to show, still loading, something broke, done](#nothing-to-show-still-loading-something-broke-done), [Numbers and days in words](#numbers-and-days-in-words).

## The tab itself

### Declaring it

| Piece | What it is |
|---|---|
| `definePersonalTabBlock` | What `tab.tsx` default-exports: `{ id, label, icon, description, load, order, dataFolders, settings, accounts, sync, widgets }`, and the rarer ones below the table. `id` must equal the folder's name. `load` is `() => import('./…TabOrch')`. `dataFolders` is optional: other vault folders the tab keeps files in, each `{ path, indexed }` (a `TabDataFolderBlock`; more in [DataKit](datakit.md#files-of-any-kind)). `settings` is optional too: `() => import('./…SettingsOrch')`, the tab's own page in Settings under "Your tabs" (see [The tab's page in Settings](#the-tabs-page-in-settings)), and `settingsRows` names its rows for Settings' search: `[{ label, words }]`. `accounts` is `() => import('./…AccountsOrch')`: the tab's keys and sign-ins, shown on Settings ▸ Accounts. |
| `personalTabRouteBlock` | The address of a tab, from its id (`/tab/<id>`). Rarely needed. |
| `PersonalTabManifestBlock` | The type of that object. |
| `TabWidgetBlock`, `TabWidgetPropsBlock` | One small live card the tab offers for Home, in the manifest's `widgets`: `{ id, name, says, size, minSize, load }`, and what its component is given: `width`, `height`, `openTab(place)`. The person adds it with "Add widget…" on the canvas. It loads when its card is seen; one that fails says so in its own card. Its `id` is written into their canvas, so it never changes. Read what the tab reads, again when Home is shown (`useRouteActivityListenerBlock`), with no timer; show more in a bigger card with a container query. |
| `WidgetGlanceBlock` | The inside of a widget that says one thing: a title, a figure, a line, a few names; a press opens the tab. |
| `TabFindBlock`, `TabFindItemBlock` | What the file named in `find` answers with, and one thing in it: see [What ⌘K finds in a tab](#what-k-finds-in-a-tab). |
| `ExampleTabBlock`, `ExampleFilesBlock`, `ExampleFileBlock` | For a tab the app itself ships as an example: the manifest's `example` field, the function that makes its made-up files, and one such file. Not for a person's own tab ([EXAMPLES.md](../EXAMPLES.md)). |

A tab never mounts, hides, shows or unmounts itself: the app does it for every tab the same way ([switching-places.md](../../reference/blocks/switching-places.md)). It stays mounted, hidden, after you leave it (with the last few places visited, or always with `keepMounted`), so going back is instant and its state and scroll are as they were; the switch is an instant swap. It hears when it is shown or hidden through `useRouteActivityBlock` or `useRouteActivityListenerBlock`. While hidden it is not drawn and cannot navigate; a timer of its own pauses if it is `useVisibleIntervalBlock`. Start no other timer or loop; a window key listener checks `useRouteActivityListenerBlock`. The kit's sheets and dialogs hide with the tab, and its data hooks keep its data fresh while hidden.

Rarer things `tab.tsx` may say, each for a need most tabs do not have:

| Field | Use it when |
|---|---|
| `iconText` | one to three letters or an emoji say it better than any icon: drawn in the rail in place of `icon`, which may then be left out |
| `order` below 0 | the tab is where the person starts their day: it sits near the top of the rail, right after New Note, instead of after the app's own pages |
| `keepMounted: true` | the page is slow to open and is come back to all day: once opened it is never let go, outside the few places the app keeps anyway ([switching-places.md](../../reference/blocks/switching-places.md)), at the cost of its memory for as long as the app is open. |
| `formerAddresses` | the tab moved: `['/old-name']` keeps links, open app tabs and its place on the rail working |
| `formerNameSettings` | the tab's name and icon were once kept in the app's preferences file (`ui.json`): what they were called there, so a name chosen then still counts |
| `feedAddress` | the tab shows the Feed itself: links to the Feed then open there. With `show=page` in it, the iPhone opens the page and not the tab's list |

### What ⌘K finds in a tab

`find: () => import('./find…Orch')` in `tab.tsx` lets the app's search find the tab's things by their words. The file's default export reads them and answers with a `TabFindBlock`:

```ts
export default async function findBooksOrch(): Promise<TabFindBlock> {
  const { records } = await loadTabRecordsOrch(books)
  return {
    items: records.map(book => ({ title: book.title, description: book.author, text: book.body, at: book.updated, place: { kind: 'book', id: book.id } })),
    recordFolders: [books.folder],
  }
}
```

- Each `TabFindItemBlock` has a `title`, and optionally a `description` (where it belongs, shown under it), `text` (what else it is found by) and `at` (when it last changed). `place` is where the tab opens: the value it keeps with `useTabPlaceBlock`.
- `recordFolders` are the folders whose files are these same things. ⌘K then shows the thing and leaves out its file, which it would otherwise find as a note. Everything worth finding in those files must be in `text`.
- The file is fetched and run at the first letter typed in ⌘K, once each time ⌘K is opened. So it works for a tab that was never opened and costs the start nothing. It must not import the tab's page, and it asks nothing of the web: it answers with what is on this device.
- Of a note and a thing that match equally well, the note comes first. A tab hidden from the rail is not asked.
- Worth it for things with a name the person remembers (a book, a topic, a project). Not for rows of a log.

The reading list starter shows it.

### Its frame, and where it is

| Piece | What it does |
|---|---|
| `TabWorkspaceBlock` | Always. It is the tab: the sidebar, the grey ground, the notices, the top bar's sidebar button, the iPhone's list-then-page flow. Props `tab` (the id), `title`, `sections`, `sidebarFooter`, `isSidebarWide` (for rows that are read, like questions, not names), `inspector` (a column at the right for what is selected on the page). With no `sections` there is no sidebar, only the page. **Not for:** Nesting. One per tab. |
| `WorkspaceNavSectionBlock` | The type of one sidebar section: `{ id, label, trailing, items, empty, groups }`. `items` are the views (each a `WorkspaceNavItemBlock`: `id, label, icon, detail, trailing, active, onSelect`; `detail` is a second quiet line; `isLong` lets a long name go on over two lines; `draggable` and `takes` let a row be dragged onto another, such as a topic onto a channel). Several sections, each with a `label` and a few `items`, is how a long list of views gets headings (Settings' sidebar). On the iPhone's list page each `label` is a heading too, unless it only repeats the tab's title; `phoneLabel` says something else there, or `''` for nothing. `empty` is the line shown when the section holds nothing yet; without it the empty section is left out, heading and all. `groups` are folding groups of things (each a `WorkspaceNavGroupBlock`: `id, label, hint, count, items`; `startsOpen` shows it unfolded the first time, `foldedTrailing` is a mark seen only while it is folded, such as a dot for something new inside, and `heading` makes its name open a page while the arrow folds it), whose items take `leading` (an `InitialMarkBlock`) instead of `icon`. A group with `folds: false` never folds: for a few projects, each with its own views (si-research's sidebar). |
| `useTabPlaceBlock` | Where the tab is: `const [place, setPlace] = useTabPlaceBlock(tabId, { kind: 'today' })`. Like `useState`, but kept in the tab's address, so the top bar's Back and Forward step through every view and thing opened, and it survives leaving the tab and coming back. The first value is the tab's start, which a right-click on Back offers ("Start of Plants"), so a tab needs no start button of its own. One value per tab: put everything that says where the tab is in one object. An old address gives what it held then, so read it as possibly out of date (a thing since deleted). |
| `useOpenTabBlock` | Going from one tab to a place in another: `const openTab = useOpenTabBlock()`, then `openTab('plants', { page: 96, side: null })`. The place is what that tab keeps with `useTabPlaceBlock`; without one it opens as it was left. Back returns. Only between tabs of one person: a tab made for others cannot know the other is there. |
| `usePersonalTabNameBlock` | What the tab is called now: `usePersonalTabNameBlock(tabId, 'Reading list')` gives the name the person set in Settings, or yours. `TabWorkspaceBlock` does this for its title already; use it where a page writes the tab's name itself. |
| `useTabLayoutBlock` | `{ isPhone, isDesktopApp }`. The kit already adapts; ask only to choose a different arrangement. |
| `useVisibleIntervalBlock` | Looks again every so often, only while the window and the tab are on screen (a tab stays mounted, hidden, after you leave it): `useVisibleIntervalBlock(reload, 15_000)`, or `null` to stop. For something outside the vault that changes by itself; vault data reloads without it. |
| `useAppWorkAttentionBlock` | Counts the time spent working on a page that is not a document (a record, a list) in AI activity, as reading a note is: `const ref = useAppWorkAttentionBlock(record.path, record.title)`, then `ref` on the page's root. Time counts only between signs of someone there, and is filed under the folder of that path. A page left open counts nothing. |
| `useRouteActivityBlock` | Whether the tab is on screen, drawn again when that changes: `const shown = useRouteActivityBlock()`. For something drawn differently while hidden, such as a portal of the tab's own; for a listener or a timer, the next one. |
| `useRouteActivityListenerBlock` | Whether the tab is on screen, without drawing it again: `const shown = useRouteActivityListenerBlock(onShowOrHide)`, then `shown.current`. A key listener of the tab's own on `window` or `document` returns at once when `shown.current` is false, or it hears keys meant for the place in front. |

### The tab's page in Settings

For choices made once and then left alone: which account, how often, a goal. Give
`settings: () => import('./…SettingsOrch')` in `tab.tsx`, and the tab gets a page in Settings, under
"Your tabs". The app draws its heading (the tab's `label` and `description`) and, for every tab, a last group, "This tab": its name and icon, fetching while it is closed, the folders it may use. The page draws the rest
and keeps its choices with `useTabSettingsBlock`, the same ones the tab reads. Choices made while
working (which view, a filter) stay in the tab. The Daily log starter has one. Settings' search finds the page by the tab's `label` and `description`.

| Piece | What it does |
|---|---|
| `SettingsGroupBlock` | A titled group of rows on a white panel, as in the rest of Settings: `heading`, `description`, `footnote`, then `SettingsRowBlock`s. `scope="device"` when its choices stay on this device: the group then says "This Mac only". Leave it out for anything `useTabSettingsBlock` keeps, which every device has; no mark means that. A group never mixes the two. |
| `SettingsRowBlock` | One choice: `label` and `description` on the left, the `control` on the right (a field from [Buttons and typing](#buttons-and-typing), with no label of its own). `as="label"` when the control is a switch, so clicking the words flips it. On a phone a row with a `description` puts any other control under the words, full width; `inline` keeps a small one (a menu, one short button) beside them. `leading` is a dot or an icon before the label. `find` is the words Settings' search looks for when the label is not plain text. A choice saves the moment it is made: Settings has no Save buttons. |
| `SettingsOpenRowBlock` | A choice with more to it than one control: the whole row opens it, as a `DialogBlock` for example. `label`, `description`, `value` (what it is set to now, before the arrow) and `onOpen`; `leading` for a dot or an icon, `control` for a switch beside the row's own click. |
| `SettingsAddRowBlock` | The last row of a list, which adds one to it: `label`, `onAdd`, `disabled`. |
| `SettingsPageLinkBlock` | Under the groups: where a choice that people look for here is kept instead. `to` is the page of Settings (`accounts`). |
| `Switch` | The switch alone, for the `control` of a `SettingsRowBlock` with `as="label"`: `checked`, `onCheckedChange`, `aria-label`. Anywhere else `SwitchFieldBlock` has its words with it. |

## Pages and panels

| Piece | Use it when | Not for |
|---|---|---|
| `TabPageBlock` | Each view and each thing's page. Props `title`, `description` (one line under it), `meta` (small text on the right), `actions`, `toolbar`, `aside` (the summary column), `lead` (the one chart or timeline the page opens on: `aside` then sits beside it from the title's line, and the rest runs full width under both), `wide` (no widest size, for tables of many columns). `onSheet` makes the page one white sheet, edge to edge, for content without panels of its own. | Setting margins or the ground: the frame does that. |
| `TabSectionBlock` | A page has more than one part. `title` is its heading; `trailing` puts a control on its line. | Nesting. |
| `WorkspacePanelBlock` | The one card: anything of your own on a white panel. Give it padding (`className="p-4"`, `p-3` in a dense page). `onClick` makes the whole card a button; `picked` is the one of several that is open; `dragged` the place a dragged card left; `quiet` a box inside a card (a pale fill, no edge). | Pieces that already are panels (table, list, chart, summary). A card in a card: that is `quiet`. |
| `panelClassBlock` | The one card's look as a class, for a card that holds buttons or links of its own and so cannot be a button: `panelClassBlock({ press: true })` on your element, which keeps its own `onClick` and keys. | A card without buttons inside: `WorkspacePanelBlock`. A card people read and select text in: leave `press` out, or it shrinks while they select. |
| `SELECTED_ITEM_CLASS_BLOCK` | The one look of what is open or picked, as a class, for a row or card you have to draw yourself: raised, with a thin line in the accent. Give the element round corners and `aria-current`. | A list, a table or cards of the kit: they do it themselves (`isPicked`). |
| `HeadingBlock` | A heading that no other piece draws. `level` (`HeadingLevelBlock`) is `page`, `section`, `group` or `label`; it brings its size and the space above and below; `trailing` is on its line. | A page's title (`TabPageBlock`), a part of a page (`TabSectionBlock`), a dialog's or panel's title. |
| `PageBarBlock` | A page that is no `TabPageBlock` (that has it already): once the large title has scrolled away, its name stands small in a bar on top, and the section being read takes its place there. Put it around the page's content, the title included, inside what scrolls; `ground` is the page's own ground. | A page that does not scroll as a whole (a map, a canvas), or whose own top row stays. |
| `PageBarRowBlock` | One line that should stay under the small title while one scrolls: a filter, a row to pick from. Put it anywhere in the page; it shows once the bar is there. | More than one line: it would take the screen from the page. |
| `usePageBarHeadingBlock` | A title or section heading you draw yourself: `ref={usePageBarHeadingBlock('section')}` on its words, and the bar names it. | `HeadingBlock` and `TabSectionBlock` do it themselves. |
| `WorkspaceSectionLabelBlock` | The older name of `HeadingBlock`, kept for tabs that use it. | Anything new. |
| `WorkspaceSegmentedBlock` | Two to four choices that should all be visible, on a page: a range, a status. `options` are `{ value, label, count?, icon?, title? }`; `size` is `sm` (toolbar; on the iPhone it grows to iOS's own 32pt), `md` (form row) or `lg` (touch); `equalWidths` makes every choice as wide as the widest; `disabled` greys the whole control; an option's `countTone: 'warn'` draws its count as an amber mark. The app's only segmented control. | The tab's views: those go in the sidebar. More than four: `SelectFieldBlock`. |
| `PageHeaderBlock` | One thing with several views, on a page, in a pane or a sheet: what it is, large, with what it sits in over it (`path`), how it stands (`label`), what can be done as icons (`actions`), and its views as underlined `tabs` on the header's hairline (`{ items, value, onChange, ariaLabel }`). `back`, `onExpand` and `onClose` have their fixed places; `mark`, `detail` (a line under the title) and `trailing` are optional. It is the header alone: put it over a part that scrolls by itself. | A tab's first page, or a page that scrolls as a whole: `TabPageBlock`. A canvas: `BoardPageBlock`. |
| `ViewTabsBlock` | A strip of tabs over the one view they share, when there can be many or the person makes them: `tabs` (`ViewTabBlock[]`: `id`, `label`, `icon?`, `count?`, `disabled?`, `title?`), `value`, `onChange`, `ariaLabel`. `add` (`{ label, onAdd }`) ends it with "+ Sheet". The arrow keys move between tabs, and a long strip scrolls sideways. | The tab's own views: the sidebar. Two to four fixed choices, or another way to show the same thing: `WorkspaceSegmentedBlock`. Narrowing a list: `ChipBlock`. |
| `WorkspaceFactRowBlock` | One label-and-value row inside your own panel. `tone` colours the value, `divided` starts a group, `dense` sets rows closer in a small window. | A whole set of facts: `SummaryPanelBlock`. |

### Beside the page, or over it

Choose by what the person wants to do:

| They want to… | Take |
|---|---|
| add or edit one thing, in a form | `SidePanelBlock` |
| look at one row's full detail, a table or a brief, and close it again | `SidePanelBlock` with `wide` |
| read one thing at length, over the board or list it came from | `RecordPanelBlock` |
| open a page that already exists, without leaving this one | `PagePanelBlock` |
| keep something beside the page while they use it | `ResizablePaneBlock` |
| see how what they picked on a board connects | `InspectorPanelBlock` ([boards](uikit-boards.md#a-canvas-and-what-is-selected-on-it)) |
| answer one short question first | `DialogBlock` ([asking and floating](#asking-and-floating)) |

What each takes:

| Piece | Use it when | Not for |
|---|---|---|
| `SidePanelBlock` | Adding or editing one thing in a form. Props `title`, `eyebrow`, `description`, `headerAccessory`, `onClose`, `actions`, `footer`, `onSubmit`, `panelKey`. For a form pass `onSubmit` and put `FormActionsBlock` in `footer`. `wide` is for looking, not for a form: nearly the whole window, on the page's ground so that cards and tables show. The person drags either one's width; `panelKey` names where it is remembered, and a wide one has a width of its own. | Reading one thing at length: `RecordPanelBlock`, or its own page. A yes/no question. |
| `SheetFrameBlock` | The sheet `SidePanelBlock` is made of, without its header: dimmed page, dragged width kept under `sheetKey`, Esc. For something that brings its own header; `ariaLabel` names it. It does not scroll: give its body `min-h-0 flex-1 overflow-auto`. `SheetCloseButtonBlock` is the close button such a header ends with. | A title and fields, or a title and facts: `SidePanelBlock` has the header. |
| `scrollParentBlock` | `scrollParentBlock(element)`: what an element scrolls in, for a page that listens to scrolling or goes back to its top. Never name the app's own scroller: in a panel the page scrolls in that. | Showing a thing further down once: `scrollIntoView`. |
| `WorkspaceWidePanelBlock` | The older name of `SidePanelBlock` with `wide`, kept for tabs that use it. | Anything new. |
| `RecordPanelBlock` | Opening one thing up to read, over the page: a wide panel whose title folds into its bar as you scroll, with the path down to the thing drawn beside it. Props `panelKey`, `viewKey`, `fill`, `kind`, `title`, `subtitle`, `date`, `outline` (`RecordPanelOutlineRowBlock[]`) with `levelWords`, `tabs`, `onBack`, `onClose`. Inside: `RecordPanelLeadBlock` (the one thing to take away), `RecordPanelSectionBlock`, `RecordPanelTextBlock`. | A form: `SidePanelBlock`. A thing that has its own page: go there. |
| `PagePanelBlock` | Opening a thing's own page over the page you are on: the same component its full page uses (one built on `BoardPageBlock`), slid in from the right. Its bar gets "Open full page" and Close instead of the back arrow; on a phone it covers the screen. Props `label`, `panelKey`, `onClose`, `onOpenFull`, and `onBack` when it was opened from another page in the panel. A board in it opens fitted to the width. The page must save what is typed in it as it goes away. | A second, smaller version of the page: write the page once. A form: `SidePanelBlock`. |
| `ResizablePaneBlock` | A column at the right, in `TabWorkspaceBlock`'s `inspector`, whose width the person drags: a conversation or a document beside the page. `paneId` (panes with one id share a width), `label`, `defaultWidth`. You draw what is in it. | Saying what is selected on a board: `InspectorPanelBlock`. |
| `WorkspacePaneFillBlock` | The phone's form of `ResizablePaneBlock`: there is no room beside the page, so the same content fills it, edge to edge. You draw what is in it, scrolling included. | Any page with a title: `TabPageBlock`. |
| `PathBlock` | The way from the top down to what is on screen ("Garden › South bed › Tomatoes"), each step a way back up. `steps` are `PathStepBlock`s: `{ key, label, icon, onOpen, keep, detail }`; the one you are on has no `onOpen`, and `keep` is for a name that must not be cut. `size="title"` stands in place of a page's title (a `BoardPageBlock`'s `mark`), `label` is small, above one. | Going back to the last page: the app's own back arrow. |

## Buttons and typing

| Piece | What it does |
|---|---|
| `Button` | A button with words. `variant`: `default` (filled, the one main action), `outline` (every other one, Cancel too), `accent` (filled with the person's own colour, only for the one Done that ends a mode in a bar), `link` (words that only lead somewhere). `destructive` for what takes something away. `size`: `sm` 28px, `md` 32px (leave it out), `lg` 36px. `busy` while it works: it is held at once and cannot be pressed twice, and after 0.3 s a spinner stands in place of its icon (or its words) at the same width. `busyLabel="Starting…"` where words say more; pass it always. Never swap the words by hand. `done="Copied"` for a moment after, `on` for a toggle. |
| `IconButtonBlock` | A button that is only an icon. `label` is required (tooltip and screen reader). Takes `size`, `on`, `busy`, `done` and `destructive` as `Button` does. **Not for:** A main action: give that a word. |
| `TextLinkBlock` | Words that open something, inside a sentence, a list or a grid: `<TextLinkBlock onClick={open}>South bed</TextLinkBlock>`. They look like the words around them and take the link colour under the pointer. `marked` keeps a line under them, where nothing else says they can be pressed. Alone, in the link colour from the start: `Button` with `variant="link"`. |
| `TileBlock` | Several things side by side, each pressed to open it: `title`, `detail`, `leading` (a mark), `trailing` (a time), and `after` for a button of its own. `size="sm"` is one line. `ground` says how it stands: `plain`, `good`, `warn`, `line` (put away), `dashed` (an empty place). `className`, a right click and dragging belong to the whole tile. For a tile without rules of its own: one that must drop parts in a narrow place is drawn by its tab. |
| `ActionBarBlock` | You have a list of actions and want the right ones shown as buttons and the rest in a menu. `TabPageBlock` and `SidePanelBlock` already use it for their `actions`. |
| `TabActionBlock` | The type of one action: `{ key, label, onClick, icon, primary, destructive, disabled, busy }`. While `busy` its button is held with a spinner; one behind the menu holds the menu's button. At most one `primary` per bar. `destructive` ones always go in the menu. |

**Tile, chip, label or card?** It only says something: a label, `ChipBadgeBlock`. Pressing it turns a filter on or off, or takes it away: a `ChipBlock`. Pressing it opens a thing, and it is one or two lines: a `TileBlock`. It has a picture or a few lines and stands in an even grid: an `InfoCardBlock` ([lists](uikit-tables.md#lists)). It holds something of your own: a `WorkspacePanelBlock`, the plain card.

Every field takes `label`, `hint`, `error`, and hands `onChange` the value itself, never an event. In a form use the fields with a label (`TextFieldBlock`, `SelectFieldBlock`); the bare controls (`InputBlock`, `NativeSelectBlock`) are for a toolbar or a cell. A box to type in with no label, right where the words stand, is `InlineEditorBlock` ([DocumentKit](documentkit.md#notes-and-their-text)).

| Piece | For |
|---|---|
| `FormBlock` | Fields saved together. Enter submits. |
| `FormActionsBlock` | The Save and Cancel pair. `busy` while saving (`busyLabel` where that is more than saving); `extra` sits on the left. |
| `FieldRowBlock` | Two fields on one line where there is room. |
| `TextFieldBlock` | One line of text. `onEnter` for "type and add". Types through `InlineEditorBlock`. |
| `TextAreaFieldBlock` | Several lines. Grows as typed; Cmd/Ctrl-Enter submits the form; `autoFocus` starts in it. Types through `InlineEditorBlock`. |
| `NumberFieldBlock` | A number or nothing (`null`). `unit` shows "kg" inside the field. |
| `DateFieldBlock` | A day, as the `YYYY-MM-DD` a `date` field stores. `ariaLabel` where no `label` is drawn. |
| `SelectFieldBlock` | One of a list, with a label. The same drop-down as `NativeSelectBlock`, at a form's height. `options` are strings or `SelectOptionBlock` (`{ value, label }`). |
| `SwitchFieldBlock` | On or off, saved the moment it is flipped. |
| `CheckboxBlock` | A tick box, alone at the start of a row or with a `label`. |
| `SearchFieldBlock` | The find box in a page's `toolbar`. Filters as typed. `autoFocus` where finding is the whole point. `list` when the arrow keys move in a list under it: a screen reader then says the marked row. |
| `TagsFieldBlock` | A few short labels. `suggestions` keeps spelling consistent. |
| `ColorPickerBlock` | A small round swatch that opens a palette: the colour of a category, a tag, a project. `value` is a hex or null, `onChange(hex)`, and `onReset` offers going back to no colour (props: `ColorPickerBlockProps`). |
| `TextInPlaceBlock` | Text that is read, and written over where it stands: same type, same box, so nothing moves on a click. The page keeps the draft: `<TextInPlaceBlock value draft onDraft onCommit label="Summary" className="text-reading leading-relaxed" />`; `draft` is `null` while it is read, and `className` sets the type of both. |
| `ComposerBlock` | Writing more than a line with actions beside it: a reply, a question for the AI, a quick note. The text and a bottom row in one container that lights up as one (`ComposerBlockProps`): `onSend` (Cmd-Enter, or `sendOn="enter"` for a chat), `sendLabel` (with `emptyAction`: what that button does while nothing is written) for words instead of the arrow, `busy`, `sendsEmpty` (send with nothing written, when the send also takes fields beside it), `leading` (`ComposerPillBlock` pickers, or a `DateFieldBlock` for the day of an entry), `trailing` (`ComposerActionBlock` icons), `status`; grows to `maxHeight`. `variant="quiet"` drops the frame and the bottom row for text written straight onto a surface (a canvas card): same caret, placeholder, selection and 16px-on-iPhone rules, with `style` for the surface's own colour and size. `ComposerBlockHandle` gives `focus()`. |
| `FieldActionBlock` | One line with the action that takes it inside the same frame: "Add a tag", "New folder". Enter acts, Esc cancels; `actionIcon` for a + instead of words; `canAct`, `busy`. |
| `FieldBlock` | The label-and-hint wrapper, for a control the kit does not have. |
| `InputBlock` | The bare control under every field, for a box that is not a whole labelled field: a toolbar's filter, a cell, a page number. Takes an `<input>`'s own props; `controlSize` `sm` (28px), `md` (32px), `lg` (36px, a form's); `bare` for one inside a frame of its own. `type="checkbox"`, `radio`, `range` (set `--range-fill` to show the filled part) and `color` are drawn by the app. `InputBlockProps`, `ControlSizeBlock`. Never write a plain `<input>`: `tests/plainControls.test.ts` fails on one. |
| `TextAreaBlock` | The same for several lines, where a native `<textarea>` is needed (`TextAreaBlockProps`). Prefer `InlineEditorBlock`. |
| `NativeSelectBlock` | A pick from a list, written as a `<select>` with its `<option>`s; it opens the app's own menu, with a line to find in from 12 choices (on the iPhone and iPad, the system's wheel). `bare` for words only (`NativeSelectBlockProps`). |
| `PasswordInputBlock` | A key or password: dots, an eye to see it in a fixed-width face, nothing offered by autofill or a password manager (`PasswordInputBlockProps`). `SecretFieldBlock` is built on it. |
| `fieldClassBlock` | A field's look as a class, for a control the kit does not have; `FIELD_FRAME_CLASS_BLOCK` lights a frame while anything in it has focus. |

## Asking and floating

| Piece | Use it when | Not for |
|---|---|---|
| `DialogBlock` | A short question or a one- to three-field form that must be answered first. `onSubmit` makes it a form (it starts in its first field, Enter submits; give a `TextFieldBlock` that comes first `autoFocus`); `busy` holds it open while work runs. | Anything long. |
| `PickDialogBlock` | Choosing one out of many by typing part of its name: where to move a thing, which project. `options` are `PickOptionBlock`s (`{ value, label, detail, leading }`); arrows and Enter work. | A handful of fixed choices in a form: `SelectFieldBlock`. |
| `OpeningPictureBlock`, `LoadedPictureBlock` | A picture that has to be read first: `<OpeningPictureBlock pictureKey={id} title="sketch.png" alt="The new list" read={() => readIt(id)} />` shows it whole at a size to read by (`maxHeight`, 360), and a click opens it over the window as Quick Look does: whole and never larger than it really is; it zooms with a pinch, ⌘-scroll, a double-click, the buttons, ⌘+, ⌘−, ⌘0 (real size) and ⌘9 (fitted), and a right-click copies it. `LoadedPictureBlock` is the picture alone, as wide as its place. `read` gives an address for an `<img>` and is asked once for each `pictureKey`; until then it says Loading…, and why when it failed. | `SessionShownFilesBlock` ([AIKit](aikit.md#ai-sessions)), which finds a session's pictures itself |
| `OpeningPageBlock` | An HTML page as a still picture that a click opens over the window, as wide as it is made and zooming like a picture: `<OpeningPageBlock pageKey={id} title="mock.html" read={() => readTheHtml(id)} />`. None of its scripts run, it reaches no network and nothing in it can be pressed. | A page the person is to use: give its path to copy. |
| `ConfirmDialogBlock` | Something that cannot be put back: clearing a whole list, sending. `confirmLabel` is the verb ("Clear history"), never "OK". | Removing one item. The data hooks already offer Undo, which is better than asking. |
| `useConfirmDialogBlock` | The same question as one awaited line inside a handler: `const { confirm, confirmDialog } = useConfirmDialogBlock()`, then `if (!await confirm({ title, description, confirmLabel, destructive })) return`. Draw `{confirmDialog}` once in the component. Its argument is a `ConfirmQuestionBlock`. | The browser's own `window.confirm`: never use that. |
| `PopoverBlock` | A small panel or list of your own, tied to the button that opens it. `anchor` is the button's ref; draw it only while open; `onClose` closes it. Props are `PopoverBlockProps`: `side`, `align`, `gap`, `width`, `maxHeight`, `label` (its name), `role`. Its corners, padding and type go in `className`. For a header or footer that stays put, pass `scroll={false}` and give the middle part `min-h-0 flex-1 overflow-y-auto`. | A list of actions: `OverflowMenuButtonBlock`. A form: `SidePanelBlock`. |
| `HoverCardBlock` | A card to read while the pointer rests on something. `anchor` is that thing's box (`getBoundingClientRect()`); it can never be pressed. | Anything a person must reach or press, and anything a phone needs (it has no pointer). |
| `CursorTooltipBlock` | A few words, or a small readout, at the pointer while it rests on `children` (one element): `content`, and nothing when that is null. `instant` where it is the readout itself, `onMove` to follow what is under the pointer. For a wide row or a cell. | A button: its `label` is the tooltip. More than a few lines: `HoverCardBlock`. |
| `OverflowMenuButtonBlock` | A "more" menu of your own. Takes `entries` (`ContextMenuEntryBlock[]`). `label` puts words (or a title) in place of the dots, `align="left"` hangs the menu from the left edge, and `on` fills the trigger while something the menu sets is on (a filter). An entry with `busy` holds the trigger with a spinner: the menu closed when it was picked. | Page or row actions: those have `actions` / `rowActions`. |
| `ContextMenuBlock` | Your own right-click menu, on something that is not a table row. In `onContextMenu`, call `preventDefault()` and keep `{ x: clientX, y: clientY }`; while you have it, draw the menu with that as `position`, the `entries` (`ContextMenuEntryBlock[]`) and `onClose`. An entry that is being done takes `busy` and cannot be picked again; show the work on the thing itself. | A row of `DataTableBlock`: `onRowContextMenu`. The only way to do something: a right-click is hidden, so offer it on the page too. |
| `PreviewMenuBlock` | What a press and hold opens on a phone: the thing larger (`preview`), its actions under it (`entries`, the same `ContextMenuEntryBlock[]` as a right-click menu), over a dimmed page. | A menu from a button: `OverflowMenuButtonBlock`. |
| `OverlaySurfaceBlock` | A sheet or window with a shape none of the others has. It brings the layer, Escape, Tab and the focus; the scrim and the panel (`role="dialog"`, `tabIndex={-1}`) are yours. | Nearly always: `SidePanelBlock` or `DialogBlock` is the answer. |

Everything that floats (these, the dialogs, the panels, the menus, a select's list) already stays inside the window, the safe areas and the keyboard, scrolls when it is taller than the room, opens above what it was opened from, and closes one at a time with Escape. Never place one by hand with `fixed` or `absolute`; `tests/kitOverlays.test.ts` fails if you do.

## Labels, colours and icons

| Piece | Use it when | Not for |
|---|---|---|
| `ChipBadgeBlock` | A label that only says something: a state, a kind, a tag, a count. `tone` (`LabelToneBlock`) by what it means: `neutral`, `info`, `good`, `warning`, `bad`, or a category colour (`ToneBlock`) for a kind. `size`: `md` beside text, `sm` in a dense row. `icon`, or `dot` for something that goes on. | Anything pressed: `ChipBlock`. The older `color` (`ChipColorBlock`): `tone`. Decoration: the words must say it without the colour. |
| `ChipBlock` | A chip that is pressed. `on` makes it a filter (a check shows it is on, and its width stays), `menu` adds a chevron, `count` a number, `onRemove` a cross of its own (`removeLabel`). `clear` has no edge and no fill, for a chip that opens a menu to pick from. `size`: `md` (28px), `sm` (24px). | One choice of a few that all show: `WorkspaceSegmentedBlock`. An icon alone: `IconButtonBlock`. |
| `TagLabelBlock` | A tag, the same everywhere in the app: its own colour, always the same for that word, or `color` when the person picked one. `onRemove` adds a cross. | A state or a kind: `ChipBadgeBlock`. Typing tags: `TagsFieldBlock`. |
| `TagChipListBlock` | A thing's tags in a row that wraps: `tags`, `getTagColor`, `overflowCount` for “+3”, `emptyMessage`. | Tags that are pressed to filter: `ChipBlock`. |
| `ProjectColorAreaBlock` | A part of a page that belongs to one project, on a faint wash of its colour. `project` as for `ProjectColorMarkBlock`. | Every row of a list: give the row a mark. |
| `ProjectColorNameBlock` | A project's name in its colour, dark or light enough to be read as text. In the sidebar it is the `drawnLabel` of a group or a row; a row under it with `project` has its icon and name in the same colour. | Any other text. |
| `ProjectColorMarkBlock` | A small square in a project's own colour, the one its folder and its charts have: `project` is its key or its name. With `className` and `width` it is a bar. | A thing in a project: `TONE_CLASS_BLOCK`. |
| `TONE_CLASS_BLOCK` | The colour of something the person made and named, the same everywhere: `TONE_CLASS_BLOCK[tone]` has `text`, `dot`, `wash` (a soft fill) and `line` (a border colour) as class names. `ToneBlock` is the name of one: `blue`, `teal`, `violet`, `orange`, `rose`, … | A state (good, late, wrong): `ChipBadgeBlock`, or a `tone` on the piece. |
| `cn` | Joins class names, leaves out what is false, and lets the last one win: `cn('p-3', isOpen && 'bg-muted', className)`. | — |

### Icons

`APP_ICONS` is the app's icon store: one icon for each thing the app names, so a place, a kind of thing or a common action looks the same in the rail, ⌘K, Settings and every tab. `APP_ICONS.delete` is the bin, `APP_ICONS.back` the left chevron, `APP_ICONS.note` a note, `APP_ICONS.explorer` Thinking Space. Pass it wherever an icon goes: `<IconButtonBlock icon={APP_ICONS.refresh} label="Fetch again" />`. The list is in the store's own file (the kit's index names it), and a line on when to use each is in its notes file beside it; `AppIconMeaningBlock` is the name of one meaning, `AppIconBlock` what the store holds.

**It is not a fence.** For a meaning the store does not have, import any icon from `lucide-react`, or draw your own (24 box, 2 wide, round ends, `currentColor`). Use the store's icon when you mean the store's thing: a delete is always `APP_ICONS.delete`, never another bin. When a meaning you add is likely to be shared (a second tab or screen will name the same thing), add it to the store in one line, and its note in the notes file; `tests/appIcons.test.ts` checks that no two meanings share an icon without a note saying why.

## Nothing to show, still loading, something broke, done

| Piece | What it does |
|---|---|
| `DataStateBlock` | Around anything a data hook feeds. Give it `status`, `error`, `onRetry`, `unreadable`, `isEmpty`, `empty`; its children show only when there is something. `loadingLabel` says what is being read. Its `status` is a `TabLoadStatusBlock`. |
| `EmptyStateBlock` | There is nothing yet. Title says what would be here ("No books yet"), description says what to do, `action` is the one way to add. At full size it shows Clawd thinking of your `icon`; `done` when it is empty because all is dealt with, and his flag is up. `compact` inside a panel or column, without the picture; `fill` when a whole pane is empty (centred in it, no dashed box). `picture` takes the icon's place where being done is worth one: a `MoonStillBlock`, Home's moon standing still. |
| `LoadingStateBlock` | You show loading yourself (rare; `DataStateBlock` does it), or as a `<Suspense>` fallback, never `null`: a blank page looks broken. `rows` as many as will come; `shape`: `rows` for a list or table, `text` for a note or an article, `pane` for what has no shape beforehand (a PDF, a picture, a page whose code is coming). `label` says what is being done ("Reading your books") and is shown once the wait is worth a word. `bare` inside a panel that is already there. |
| `ErrorStateBlock` | You show a failure yourself. What failed, why, `onRetry`. `compact` inside a panel; `fill` when a whole pane failed. |
| `StateLineBlock` | The same in one line, where a whole state would shout (a folder in a tree, a menu, a card, the end of a list): `kind` is `waiting`, `empty`, `failed` (with `action` to try again) or `done`. All four take the same room. `inline` inside a line or a cell. |
| `SpinnerBlock` | The turning mark by itself: in a busy button, or a refresh button's own icon (`icon`, `turning`). Never for a page or a panel, and never without words nearby. |
| `UnreadableFilesBlock` | You show unreadable files yourself (takes `TabUnreadableFileBlock[]`, a type of DataKit's: what `unreadable` of the data hooks holds). Never hide them: the person's data is in them. |
| `BannerBlock` | A message that stays until its cause is gone. `tone` is a `BannerToneBlock`: `info`, `good`, `warn`, `bad`. |
| `ProgressBarBlock` | How far along something is, 0 to 1, with `detail` in words ("3 of 12"); `null` until the share is known. It has the accent the person chose; `tone` `good` when done, `bad` when it stopped, and `detail` says so. `thin` along the edge of a line that has the words. A share that is a figure and not a wait is a chart. |
| `showTabNoticeBlock` | A message that passes: `showTabNoticeBlock({ text, tone, action })`. An `action` (Undo) keeps it up longer. |
| `showTabErrorNoticeBlock` | The same for a caught error: `showTabErrorNoticeBlock('Could not save', error)`. |
| `openTabUndoBlock` | Holds back for eight seconds what cannot be taken back once it is sent, with Undo in a message: `const { goesOn, letGo } = openTabUndoBlock('Sent'); if (await goesOn) await send()` (a `TabUndoBlock`). Call `letGo()` when your page goes away: leaving is not undoing. Closing the app ends the moment too and it goes on, but what is sent while the app closes may not arrive: **keep the words the person typed (`useTabDraftBlock`) until `send` itself has worked.** Not for the tab's own records: the data hooks undo by themselves. |
| `useTabTaskBlock` | Wraps anything slow a button starts: `{ run, busy, doing, result, error, reset }` (a `UseTabTaskBlock`). Use it for every AI call, web request and anything another program does, and give the button `busy={task.busy}`. Its second argument is a `TabTaskOptionsBlock`: `waitsFor`, a sentence said after ten seconds ("Still waiting for GitHub."), so a long wait does not look stuck; and `on`, for work on one of several things: `on: id => ({ key: id, says: 'Storing…' })`. Then `doing[id]` is what is being done to that thing, two things go on side by side, and the same one is not begun twice. Show it on the thing: `<StateLineBlock kind="waiting" inline>{task.doing[id]}</StateLineBlock>`. |
| `copyTabTextOrch` | Copies text to the clipboard (falls back where the Clipboard API is missing). |

The data hooks already show a notice when a save fails and when something is removed (with Undo). Do not add your own for those.

## Numbers and days in words

Never show a stored value raw. `2026-12-10` is for the file; the person reads "Dec 10".
These, the calendars, boards and charts write dates and numbers in the region the person chose in
Settings → Appearance → Dates and numbers (India gives "10 Dec" and "12,34,567.5"), the device's own until
they choose. Do not pass a locale of your own; a format the region does not give is the tab's to write.

| Piece | Gives |
|---|---|
| `formatTabDayBlock` | "Dec 10", or "Dec 10, 2025" in another year |
| `formatTabMonthBlock` | The month a day is in: "July 2026"; `formatTabMonthBlock(day, true)` → "Jul" |
| `formatTabDayTimeBlock` | When something was said: "4:01 PM" today, "Yesterday, 4:01 PM", "Dec 17, 4:01 PM", another year with its year. Draw it again when the day changes |
| `formatTabFullTimeBlock` | The same in full, for the tooltip: "Thursday, December 17, 2026 at 4:01 PM" |
| `formatTabTimeBlock` | A clock time as the region writes it: "9:30 PM" or "21:30"; `formatTabTimeBlock(at, true)` → "9:30p", for a chart |
| `formatTabHourBlock` | An hour under a chart: "9p", or "21" where the region counts to 24 |
| `appLocaleBlock` | The region in Settings, for a date no formatter here writes: `date.toLocaleString(appLocaleBlock(), { weekday: 'long', hour: 'numeric' })` |
| `formatTabDayFromNowBlock` | "Today", "Yesterday", "in 3 days", then the day |
| `formatTabTimeAgoBlock` | "just now", "12 min ago", "3 h ago" (for `created` / `updated`) |
| `formatTabDurationBlock` | how long something took, from milliseconds: "45m", "2h 15m" |
| `formatTabNumberBlock` | "1,240.5"; `(value, 1, 1)` keeps one decimal so a column lines up |
| `formatTabMoneyBlock` | "$1,240.50" |
| `formatTabPercentBlock` | 0.42 → "42%" |
| `formatTabCountBlock` | "1 book", "3 books" |
| `toTabDayBlock` | Today (or a `Date`) as the `YYYY-MM-DD` a `date` field stores |
| `parseTabDayBlock` | A stored day as a local `Date` |
