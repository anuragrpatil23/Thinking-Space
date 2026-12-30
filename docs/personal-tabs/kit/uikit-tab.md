# UIKit: the tab itself

Declaring a tab, what ⌘K finds in it, its frame and sidebar, where the person is in it, and its page in Settings.

Everything here comes from UIKit (Thinking Space's own, not Apple's): `import { … } from '@/kit/UIKit'`. Every other piece: [the map](../KIT.md).

## Declaring it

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

## What ⌘K finds in a tab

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

## Its frame, and where it is

| Piece | What it does |
|---|---|
| `TabWorkspaceBlock` | Always. It is the tab: the sidebar (its width is the person's to drag, one for all tabs), the grey ground, the notices, the top bar's sidebar button, the iPhone's list-then-page flow. Props `tab` (the id), `title`, `sections`, `sidebarFooter` (`isFooterOnPhone` when the iPhone's list must end with it too), `isSidebarWide` (for rows that are read, like questions, not names), `inspector` (a column at the right for what is selected on the page). With no `sections` there is no sidebar, only the page. **Not for:** Nesting. One per tab. |
| `WorkspaceNavSectionBlock` | The type of one sidebar section: `{ id, label, trailing, items, empty, groups }`. `items` are the views (each a `WorkspaceNavItemBlock`: `id, label, icon, detail, trailing, active, onSelect`; `detail` is a second quiet line, or something drawn such as a bar; `isCard` puts the row on a ground of its own, for something under way now; `isLong` lets a long name go on over two lines; `draggable` and `takes` let a row be dragged onto another, such as a topic onto a channel). Several sections, each with a `label` and a few `items`, is how a long list of views gets headings (Settings' sidebar). On the iPhone's list page each `label` is a heading too, unless it only repeats the tab's title; `phoneLabel` says something else there, or `''` for nothing. `empty` is the line shown when the section holds nothing yet; without it the empty section is left out, heading and all. `groups` are folding groups of things (each a `WorkspaceNavGroupBlock`: `id, label, hint, count, items`; `startsOpen` shows it unfolded the first time, `foldedTrailing` is a mark seen only while it is folded, such as a dot for something new inside, and `heading` makes its name open a page while the arrow folds it), whose items take `leading` (an `InitialMarkBlock`) instead of `icon`. A group with `folds: false` never folds: for a few projects, each with its own views (si-research's sidebar). |
| `useTabPlaceBlock` | Where the tab is: `const [place, setPlace] = useTabPlaceBlock(tabId, { kind: 'today' })`. Like `useState`, but kept in the tab's address, so the top bar's Back and Forward step through every view and thing opened, and it survives leaving the tab and coming back. The first value is the tab's start, which a right-click on Back offers ("Start of Plants"), so a tab needs no start button of its own. One value per tab: put everything that says where the tab is in one object. An old address gives what it held then, so read it as possibly out of date (a thing since deleted). |
| `useOpenTabBlock` | Going from one tab to a place in another: `const openTab = useOpenTabBlock()`, then `openTab('plants', { page: 96, side: null })`. The place is what that tab keeps with `useTabPlaceBlock`; without one it opens as it was left. Back returns. Only between tabs of one person: a tab made for others cannot know the other is there. |
| `usePersonalTabNameBlock` | What the tab is called now: `usePersonalTabNameBlock(tabId, 'Reading list')` gives the name the person set in Settings, or yours. `TabWorkspaceBlock` does this for its title already; use it where a page writes the tab's name itself. |
| `useTabLayoutBlock` | `{ isPhone, isDesktopApp }`. The kit already adapts; ask only to choose a different arrangement. |
| `usePageGroundBlock` | What a bar or a page of the tab's own is painted with: `usePageGroundBlock('bg-card')` gives that, but the app's ground where the page runs up to the clock (iPhone, upright iPad). `TabPageBlock` does it by itself. |
| `useVisibleIntervalBlock` | Looks again every so often, only while the window and the tab are on screen (a tab stays mounted, hidden, after you leave it): `useVisibleIntervalBlock(reload, 15_000)`, or `null` to stop. For something outside the vault that changes by itself; vault data reloads without it. |
| `useStateNowBlock` | `useState` that can also be asked between two draws: `const [text, setText, textNow] = useStateNowBlock('')`; `textNow.current` is what was set last. For work that comes back later (a save, a read, a timer) and decides on what is true then, not on what was last drawn. |
| `useAppWorkAttentionBlock` | Counts the time spent working on a page that is not a document (a record, a list) in AI activity, as reading a note is: `const ref = useAppWorkAttentionBlock(record.path, record.title)`, then `ref` on the page's root. Time counts only between signs of someone there, and is filed under the folder of that path. A page left open counts nothing. |
| `useRouteActivityBlock` | Whether the tab is on screen, drawn again when that changes: `const shown = useRouteActivityBlock()`. For something drawn differently while hidden, such as a portal of the tab's own; for a listener or a timer, the next one. |
| `useRouteActivityListenerBlock` | Whether the tab is on screen, without drawing it again: `const shown = useRouteActivityListenerBlock(onShowOrHide)`, then `shown.current`. A key listener of the tab's own on `window` or `document` returns at once when `shown.current` is false, or it hears keys meant for the place in front. |
| `useScreenWakeLockBlock` | Keeps the screen on while something is read: `useScreenWakeLockBlock(shown && open)`, with `shown` from `useRouteActivityBlock`. Only for a page one reads without touching it; it lets go by itself after 15 minutes without a touch, and the person can switch it off in Settings |
| `useElementSizeBlock` | How large an element of your own is, for a layout that turns on its room and not on the window's: `const { width } = useElementSizeBlock(ref)`. 0 until it has been measured. |

