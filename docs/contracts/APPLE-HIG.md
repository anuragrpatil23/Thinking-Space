# Apple HIG Contract (Enforced, 2026-12-22)

Thinking Space behaves like an app made for the Mac, the iPhone and the iPad:
it follows Apple's Human Interface Guidelines for behaviour, layout and
controls. Anurag, 2026-12-22: "lets use the apple design guide and standards
for thinking space".

It keeps its own identity: the Home moon world, the four themes (Classic, Kraft,
Ink, Moon, UI-STYLES.md), its icons and its words. It never copies one of Apple's
apps screen for screen, and never uses Apple's marks, logos or SF Symbols
artwork. The guidelines decide how a thing behaves and how big it is, not what
the app looks like.

Colours, type names, corners and shadows are in [UI-STYLES.md](UI-STYLES.md);
this file says which of them the guidelines ask for, and which kit piece
carries each rule. When the two disagree, raise it; do not pick one quietly.

## Why

Anurag, 2026-12-22: "it should feel like a very very polished mature app. not
at all like a web app." What made it feel like a web page was always one of the
same few things: a pointing hand over every button, a black ring after a click,
the browser's own fields and checkboxes, text that a double-click selects, a
field that zooms the iPhone's page. Each is a place where the browser's default
was left in, where a Mac or iPhone app has a settled answer. The guidelines are
that answer, written once.

## The rules, and the piece that carries each

