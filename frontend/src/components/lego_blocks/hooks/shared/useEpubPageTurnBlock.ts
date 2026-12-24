import { useCallback, useRef, type RefObject } from 'react'
import type { EpubReadingPlaceBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingPositionBlock'
import type { EpubSettingBlock } from '@/components/lego_blocks/units/epubSettingBlock'
import { flipEpubPageBlock, isTouchPhoneBlock, type EpubPageFlipRendererBlock } from '@/components/lego_blocks/units/epubPageFlipBlock'
import { PDF_PAPER_THEME_BACKGROUNDS_BLOCK } from '@/services/lego_blocks/units/pdfPaperThemeBlock'
import type { View } from '@/vendor/foliate-js/view.js'

/* A turn has settled this long after foliate says it is done. */
const TURN_SETTLE_MS_BLOCK = 60

/** One page on or back, for every way of asking: button, key, trackpad, finger
    (useEpubTurnGesturesBlock), pacer. The function stays the same. */
export function useEpubPageTurnBlock(params: {
  viewRef: RefObject<View | null>
  bookRef: RefObject<HTMLElement | null>
  place: EpubReadingPlaceBlock
  setting: EpubSettingBlock
  /** The page showing is about to leave. */
  onLeave: () => void
  /** The next page lies still, or the turn went nowhere. */
  onSettled: () => void
}): (direction: 1 | -1) => void {
  const { viewRef } = params
  const paramsRef = useRef(params)
  paramsRef.current = params

  /* Paged reading turns with the 3D leaf (epubPageFlipBlock). Left to
     foliate's own slide: continuous scroll, right-to-left books (the leaf is
     staged left-to-right), and phones, where per-turn page copies cost
     memory the iOS budget does not have. */
  const turnPage = useCallback((direction: 1 | -1) => {
    const { bookRef, place, setting: { prefs, spread, look }, onLeave } = paramsRef.current
    place.touch()
    const view = viewRef.current
    if (!view?.renderer) return
    const live = () => (direction > 0 ? view.next() : view.prev())
    onLeave()
    const settle = () => { window.setTimeout(() => paramsRef.current.onSettled(), TURN_SETTLE_MS_BLOCK) }
    const stage = bookRef.current
    const rtl = (view.book as { dir?: string } | undefined)?.dir === 'rtl'
    if (!stage || prefs.flow !== 'paginated' || rtl || isTouchPhoneBlock()) {
      void Promise.resolve(live()).finally(settle)
      return
    }
    void flipEpubPageBlock({
      renderer: view.renderer as unknown as EpubPageFlipRendererBlock,
      stage,
      direction,
      spread,
      paper: PDF_PAPER_THEME_BACKGROUNDS_BLOCK[look],
      night: look === 'night',
      turn: async () => {
        /* The leaf is the animation; the live view underneath jumps. */
        view.renderer.removeAttribute('animated')
        try {
          await live()
        } finally {
          view.renderer.setAttribute('animated', '')
        }
      },
    }).finally(settle)
  }, [viewRef])

  return turnPage
}