## The tab's page in Settings

For choices made once and then left alone: which account, how often, a goal. Give
`settings: () => import('./…SettingsOrch')` in `tab.tsx`, and the tab gets a page in Settings, under
"Your tabs". The app draws its heading (the tab's `label` and `description`) and, for every tab, a last group, "This tab": its name and icon, fetching while it is closed, the folders it may use. The page draws the rest
and keeps its choices with `useTabSettingsBlock`, the same ones the tab reads. Choices made while
working (which view, a filter) stay in the tab. The Daily log starter has one. Settings' search finds the page by the tab's `label` and `description`.

| Piece | What it does |
|---|---|
| `SettingsGroupBlock` | A titled group of rows on a white panel, as in the rest of Settings: `heading`, `description`, `footnote`, then `SettingsRowBlock`s. `scope="device"` when its choices stay on this device: the group then says "This Mac only". Leave it out for anything `useTabSettingsBlock` keeps, which every device has; no mark means that. A group never mixes the two. |
| `SettingsRowBlock` | One choice: `label` and `description` on the left, the `control` on the right (a field from [Buttons and typing](uikit-buttons.md), with no label of its own). `as="label"` when the control is a switch, so clicking the words flips it. On a phone a row with a `description` puts any other control under the words, full width; `inline` keeps a small one (a menu, one short button) beside them. `leading` is a dot or an icon before the label. `find` is the words Settings' search looks for when the label is not plain text. A choice saves the moment it is made: Settings has no Save buttons. |
| `SettingsOpenRowBlock` | A choice with more to it than one control: the whole row opens it, as a `DialogBlock` for example. `label`, `description`, `value` (what it is set to now, before the arrow) and `onOpen`; `leading` for a dot or an icon, `control` for a switch beside the row's own click. |
| `SettingsAddRowBlock` | The last row of a list, which adds one to it: `label`, `onAdd`, `disabled`. |
| `SettingsPageLinkBlock` | Under the groups: where a choice that people look for here is kept instead. `to` is the page of Settings (`accounts`). |
| `Switch` | The switch alone, for the `control` of a `SettingsRowBlock` with `as="label"`: `checked`, `onCheckedChange`, `aria-label`. Anywhere else `SwitchFieldBlock` has its words with it. |