| Rule | What it means here | Carried by | Guarded by |
|---|---|---|---|
| **Pointer** | The arrow over every control: a button, a row, a chip, a tab, a menu item, a switch. The pointing hand only over words or a figure that take you somewhere: a link (in a page, a PDF, the app), and a figure that opens what it is made of (`ltm-leads`). A row that opens keeps the arrow, as in Finder. A text field shows the I-beam; nothing else does. | `themes/focus.css` (arrow on every control role, the hand on `[role="link"]` and `ltm-leads`) | `tests/pointerCursor.test.ts` (no `cursor-pointer`, no inline `pointer`) |
| **Focus** | A focus ring only when moving with the keyboard (Tab, Shift-Tab, F6), never after a click or tap, never after arrow keys inside a menu or a note (the file list's arrows do show it: there it is the only sign of the row). The ring is the accent the person chose (`--accent-line`), 2px, outside the control, 3:1 against what is under it. A text field shows where typing goes after a click too: the accent border and a soft halo. Shift-F10 opens the menu a right-click opens, on what has the focus (`keyPressBlock.ts`). What a drag does, keys do too: a pane's edge (arrows, Enter), a card on Home (arrows move, Shift sizes, Enter picks, Option-F10 its toolbar: `useCanvasKeysBlock.ts`). F6 and Shift-F6 go round the top bar, the rail, a page's side menu and the page, each where it was left. A page that opens takes the focus with nothing to see; what closes gives it back to what opened it. | `keyboardNavBlock.ts`, `windowPartsBlock.ts`, `themes/focus.css`, `FOCUS_RING_CLASS_BLOCK`, `ControlsBlock` fields | `tests/keyboardNavBlock.test.ts`, `tests/windowPartsBlock.test.ts`, `tests/themeContrast.test.ts` |
| **Text field** | The Mac's field: a hairline, the card's colour (white by day), a slightly firmer edge on hover, the accent on focus, red edge and halo when wrong with the message under it. No spinner arrows, no autofill colour, no browser clear button. A key or password is set in a fixed-width face, with Show and Paste inside, and nothing offered by a password manager. | `InputBlock`, `TextAreaBlock`, `PasswordInputBlock`, the `FieldsBlock` fields, `themes/controls.css` | `tests/plainControls.test.ts` (no plain `<input>`, `<textarea>`, `<select>`) |
| **Composer and compound fields** | Text and the controls that act on it are one object: one container, one corner, one focus edge (a 2px accent border on the container, never the text area alone), controls inside at one height (28px) in one corner family. A search with a filter, a field with a unit or a button inside, a reply box: the same rule. Text written straight onto a surface (a canvas card) has no box, so it takes the quiet composer: the same caret, placeholder and selection, no frame. | `ComposerBlock`, `ComposerPillBlock`, `ComposerActionBlock`, `FieldActionBlock`, `PasswordInputBlock`, `SearchFieldBlock`, `NumberFieldBlock` (`unit`) | |
| **Pop-up button and menu** | A pick of one from a list opens the app's menu on the Mac (`NativeSelectBlock`, `SelectFieldBlock`, `ContextMenuBlock`, `OverflowMenuButtonBlock`). A menu row highlights where the pointer or arrow is, and marks the chosen one with a tick, not a fill. Rows are 24px with a mouse and 44pt under a finger. A menu holds actions only: how something stands is at most one quiet line under each group (an entry of kind `note`), red when it failed, and the details open from a row ("Sync status…"). What a right-click opens, a finger opens by press and hold: iOS sends no such event, so the element around it spreads `useHoldForMenuBlock()` (`tests/holdForMenu.test.tsx`). | the pieces named | |
| **Segmented control** | Two to five choices that are always visible, one picked: the picked one is raised, never filled with the text colour. | `WorkspaceSegmentedBlock` (`SELECTED_CLASS_BLOCK`) | |
| **Switch and checkbox** | A switch for a setting that takes effect at once; a checkbox for a choice in a list or a form. On is the accent (`--control-on`), never black. | `Switch`, `SwitchFieldBlock`, `CheckboxBlock`, `InputBlock type="checkbox"` | |
| **Selected and picked** | A selected row is a raised tile; the open item of a list, table or set of cards has a line in the accent as well (UI-STYLES, "What is selected"). A filter that is on is a pale accent chip. A picked day is an accent disc. Never a solid block of the text colour: that is the main button's look only. | `selectedStyleBlock.ts`, `ChipBlock` | |
| **Buttons** | One filled button per view, for the main action; every other button with words has an edge, Cancel too (Done in a bar is filled with the accent), and only an icon may be bare. Capsules, as in current macOS. Pressed is darker and slightly smaller, never only a hover colour. While it works it shows a spinner and cannot be pressed again. All of it is in the piece (UI-STYLES, "Buttons"). A button says what it does ("Save", "Remove key"), not "OK". | `Button`, `IconButtonBlock`, `ActionBarBlock` | |
| **Sizes** | Mac controls: 28px small, 32px regular, 36px in a form (`controlSize` `sm`, `md`, `lg`). Touch: every target at least 44pt (`ltm-touch-target`, `ltm-touch-row`; `ltm-touch-reach` for a control that keeps a smaller look, which takes touches 44pt tall; fields of `md` and `lg` and sidebar rows grow to 44pt), and text in a field at least 16px so iOS does not zoom the page. | `ControlsBlock` sizes, `ltm-touch-target`, `themes/touch.css` | `tests/plainControls.test.ts` (fields carry the 16px rule), `tests/smallScreenRules.test.ts`, `npm run look -- PAGE --phone --audit` |
| **Type** | The Mac's body is 13pt (`text-body`), labels 11 to 12pt (`text-caption`, `text-label`), titles up from 15pt. On the iPhone the body is 17pt (`text-section`) and nothing a person reads is under 13pt: `text-caption`, `text-label` and `text-xs` are 13px there by themselves (`themes/touch.css`). The iPad has a density of its own, in the same file: body 15, small words 13, titles two up, and a workspace's sidebar of 240px upright and 280px turned (`--sidebar-width`). An iPad window of a phone's width is the phone. An upright iPad gives a list the whole page until something is opened (`ltm-list-beside-page`). Sentence case everywhere, never capitals for a label. | UI-STYLES "Type" | `scripts/style-drift.mjs` |
| **The system's text size** | On the iPhone and iPad the pages follow the size set in the system's Settings, and everywhere the one chosen in the app's (Appearance, Text size), which wins and never goes so far that a row changes its shape. What is read (a note, a book, an article) follows all the way; the pages' words to 1.7 times, labels, controls (their words too, `data-on-control`), charts and titles to 1.35, a page's large title half of that. Never a zoom: spacing, icons and the native bars stay. Rows get taller instead of cutting words, and from the first accessibility size on what stood side by side may go under one another (`largest-text:` in a class). At the usual size nothing changes. | the named font sizes, `themes/text-size.css`, `useSystemTextSizeBlock`, `textSizeChoiceBlock` | `tests/systemTextSize.test.ts`, `npm run look -- PAGE --phone --text accessibility-extra-large --audit` (words that did not grow, are cut off or lie over others) |
| **Menus, sheets, popovers** | A menu for a short list of actions; a popover for a small panel tied to the thing it came from (Mac); a sheet for a task that must finish or be cancelled (a form, a confirmation). On the iPhone a popover becomes a sheet from the bottom. | `ContextMenuBlock`, `NoteTagsPopoverBlock` and other popovers, `SidePanelBlock`, `DialogBlock` | |
| **Full words on hover** | A name that is cut off shows all of it on hover, and a control that is only an icon says its name. No screen writes that itself; a `title` it did write stays. | `hoverNamesBlock.ts`, one listener for the app | `tests/hoverNames.test.ts` |
| **The usual keys** | ⌘F goes to the page's search field (`type="search"`, or inside `data-ltm-page-search`), or finds in the open document; ⌘Z takes back what a notice offers to undo, never while something is being written; ⌘, opens Settings. | `pageKeysBlock.ts`, `useAppShortcutsBlock` | `tests/pageKeys.test.ts` |
| **Destructive actions** | Deleting asks first, in a dialog that names the thing and says what will be lost, with the destructive button in red and Cancel as the default for Escape. What can be undone is done at once, with an Undo, instead of asking. | `ConfirmDialogBlock`, `useConfirmDialogBlock` | |
| **Text selection** | The words of a control (a button, a tab, a menu row, a label) are not selected by a double-click or a long press, and an icon is not dragged as a picture. What is read (a note, prose, a field) is selectable. | `themes/focus.css` | |
| **Motion** | Short and purposeful: a push for going deeper, a fade or a small scale for something appearing, nothing that bounces a page. Everything respects Reduce Motion. | `themes/motion.css` | |
| **Accessibility** | Every control has a name a screen reader can say; focus can reach every control with Tab; colour is never the only signal (a picked item is also semibold or ticked); contrast as in UI-STYLES. | the kit pieces' `aria-*` props | `tests/themeContrast.test.ts`, `npm run look -- PAGE --keys`, `--names` |
| **Increase contrast, Reduce transparency** (iPhone, iPad) | The shell writes `data-ltm-contrast` and `data-ltm-solid` on `<html>`; one file answers them, never a page: quiet text 7:1, edges 3:1, nothing shows through. Without the setting nothing changes. | `themes/contrast.css` | `tests/contrastSetting.test.ts`, `npm run look -- PAGE --contrast --solid` |
| **Wording** | Short, plain, sentence case, saying what happens ("Remove this key"), in the person's words, not the program's. Errors say what went wrong and what to do. | | |

## What floats

Every popover, menu, hover card, dialog and sheet keeps these by itself, because the kit piece it is built on does. A screen never handles them.

| Case | What happens | Carried by |
|---|---|---|
| Near a window edge | It turns to its anchor's other side, or moves along the edge. A menu at the pointer slides up from the bottom. 8px stay clear. | `placeOverlayBlock.ts` (floating-ui; Radix's tooltip uses the same copy) |
| Taller or wider than the room | Never larger than the room there is: it scrolls inside, and a header or footer stays (`scroll={false}`). | the same, `PopoverBlock`, `DialogBlock` |
| Safe areas and the on-screen keyboard | They are not part of the room, for a full-screen sheet too (`--ltm-safe-*`, `--ltm-keyboard-inset`, the visual viewport). | `overlayInsetsBlock` |
| The window changes, the page scrolls | It follows its anchor, and closes when the anchor has scrolled out of sight. A menu at a point closes on a scroll. | `keepOverlayPlacedBlock`, `ContextMenuBlock` |
| Opened from another one | It is drawn above what it came from, whatever its usual layer. | `overlayStackBlock.ts` |
| Escape | Closes the top one only. Inside an editor it leaves editing first. | the same |
| A press outside | Closes a popover or menu and does what was pressed. A sheet or dialog has a scrim, which only closes it. | the same |
| Keyboard | Opened with the keyboard, the focus goes in; a dialog always takes it. Tab stays inside. Closed, the focus goes back. Opened from a menu's row, it gives the focus back to the menu's button. In a menu: arrows, Home, End and a row's first letters. | `useOverlayBlock`; `PopoverBlock` for anything with `role="menu"` |
| A screen reader | Under a sheet or dialog it does not hear the page, only what is announced (`aria-live`). Closed, the page is as it was. | `pageBehindBlock.ts` |
| Mounted while closed, so that it can slide | Closed, Tab and a screen reader pass it by (two such sheets were ten unseen stops on every page, 2026-12-23). Open, it does all of the above. | `KeptSheetFocusBlock` |
| Its place is hidden behind another | A menu closes; anything that may hold typed text is hidden, not removed (switching-places.md). | `useOverlayBlock` |
| Reduce Motion | It appears without moving. | `themes/motion.css` |

Guarded by `tests/overlays.test.tsx` (every side, every corner, too tall, too wide, a tiny window, the keyboard, one over another) and `tests/kitOverlays.test.ts` (no new hand-made one; its list names those that stay, and why).

## Where it is not followed, and why

- **The web build** shows the browser's own right-click menu: it is a web page there. The Mac app has its own (`electron/src/lego_blocks/contextMenusBlock.ts`).
- **The Home moon world and the canvas boards** draw their own scene; the rules above apply to their controls, not to the scene.

## Adding to it

A new rule names the kit piece that carries it and, where a test can see it
cheaply, the test that guards it. A rule no piece carries is a piece that is
missing: build it in the kit (docs/personal-tabs/KIT.md), not in one screen.
