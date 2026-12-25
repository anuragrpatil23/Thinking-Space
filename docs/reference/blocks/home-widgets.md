# Widgets on Home

Part of the [key blocks reference](README.md). **Open when:** adding a widget, or touching what a card on Home's canvas can hold.

A widget is a small live card on the canvas. The person puts it where they like; moving, sizing, locking, copying, removing and saving are what every card has.

- **In the file** (`.thinking-space/home-canvas.json`) it is one kind of card, `{ type: 'widget', widgetId, name, options? }` (`useCanvasTilesBlock.ts`). `name` is there for the day the widget is not: a card this app has no widget for says its name and keeps its place, and is written back whole. An app from before widgets draws an empty card and keeps it too; the phone only reads the file and leaves it out. So a widget's `id` never changes.
- **What there is** is one list, `frontend/src/components/lego_blocks/units/widgetsBlock.ts`: name, one line, first and smallest size, the lazy component. "Add widget…" on the canvas (`AddWidgetDialogBlock.tsx`) draws each one live. "Part of a website" stands there too, but is still its own kind of card (`web-widget`).
- **A tab brings its own** with `widgets` in its manifest (`TabWidgetBlock`, described on the kit's page [uikit-tab.md](../../personal-tabs/kit/uikit-tab.md)). `widgetsBlock.ts` puts the tab's id before the widget's (`starter-plants/to-water`) and gives it one way out, into its own tab. A tab that is gone leaves its card, with the name.
- **The card** (`WidgetCardBlock.tsx`) loads a widget once it has been seen. One that fails is a quiet line with its name; Home goes on.
- **How much it shows goes by the card's size**, with a container query, never by a setting.
- **On the phone** Latest notes also stands on Home's second screen ([ios-phone-pages.md](ios-phone-pages.md)); else a widget is a card on the Board page (`HomeBoardFeedBlock.tsx`), at its canvas height up to 380.
- **No timers.** A widget reads again when what it shows has changed, and when Home is shown again (`useLatestNotesBlock.ts`).

**Latest notes** takes its order from the index, going along it from the newest and stopping at twelve; only a note without a row there (no `uuid`) is read for its first words. It leaves out what `ownNoteBlock.ts` says is not somebody's writing: records of AI sessions, tabs' data, templates, drawings, and the paths the person leaves out of their activity in Settings. A note an agent wrote or changed is not told apart: nothing in the file says so.

A new person's board starts with it (`homeSeedTilesBlock.ts`). A board that exists is never changed.
- **The toolbar over a chosen card** is one for every kind of card, `CanvasTileToolbarBlock` (`units/`). Its parts (move, colours, size of the words, what this kind can do, how often it loads again, details) stay mounted and show nothing for a card they are not for, so what is open on it stays open when another card is chosen. `tests/canvasTileToolbar.test.tsx` holds this.

## The canvas itself: where to change what

`CanvasSurfaceOrch` puts these together and draws the board (taken apart by job, 2026-12-24). Hooks are in `components/lego_blocks/hooks/shared/`.

| To change… | Read |
|---|---|
| where the canvas is, how far it may go and zoom | `useInfiniteCanvasBlock` (the sums in `canvasViewBlock`; `tests/infiniteCanvas.test.tsx`) |
| what a mouse, fingers or a wheel do to it | `useCanvasPointersBlock`, `useCanvasWheelBlock` |
| what is on the board | `useCanvasTilesBlock` |
| when the board is written | `useCanvasSavingBlock` |
| notes jotted on the phone, which wait to join it | `useCanvasInboxBlock` (their files go only after the board is written) |
| Escape, and a post-it left without words | `useCanvasFocusLeavingBlock` |
| text blurred or a move uneven | `useCanvasSettlingBlock` |
| the menu, adding a widget or a note, a post-it's dialogs | `CanvasPopoversBlock` |
| the ground and the stars; the light at an edge | `CanvasSkyBlock`; `CanvasEdgeGlowBlock` |
| which tiles are on the screen, where the toolbar stands | `canvasViewBlock` (sums only) |
