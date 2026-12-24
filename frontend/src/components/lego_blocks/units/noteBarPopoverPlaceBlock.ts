import type { RefObject } from 'react'

/** Where a popover of New Note's title bar opens: under its own button, or on a
 *  phone, where it is nearly as wide as the screen, centred under the bar. */
export function noteBarPopoverPlaceBlock(trigger: RefObject<HTMLElement | null>, phoneBar: RefObject<HTMLElement | null> | null) {
  return { anchor: phoneBar ?? trigger, opener: trigger, align: phoneBar ? 'center' as const : 'end' as const, gap: 6, layer: 50 }
}
