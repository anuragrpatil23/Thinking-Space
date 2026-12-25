# UIKit: buttons and typing

What is pressed, and every field that takes typed input.

Everything here comes from UIKit (Thinking Space's own, not Apple's): `import { … } from '@/kit/UIKit'`. Every other piece: [the map](../KIT.md).

| Piece | What it does |
|---|---|
| `Button` | A button with words. `variant`: `default` (filled, the one main action), `outline` (every other one, Cancel too), `accent` (filled with the person's own colour, only for the one Done that ends a mode in a bar), `link` (words that only lead somewhere). `destructive` for what takes something away. `size`: `sm` 28px, `md` 32px (leave it out), `lg` 36px. `busy` while it works: it is held at once and cannot be pressed twice, and after 0.3 s a spinner stands in place of its icon (or its words) at the same width. `busyLabel="Starting…"` where words say more; pass it always. Never swap the words by hand. `done="Copied"` for a moment after, `on` for a toggle. |
| `IconButtonBlock` | A button that is only an icon: `<IconButtonBlock icon={Plus} label="Add bed" onClick={add} />`. `label` is required (tooltip and screen reader). Takes `size`, `on`, `busy`, `done` and `destructive` as `Button` does. **Not for:** A main action: give that a word. |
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
| `SliderFieldBlock` | An amount set by feel, or one wish weighed against another: `ends={['Price', 'Weight']}` under the track. `onChange` with every move, `onDone` when it is let go: save there. `says` is the value in words, for a screen reader. An exact number: `NumberFieldBlock`. |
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
