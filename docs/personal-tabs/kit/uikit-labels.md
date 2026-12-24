# UIKit: labels, colours and icons

What marks a thing: a label, a colour of its own, an icon.

Everything here comes from UIKit (Thinking Space's own, not Apple's): `import { … } from '@/kit/UIKit'`. Every other piece: [the map](../KIT.md).

| Piece | Use it when | Not for |
|---|---|---|
| `ChipBadgeBlock` | A label that only says something: a state, a kind, a tag, a count. `tone` (`LabelToneBlock`) by what it means: `neutral`, `info`, `good`, `warn`, `bad`, or a category colour (`ToneBlock`) for a kind. `size`: `md` beside text, `sm` in a dense row. `icon`, or `dot` for something that goes on. | Anything pressed: `ChipBlock`. The older `color` (`ChipColorBlock`), which also puts a capital on every word: `tone`. Decoration: the words must say it without the colour. |
| `ChipBlock` | A chip that is pressed. `on` makes it a filter (a check shows it is on, and its width stays), `menu` adds a chevron, `count` a number, `onRemove` a cross of its own (`removeLabel`). `clear` has no edge and no fill, for a chip that opens a menu to pick from. `size`: `md` (28px), `sm` (24px). | One choice of a few that all show: `WorkspaceSegmentedBlock`. An icon alone: `IconButtonBlock`. |
| `TagLabelBlock` | A tag, the same everywhere in the app: its own colour, always the same for that word, or `color` when the person picked one. `onRemove` adds a cross. | A state or a kind: `ChipBadgeBlock`. Typing tags: `TagsFieldBlock`. |
| `TagChipListBlock` | A thing's tags in a row that wraps: `tags`, `getTagColor`, `overflowCount` for “+3”, `emptyMessage`. | Tags that are pressed to filter: `ChipBlock`. |
| `ProjectColorAreaBlock` | A part of a page that belongs to one project, on a faint wash of its colour. `project` as for `ProjectColorMarkBlock`. | Every row of a list: give the row a mark. |
| `ProjectColorNameBlock` | A project's name in its colour, dark or light enough to be read as text. In the sidebar it is the `drawnLabel` of a group or a row; a row under it with `project` has its icon and name in the same colour. | Any other text. |
| `ProjectColorMarkBlock` | A small square in a project's own colour, the one its folder and its charts have: `project` is its key or its name. With `className` and `width` it is a bar. | A thing in a project: `TONE_CLASS_BLOCK`. |
| `TONE_CLASS_BLOCK` | The colour of something the person made and named, the same everywhere: `TONE_CLASS_BLOCK[tone]` has `text`, `dot`, `wash` (a soft fill) and `line` (a border colour) as class names. `ToneBlock` is the name of one: `blue`, `teal`, `violet`, `orange`, `rose`, … | A state (good, late, wrong): `ChipBadgeBlock`, or a `tone` on the piece. |
| `cn` | Joins class names, leaves out what is false, and lets the last one win: `cn('p-3', isOpen && 'bg-muted', className)`. | — |

## Icons

`APP_ICONS` is the app's icon store: one icon for each thing the app names, so a place, a kind of thing or a common action looks the same in the rail, ⌘K, Settings and every tab. `APP_ICONS.delete` is the bin, `APP_ICONS.back` the left chevron, `APP_ICONS.note` a note, `APP_ICONS.explorer` Thinking Space. Pass it wherever an icon goes: `<IconButtonBlock icon={APP_ICONS.refresh} label="Fetch again" />`. The list is in the store's own file (the kit's index names it), and a line on when to use each is in its notes file beside it; `AppIconMeaningBlock` is the name of one meaning, `AppIconBlock` what the store holds.

**It is not a fence.** For a meaning the store does not have, import any icon from `lucide-react`, or draw your own (24 box, 2 wide, round ends, `currentColor`). Use the store's icon when you mean the store's thing: a delete is always `APP_ICONS.delete`, never another bin. When a meaning you add is likely to be shared (a second tab or screen will name the same thing), add it to the store in one line, and its note in the notes file; `tests/appIcons.test.ts` checks that no two meanings share an icon without a note saying why.
