// How a selected thing looks, everywhere (values in themes/selection.css). A
// filled main action button is not a selection and stays filled.

/** A switch's picked choice: a raised surface, white with a soft shadow by day, a lighter fill
 *  in the dark. Its label is semibold and its icon in the text colour, so it
 *  does not rest on colour alone. */
export const SELECTED_CLASS_BLOCK = 'bg-raised font-semibold text-foreground shadow-picked'

/** A rail icon or a sidebar row: a white tile with dark text, by day and at night. `ltm-tile` gives everything
 *  in it the daytime colours, so a count or a dot there needs no rule of its
 *  own (a `dark:` class inside would be wrong). Its edge is a little firmer
 *  where the theme's ground is near white (Classic and Kraft by day). A list
 *  that scrolls needs a few px inside its edges, or the shadow is sliced flat. */
export const SELECTED_ROW_CLASS_BLOCK = 'ltm-tile bg-tile font-semibold text-foreground shadow-picked-row'

/** The open tab at the top: the same tile, its shadow the softer one. */
export const SELECTED_TAB_CLASS_BLOCK = 'ltm-tile bg-tile font-semibold text-foreground shadow-picked'

/** The one that is open or picked, in a list, a table or a set of cards: raised, with a thin line in the accent.
 *  The line lies on it (`.ltm-picked`), so nothing moves and nothing cuts it off. A pointer over it changes nothing. */
export const SELECTED_ITEM_CLASS_BLOCK = 'ltm-picked bg-picked shadow-picked-row'

/** The explorer's open file: the same tile. Its number's disc, or its icon, is in the accent. */
export const SELECTED_FILE_CLASS_BLOCK = `${SELECTED_ROW_CLASS_BLOCK} hover:bg-tile`

/** Focus for the keyboard, on anything that can also be selected. */
export const FOCUS_RING_CLASS_BLOCK = 'outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** A filter that is on or off, beside others on a white panel ("Unread", "By theme"). Off it is
 *  a grey chip; on it takes the `info` colour, since a tint alone would not tell it from the rest. */
export const filterChipClassBlock = (on: boolean): string => [
  'inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-control px-2.5 text-body font-medium transition-colors',
  FOCUS_RING_CLASS_BLOCK,
  on ? 'bg-info-vivid/15 text-info-strong hover:bg-info-vivid/25 active:bg-info-vivid/30' : 'bg-muted text-foreground hover:bg-border/70 active:bg-border',
].join(' ')

/** A row that goes from edge to edge of its rounded panel: the first and the last take the panel's
    corners, or the panel would cut a picked one's line off there. */
export const EDGE_ROW_CLASS_BLOCK = 'first:rounded-t-[inherit] last:rounded-b-[inherit]'
