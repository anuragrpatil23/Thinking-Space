// How a selected thing looks, everywhere (values in themes/selection.css). A
// filled main action button is not a selection and stays filled.

/** On a darker ground (the top tab, a switch's picked choice): a raised surface, white with a soft shadow by day, a lighter fill
 *  in the dark. Its label is semibold and its icon in the text colour, so it
 *  does not rest on colour alone. */
export const SELECTED_CLASS_BLOCK = 'bg-raised font-semibold text-foreground shadow-picked'

/** A rail icon or a sidebar row. The same raised surface where the theme's ground
 *  is dark enough to show it; on a near-white one (Classic and Kraft by day) a soft
 *  fill with no shadow, in Classic the grey of the explorer's open folder. A list that scrolls needs a few px
 *  inside its edges, or the shadow is sliced flat. */
export const SELECTED_ROW_CLASS_BLOCK = 'bg-selected-row font-semibold text-foreground shadow-picked-row'

/** On a white panel, where raised white would not show: a quiet tint. */
export const SELECTED_ON_PANEL_CLASS_BLOCK = 'bg-selected-quiet font-semibold text-foreground'

/** The explorer's open file: a tint of its own colour. */
export const SELECTED_FILE_CLASS_BLOCK = 'bg-selected-accent font-semibold text-foreground hover:bg-selected-accent'

/** Focus for the keyboard, on anything that can also be selected. */
export const FOCUS_RING_CLASS_BLOCK = 'outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** A filter that is on or off, beside others on a white panel ("Unread", "By theme"). Off it is
 *  a grey chip; on it takes the `info` colour, since a tint alone would not tell it from the rest. */
export const filterChipClassBlock = (on: boolean): string => [
  'inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-lg px-2.5 text-body font-medium transition-colors',
  FOCUS_RING_CLASS_BLOCK,
  on ? 'bg-info-vivid/15 text-info-strong hover:bg-info-vivid/25' : 'bg-muted text-foreground hover:bg-border/70',
].join(' ')
