// How a selected thing looks, everywhere: a quiet fill and a mark on its edge
// (colours in themes/selection.css). The mark, not the colour, says it is
// selected; a focus ring goes all the way round, so the two never look alike.
// A filled main action button is not a selection and stays filled.

/** A row or a rail icon: the mark runs down its leading edge. */
export const SELECTED_ROW_CLASS_BLOCK = 'bg-selected text-foreground shadow-mark-row'

/** A tab, or the picked choice of a switch: the mark runs along its foot. */
export const SELECTED_TAB_CLASS_BLOCK = 'bg-selected text-foreground shadow-mark-foot'

/** The explorer's open file: the same, in the colour picked in Settings, else the Mac's accent. */
export const SELECTED_FILE_CLASS_BLOCK = 'bg-selected-accent text-foreground shadow-mark-file hover:bg-selected-accent'

/** Focus for the keyboard, on anything that can also be selected. */
export const FOCUS_RING_CLASS_BLOCK = 'outline-none focus-visible:ring-2 focus-visible:ring-ring'
