# UIKit: pages and panels

What a view stands on, and what opens beside it or over it.

Everything here comes from UIKit (Thinking Space's own, not Apple's): `import { … } from '@/kit/UIKit'`. Every other piece: [the map](../KIT.md).

| Piece | Use it when | Not for |
|---|---|---|
| `TabPageBlock` | Each view and each thing's page. Props `title`, `description` (one line under it), `meta` (small text on the right), `actions`, `toolbar`, `aside` (the summary column; on a phone and in a window under 1280 px it stands above the content, so give what must come first as `lead`), `lead` (the one chart or timeline the page opens on: `aside` then sits beside it from the title's line, and the rest runs full width under both), `wide` (no widest size, for tables of many columns). `onSheet` makes the page one white sheet, edge to edge, for content without panels of its own. | Setting margins or the ground: the frame does that. |
| `TabSectionBlock` | A page has more than one part. `title` is its heading; `trailing` puts a control on its line. | Nesting. |
| `WorkspacePanelBlock` | The one card: anything of your own on a white panel. Give it padding (`className="p-4"`, `p-3` in a dense page). `onClick` makes the whole card a button; `picked` is the one of several that is open; `dragged` the place a dragged card left; `quiet` a box inside a card (a pale fill, no edge). | Pieces that already are panels (table, list, chart, summary). A card in a card: that is `quiet`. |
| `panelClassBlock` | The one card's look as a class, for a card that holds buttons or links of its own and so cannot be a button: `panelClassBlock({ press: true })` on your element, which keeps its own `onClick` and keys. | A card without buttons inside: `WorkspacePanelBlock`. A card people read and select text in: leave `press` out, or it shrinks while they select. |
| `SELECTED_ITEM_CLASS_BLOCK` | The one look of what is open or picked, as a class, for a row or card you have to draw yourself: raised, with a thin line in the accent. Give the element round corners and `aria-current`. | A list, a table or cards of the kit: they do it themselves (`isPicked`). |
| `FOCUS_RING_CLASS_BLOCK` | The ring the keyboard shows, as a class, for a button you have to draw yourself. The kit's own buttons have it | `className={cn(FOCUS_RING_CLASS_BLOCK, 'rounded-lg')}` |
| `HeadingBlock` | A heading that no other piece draws. `level` (`HeadingLevelBlock`) is `page`, `section`, `group` or `label`; it brings its size and the space above and below; `trailing` is on its line. | A page's title (`TabPageBlock`), a part of a page (`TabSectionBlock`), a dialog's or panel's title. |
| `PageBarBlock` | A page that is no `TabPageBlock` (that has it already): once the large title has scrolled away, its name stands small in a bar on top, and the section being read takes its place there. Put it around the page's content, the title included, inside what scrolls; `ground` is the page's own ground. | A page that does not scroll as a whole (a map, a canvas), or whose own top row stays. |
| `PageBarRowBlock` | One line that should stay under the small title while one scrolls: a filter, a row to pick from. Put it anywhere in the page; it shows once the bar is there. | More than one line: it would take the screen from the page. |
| `usePageBarHeadingBlock` | A title or section heading you draw yourself: `ref={usePageBarHeadingBlock('section')}` on its words, and the bar names it. | `HeadingBlock` and `TabSectionBlock` do it themselves. |
| `usePageOpensAtTopBlock` | A thing's page whose top you draw yourself: `ref={usePageOpensAtTopBlock(name)}` on its header. It opens at its top, and on the iPhone Back leads to the table it was opened from. | `TabPageBlock` and `BoardPageBlock` do it themselves. |
| `WorkspaceSectionLabelBlock` | The older name of `HeadingBlock`, kept for tabs that use it. | Anything new. |
| `WorkspaceSegmentedBlock` | Two to four choices that should all be visible, on a page: a range, a status. `options` are `{ value, label, count?, icon?, title? }`; `size` is `sm` (toolbar; on the iPhone it grows to iOS's own 32pt), `md` (form row) or `lg` (touch); `equalWidths` makes every choice as wide as the widest; `disabled` greys the whole control; an option's `countTone: 'warn'` draws its count as an amber mark. The app's only segmented control. | The tab's views: those go in the sidebar. More than four: `SelectFieldBlock`. |
| `PageHeaderBlock` | One thing with several views, on a page, in a pane or a sheet: what it is, large, with what it sits in over it (`path`), how it stands (`label`), what can be done as icons (`actions`), and its views as underlined `tabs` on the header's hairline (`{ items, value, onChange, ariaLabel }`). `back`, `onExpand` and `onClose` have their fixed places; `mark`, `detail` (a line under the title) and `trailing` are optional. `titleBox` stands in place of the title while it is written. It is the header alone: put it over a part that scrolls by itself. | A tab's first page, or a page that scrolls as a whole: `TabPageBlock`. A canvas: `BoardPageBlock`. |
| `TabbedCardBlock` | One card with two to six sections of the same thing: the sections are tabs standing on its upper edge, and the open one and the card are one surface. `tabs` (`{ id, label, count? }`, words, no icons), `value`, `onChange`, `ariaLabel`, and the open section as `children`, without a card of its own; `fills` takes the height a column has left. The arrow keys move between them, and they slide where it is narrow. | Sections that are several cards: `PageHeaderBlock` with `tabs`. Another way to show the same rows, a range, a status: `WorkspaceSegmentedBlock`. |
| `ViewTabsBlock` | A strip of tabs over the one view they share, when there can be many or the person makes them: `tabs` (`ViewTabBlock[]`: `id`, `label`, `icon?`, `count?`, `disabled?`, `title?`), `value`, `onChange`, `ariaLabel`. `add` (`{ label, onAdd }`) ends it with "+ Sheet". The arrow keys move between tabs, and a long strip scrolls sideways. | The tab's own views: the sidebar. Two to four fixed choices, or another way to show the same thing: `WorkspaceSegmentedBlock`. Narrowing a list: `ChipBlock`. |
| `WorkspaceFactRowBlock` | One label-and-value row inside your own panel. `tone` colours the value, `divided` starts a group, `dense` sets rows closer in a small window. | A whole set of facts: `SummaryPanelBlock`. |

## A page by days

| Piece | Use it for | Not for |
|---|---|---|
| `DayViewSwitchBlock` | "All \| By day". Keep the choice (a `DayViewBlock`) with `useTabChoiceBlock(key, 'all', DAY_VIEWS_BLOCK)`. | Any other choice: `WorkspaceSegmentedBlock`. |
| `DayTitleBlock` | By day: the title with its day, "Feed for Dec 25 ‹ ›". A click on the date opens the calendar. `DayLineBlock` is the same as a line under a phone's title. | A date in a form: `DateFieldBlock`. |
| `useDaysInViewBlock`, `DayInViewTitleBlock`, `DayInViewLineBlock` | All: the same title or line, saying the day at the top as one scrolls; its arrows and calendar go to a day in the list. `const inView = useDaysInViewBlock(drawn, isWhole)` (`isWhole` false while older days are still to be drawn; a `DaysInViewBlock`), `ref={inView.ref}` on what holds the days, `onGo={inView.goTo}`; `goTo(day, open)` unfolds a folded day before going there. `useDayInViewBlock(inView)` is the day itself. | One day at a time: `DayTitleBlock`. |
| `DayPartBlock` | All: one of the days under one another, on a soft ground, with `says` for how it went. `fold` makes an old one a line in a `ListAndReadingBlock`. | A history read as a story: `TimelineBlock`. |

## Beside the page, or over it

Choose by what the person wants to do:

| They want to… | Take |
|---|---|
| add or edit one thing, in a form | `SidePanelBlock` |
| look at one row's full detail, a table or a brief, and close it again | `SidePanelBlock` with `wide` |
| read one thing at length, over the board or list it came from | `RecordPanelBlock` |
| open a page that already exists, without leaving this one | `PagePanelBlock` |
| keep something beside the page while they use it | `ResizablePaneBlock` |
| see how what they picked on a board connects | `InspectorPanelBlock` ([boards](uikit-boards.md#a-canvas-and-what-is-selected-on-it)) |
| answer one short question first | `DialogBlock` ([asking and floating](uikit-asking.md)) |

**How a slide-over behaves**, each of them and yours too:

- It stays while something opens over the page (a file, a form, a question), and is there again, at the same step, when that closes. Never close it from a row that opens something.
- It waits hidden while the person is on another page of the app, and is there when they come back. It closes with Esc, a click beside it, its own button, or when your page shows another place.
- Its width is the person's to drag. Give a first width that fits what it holds: 460 for a form, 860 for a table.
- What must stay in sight (a total, Save) goes at its bottom edge, not under what scrolls.

What each takes:

| Piece | Use it when | Not for |
|---|---|---|
| `SidePanelBlock` | Adding or editing one thing in a form. Props `title`, `eyebrow`, `description`, `headerAccessory`, `onClose`, `actions`, `footer`, `onSubmit`, `panelKey`. For a form pass `onSubmit` and put `FormActionsBlock` in `footer`. Once something was typed, closing it asks first; Cancel does not. `wide` is for looking, not for a form: nearly the whole window, on the page's ground so that cards and tables show. The person drags either one's width; `panelKey` names where it is remembered, and a wide one has a width of its own. | Reading one thing at length: `RecordPanelBlock`, or its own page. A yes/no question. |
| `SheetFrameBlock` | The sheet `SidePanelBlock` is made of, without its header: dimmed page, dragged width kept under `sheetKey`, Esc. For something that brings its own header; `ariaLabel` names it. It does not scroll: give its body `min-h-0 flex-1 overflow-auto`. `SheetCloseButtonBlock` is the close button such a header ends with. | A title and fields, or a title and facts: `SidePanelBlock` has the header. |
| `scrollParentBlock` | `scrollParentBlock(element)`: what an element scrolls in, for a page that listens to scrolling or goes back to its top. Never name the app's own scroller: in a panel the page scrolls in that. | Showing a thing further down once: `scrollIntoView`. |
| `WorkspaceWidePanelBlock` | The older name of `SidePanelBlock` with `wide`, kept for tabs that use it. | Anything new. |
| `RecordPanelBlock` | Opening one thing up to read, over the page: a wide panel whose title folds into its bar as you scroll, with the path down to the thing drawn beside it. Props `panelKey`, `viewKey`, `fill`, `kind`, `title`, `subtitle`, `date`, `outline` (`RecordPanelOutlineRowBlock[]`) with `levelWords`, `tabs`, `onBack`, `onClose`. Inside: `RecordPanelLeadBlock` (the one thing to take away), `RecordPanelSectionBlock`, `RecordPanelTextBlock`. | A form: `SidePanelBlock`. A thing that has its own page: go there. |
| `PagePanelBlock` | Opening a thing's own page over the page you are on: the same component its full page uses (one built on `BoardPageBlock`), slid in from the right. Its bar gets "Open full page" and Close instead of the back arrow; on a phone it covers the screen. Props `label`, `panelKey`, `onClose`, `onOpenFull`, and `onBack` when it was opened from another page in the panel. A board in it opens fitted to the width. The page must save what is typed in it as it goes away. | A second, smaller version of the page: write the page once. A form: `SidePanelBlock`. |
| `ResizablePaneBlock` | A column at the right, in `TabWorkspaceBlock`'s `inspector`, whose width the person drags: a conversation or a document beside the page. `paneId` (panes with one id share a width), `label`, `defaultWidth`. You draw what is in it. | Saying what is selected on a board: `InspectorPanelBlock`. |
| `ListBesidePageBlock` | A list and what was opened from it, beside each other; on a phone one at a time, the list kept underneath, so going back finds it where it was. You give `phone`, `list`, `page` and `empty`. | A column whose width the person drags: `ResizablePaneBlock`. |
| `WorkspacePaneFillBlock` | The phone's form of `ResizablePaneBlock`: there is no room beside the page, so the same content fills it, edge to edge. You draw what is in it, scrolling included. | Any page with a title: `TabPageBlock`. |
| `PathBlock` | The way from the top down to what is on screen ("Garden › South bed › Tomatoes"), each step a way back up. `steps` are `PathStepBlock`s: `{ key, label, icon, onOpen, keep, detail }`; the one you are on has no `onOpen`, and `keep` is for a name that must not be cut. `size="title"` stands in place of a page's title (a `BoardPageBlock`'s `mark`), `label` is small, above one. | Going back to the last page: the app's own back arrow. |
