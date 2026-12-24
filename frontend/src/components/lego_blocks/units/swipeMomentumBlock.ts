import { RUBBER_BAND_TAIL_DELTA_PX_BLOCK, RUBBER_BAND_TAIL_IGNORE_MS_BLOCK } from '@/components/lego_blocks/units/pdfPageSpringBlock'

/* Whether a trackpad's wheel events are fingers or the momentum after them. The
   browser does not say; the sizes of the deltas do. */
export function createSwipeMomentumBlock() {
  /* Size of the previous delta, and how many in a row have shrunk. */
  let lastDelta = 0
  let shrinking = 0
  let quietUntil = 0

  return {
    /** The page was let go: what still comes in is momentum. */
    released: (now: number) => {
      shrinking = 0
      quietUntil = now + RUBBER_BAND_TAIL_IGNORE_MS_BLOCK
    },

    /* The momentum tail after a release. Recognised by shape, not size: a
       fast swipe's tail is large, and filtering by size let it start fresh
       pulls, so the page sprang back two or three times. While deltas keep
       shrinking it is the same momentum; a delta that grows again is a new
       swipe. */
    isTail: (size: number, now: number): boolean => {
      if (now >= quietUntil) return false
      if (size <= lastDelta * 1.05) {
        lastDelta = size
        return true
      }
      quietUntil = 0
      lastDelta = 0
      return false
    },

    /* Fingers lifted. macOS momentum is a steadily decaying run of deltas
       (30, 27, 24…), which a hand dragging the page rarely produces; three
       shrinking in a row means the fingers are off the trackpad. Waiting for
       the tail to reach zero instead is what left a pause between the end of
       the swipe and the spring. */
    hasLifted: (size: number, stretched: boolean): boolean => {
      shrinking = stretched && size < lastDelta * 0.97 ? shrinking + 1 : 0
      lastDelta = size
      return stretched && (size <= RUBBER_BAND_TAIL_DELTA_PX_BLOCK || shrinking >= 3)
    },
  }
}
