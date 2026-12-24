# UIKit: boards

**"A board" is one of two things.** Cards that move through stages, in columns: `BoardBlock`. Things joined by what led to what, on a canvas you move and zoom: `LinkedBoardBlock` on a `BoardSheetBlock`. The page around it, buttons and fields: [uikit-pages.md](uikit-pages.md).

Everything on this page comes from UIKit: `import { BoardBlock } from '@/kit/UIKit'`. The other kits, and which piece answers which need: [the map](../KIT.md).

**UIKit here is Thinking Space's own, imported from `@/kit/UIKit`. It is not Apple's UIKit, which only the Swift files in `frontend/ios` use (`import UIKit`).**

## Columns of cards

| Piece | Use it when | Not for |
|---|---|---|
| `BoardBlock` | Things that move through three to five stages. Columns narrow so that four or five fit; past that the board scrolls sideways, and fades where there is more. Drag with a mouse; a "Move to" menu everywhere. Props `columns` (`BoardColumnBlock[]`), `items`, `itemKey`, `columnOf`, `onMove`, `renderCard`, `onCardClick`, `onAdd`. | More than five stages, or when order within a stage matters. |

## A canvas, and what is selected on it

These are si-research's and F9's boards, made general. A board answers "how do these connect, and in what order did they happen"; a table cannot.

| Piece | Use it when | Not for |
|---|---|---|
| `BoardPageBlock` | A view whose board is the whole page: one slim bar that never moves (title, actions) and the canvas under it, edge to edge. Pass `canvas`, `onBack={null}`, `backLabel=""`, `title`, `actions`. Use it in place of `TabPageBlock` for that view. | A page with other content than the board. |
| `BoardSheetBlock` | The canvas a board sits on: drag to move, pinch or ctrl-scroll to zoom, a small map in the corner, dots that can be turned off. Pass `canvas`, `fill`, and `dots` / `onDotsChange` from `useBoardDotsBlock()`. | Anything that is not a board. |
| `useBoardDotsBlock` | The person's dots setting, the same on every board: `const [dots, setDots] = useBoardDotsBlock()`. | — |
| `centreOnBoardBlock` | Brings one box on a board to the middle of the view, as after a search picks it: `centreOnBoardBlock(element)`. The canvas moves to it at any zoom; a sheet that scrolls is scrolled. Call it after the box is drawn (open its branch first). | Showing where something is without moving the board: light it. |
| `LinkedBoardBlock` | Things grew out of one another and that is what the person wants to see: pale boxes joined by arrows, time running down, the day in handwriting at the left. Props `title`, `layout`, `boxOf` (id → a `LinkedBoardBoxBlock`: `kind, title, fill, parked, note, branches`), `isDashedLink`, `selected`, `onSelect`, `onToggleBranch`. `fill` is a `BoardFillBlock` name (`mint`, `cyan`, `lavender`, `pink`, `amber`, `idea`, …): one fill per kind of thing, the same everywhere. | Things with no links between them: that is a table or a `BoardBlock`. |
| `layoutLinkedBoardBlock` | Works out where each box goes, from `LinkedBoardNodeBlock`s (`id, day, parents`). Returns a `LinkedBoardLayoutBlock`. Wrap in `useMemo`. Places are never stored: they follow the links. | — |
| `BOARD_FILL_BLOCK` | The fills of a board's boxes, as class names, for a box you draw yourself: `BOARD_FILL_BLOCK.mint`. Give each one meaning and keep to it. `boardPastelBlock(name)` gives a named thing its own soft colour, `[dot, ring]`, the same everywhere. | Anything not on a board: `TONE_CLASS_BLOCK`. |
| `BOARD_BADGE_GREEN_BLOCK`, `BOARD_BADGE_RED_BLOCK`, `BOARD_MARK_PINK_BLOCK` | The board's strong colours, as class names: a result that is good or bad (white words on it), and a small round mark. | Anything not on a board: `ChipBadgeBlock` with a `tone`. |
| `BOARD_SERIF_STYLE_BLOCK`, `BOARD_HAND_FONT_STYLE_BLOCK`, `BOARD_HAND_ORANGE_BLOCK` | A board's lettering, as `style`: the serif its statements are set in, the handwriting of its headings, dates and notes in the margin, and the orange that handwriting often has. | A page's own words. |
| `InspectorPanelBlock` | Something is selected on a board (or a row) and the person wants to see how it connects while still using the board. Goes in `TabWorkspaceBlock`'s `inspector`. Props `meta`, `title`, `action` (one button, usually "Read it"), `onClose`; inside it `InspectorSectionBlock`s (`action`: one small button at the right of the label) ("Led here by", "Led to") holding `InspectorLinksBlock` (`InspectorLinkBlock[]`: `key, kind, label, note, onOpen`). | Reading at length, or a form. |
