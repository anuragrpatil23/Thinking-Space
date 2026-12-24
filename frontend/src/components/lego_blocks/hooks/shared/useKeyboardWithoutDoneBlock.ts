import { useLayoutEffect } from 'react'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { setKeyboardDoneShownBlock } from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'

/** While `active`, the keyboard comes up without the blue ✓. Only for a page with its own way to put it away
 *  (IOS-NATIVE-CHROME.md, "The keyboard"). Before paint, so that it is said when the field takes the focus.
 *  For a part that is there from the start (the search): the app outlives its page, and a page ended by iOS while
 *  `active` never took it back, so the new one says how it is when it comes up. */
export function useKeyboardWithoutDoneBlock(active: boolean): void {
  useLayoutEffect(() => {
    if (isCapacitorNative()) setKeyboardDoneShownBlock(!active).catch(() => {})
  }, [active])
}
