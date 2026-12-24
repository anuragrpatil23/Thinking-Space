import { useCallback, useLayoutEffect, useRef } from 'react'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { forgetNativeTabPictureBlock, leavingNativeTabBlock } from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'

/** A dialog, a sheet or the search lies over the page. The hidden pages of other tabs may hold one too. */
const pageIsCovered = () => [...document.querySelectorAll('[aria-modal="true"], [data-ltm-sheet]')]
  .some(one => one.getClientRects().length > 0 && getComputedStyle(one).visibility !== 'hidden')

/**
 * The small pictures on the iPhone's and iPad's tab cards. What it returns is called just before another
 * tab comes to the front: the shell copies the screen while the page still stands there. Nobody waits for
 * it; a picture that came after the next tab was drawn is of the wrong page, and is forgotten.
 */
export function useTabPicturesBlock(activeTabId: string): () => void {
  const shownRef = useRef({ tabId: activeTabId, at: 0 })
  useLayoutEffect(() => { shownRef.current = { tabId: activeTabId, at: Date.now() } }, [activeTabId])

  return useCallback(() => {
    if (!isCapacitorNative()) return
    const leaving = shownRef.current
    leavingNativeTabBlock(leaving.tabId, pageIsCovered()).then((at) => {
      const next = shownRef.current
      if (next !== leaving && at >= next.at) return forgetNativeTabPictureBlock(leaving.tabId)
    }).catch((error: unknown) => console.warn('[useTabPicturesBlock] No picture of the tab:', error))
  }, [])
}
