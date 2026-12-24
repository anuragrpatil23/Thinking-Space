import {
  currentTranslateXBlock,
  RUBBER_BAND_DEAD_ZONE_PX_BLOCK,
  RUBBER_BAND_EASING_BLOCK,
  RUBBER_BAND_REACH_PX_BLOCK,
  RUBBER_BAND_RELEASE_MS_BLOCK,
  RUBBER_BAND_TAIL_DELTA_PX_BLOCK,
  RUBBER_BAND_TAIL_IGNORE_MS_BLOCK,
  rubberBandBlock,
  springBackBlock,
  unrubberBandBlock,
} from '@/components/lego_blocks/units/pdfPageSpringBlock'

export interface PdfSidewaysPullBlock {
  /** A wheel event that is not a zoom. Cancels it where the pull takes it. */
  wheel: (event: WheelEvent) => void
  /** Leaves the page at rest. */
  dispose: () => void
}

/* The sideways rubber band. On a page narrower than the window there is
   nothing to scroll, so any sideways pull stretches; on a wider page, pushing
   past its left or right edge stretches instead of stopping dead. Either way it
   springs back once the pull and its momentum end. While stretched, swiping
   back unwinds the stretch first and only then scrolls. Vertical travel is
   applied by hand in the same event so a diagonal pull stays diagonal. */
export function createPdfSidewaysPullBlock(viewport: HTMLElement, columnOf: () => HTMLElement | null): PdfSidewaysPullBlock {
  /* How far the page has been pulled, before the band's resistance. */
  let offset = 0
  /* The stretch actually on screen, which can trail `offset` by a frame. */
  let shown = 0
  /* Sideways travel absorbed by the dead zone in this swipe. */
  let pending = 0
  /* Size of the previous delta, and how many in a row have shrunk. */
  let lastDelta = 0
  let shrinking = 0
  let quietUntil = 0
  let releaseTimer: number | null = null
  let frame: number | null = null
  /* Measured once per swipe, not per event. */
  let swipe: { narrow: boolean; at: number } | null = null

  const cancelWaiting = () => {
    if (releaseTimer !== null) window.clearTimeout(releaseTimer)
    if (frame !== null) window.cancelAnimationFrame(frame)
    releaseTimer = null
    frame = null
  }

  const release = (column: HTMLElement) => {
    cancelWaiting()
    /* From what is painted, not from the latest input: a frame not yet
       drawn would otherwise make the page hop as the spring starts. */
    const from = shown
    shown = 0
    offset = 0
    shrinking = 0
    quietUntil = performance.now() + RUBBER_BAND_TAIL_IGNORE_MS_BLOCK
    springBackBlock(column, from, 0, RUBBER_BAND_EASING_BLOCK)
  }

  /* Trackpads deliver wheel events faster than the display refreshes; one
     write per frame is all that can be seen. */
  const stretch = (column: HTMLElement) => {
    if (frame === null) {
      frame = window.requestAnimationFrame(() => {
        frame = null
        shown = rubberBandBlock(offset, RUBBER_BAND_REACH_PX_BLOCK)
        column.style.translate = `${shown}px 0px`
      })
    }
    if (releaseTimer !== null) window.clearTimeout(releaseTimer)
    releaseTimer = window.setTimeout(() => release(column), RUBBER_BAND_RELEASE_MS_BLOCK)
  }

  const isNarrow = (column: HTMLElement, now: number): boolean => {
    if (swipe && now - swipe.at <= 250) {
      swipe.at = now
      return swipe.narrow
    }
    const style = window.getComputedStyle(viewport)
    const innerWidth = viewport.clientWidth
      - (Number.parseFloat(style.paddingLeft) || 0)
      - (Number.parseFloat(style.paddingRight) || 0)
    swipe = { narrow: column.offsetWidth < innerWidth, at: now }
    pending = 0
    return swipe.narrow
  }

  const wheel = (event: WheelEvent) => {
    const column = columnOf()
    if (!column || event.deltaX === 0) return
    /* Only a mostly-sideways swipe is a pull; a vertical scroll's sideways
       noise is not. */
    if (Math.abs(event.deltaX) < Math.abs(event.deltaY)) return

    const now = performance.now()
    const narrow = isNarrow(column, now)
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1
    const dx = event.deltaX * unit
    const size = Math.abs(dx)

    /* The momentum tail after a release. Recognised by shape, not size: a
       fast swipe's tail is large, and filtering by size let it start fresh
       pulls, so the page sprang back two or three times. While deltas keep
       shrinking it is the same momentum and is swallowed (on a wide page it
       is left to native scrolling); a delta that grows again is a new swipe. */
    if (now < quietUntil) {
      if (size <= lastDelta * 1.05) {
        lastDelta = size
        if (narrow) event.preventDefault()
        return
      }
      quietUntil = 0
      lastDelta = 0
    }
    /* Fingers lifted. macOS momentum is a steadily decaying run of deltas
       (30, 27, 24…), which a hand dragging the page rarely produces; three
       shrinking in a row means the fingers are off the trackpad. Waiting for
       the tail to reach zero instead is what left a pause between the end of
       the swipe and the spring. */
    shrinking = offset !== 0 && size < lastDelta * 0.97 ? shrinking + 1 : 0
    lastDelta = size
    if (offset !== 0 && (size <= RUBBER_BAND_TAIL_DELTA_PX_BLOCK || shrinking >= 3)) {
      event.preventDefault()
      release(column)
      return
    }

    if (!narrow && offset === 0) {
      const maxScrollLeft = viewport.scrollWidth - viewport.clientWidth
      const pushingPastStart = viewport.scrollLeft <= 0 && dx < 0
      const pushingPastEnd = viewport.scrollLeft >= maxScrollLeft - 1 && dx > 0
      if (!pushingPastStart && !pushingPastEnd) return
    }

    event.preventDefault()
    if (event.deltaY !== 0) viewport.scrollTop += event.deltaY * unit

    if (offset === 0) {
      const settlingX = currentTranslateXBlock(column)
      if (settlingX === 0) {
        /* Dead zone: absorb the first stretch of travel, and start the pull
           from zero once it is crossed so nothing jumps. A spring still
           settling skips it — that page is already moving. */
        if (Math.sign(pending) !== Math.sign(-dx)) pending = 0
        pending -= dx
        if (Math.abs(pending) < RUBBER_BAND_DEAD_ZONE_PX_BLOCK) return
        offset = pending - Math.sign(pending) * RUBBER_BAND_DEAD_ZONE_PX_BLOCK
        pending = 0
        column.style.willChange = 'transform, translate'
        stretch(column)
        return
      }
      /* Pick up a settling spring where it is rather than jumping it home. */
      for (const animation of column.getAnimations()) animation.cancel()
      shown = settlingX
      offset = unrubberBandBlock(settlingX, RUBBER_BAND_REACH_PX_BLOCK)
      column.style.translate = `${settlingX}px 0px`
      column.style.willChange = 'transform, translate'
    }
    let next = offset - dx
    /* Unwinding past rest on a wide page: the remainder is real scrolling. */
    if (!narrow && offset !== 0 && Math.sign(next) !== Math.sign(offset)) {
      viewport.scrollLeft -= next
      next = 0
    }
    offset = next
    stretch(column)
  }

  const dispose = () => {
    /* A cleared release timer would otherwise strand a stretched page with
       its offset still applied. */
    cancelWaiting()
    offset = 0
    shown = 0
    const column = columnOf()
    if (!column) return
    for (const animation of column.getAnimations()) animation.cancel()
    column.style.translate = ''
    column.style.willChange = ''
  }

  return { wheel, dispose }
}
