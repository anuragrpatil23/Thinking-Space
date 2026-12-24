import { useLayoutEffect } from 'react'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { setKeyboardDoneShownBlock } from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'

/** While `active`, the keyboard comes up without the blue ✓. Only for a page with its own way to put it away
 *  (IOS-NATIVE-CHROME.md, "The keyboard"). Before paint, so that it is said when the field takes the focus. */
export function useKeyboardWithoutDoneBlock(active: boolean): void {
  useLayoutEffect(() => {
    if (!active || !isCapacitorNative()) return
    const say = (shown: boolean) => { setKeyboardDoneShownBlock(shown).catch(() => {}) }
    say(false)
    return () => say(true)
  }, [active])
}
