/* Which touches and wheel events are a zoom. Nothing here scales anything: it
   tells `PdfZoomTargetBlock` what the hand is asking for (usePdfZoomBlock). */

const MIN_SCALE_BLOCK = 0.4
const MAX_SCALE_BLOCK = 5
/* Chromium's own pinch-zoom curve: scale *= exp(-deltaY / 100). At 0.0015 a
   comfortable pinch moved the zoom by a few percent and had to be repeated. */
const TRACKPAD_ZOOM_SENSITIVITY_BLOCK = 0.01
/* How long a trackpad pinch may pause before it counts as finished. Chromium
   has no gesture-end event for trackpad pinch, so this is a guess either way;
   at 120ms a slow pinch committed mid-gesture, and the commit's relayout and
   re-raster landed under the fingers as a stall. */
const TRACKPAD_COMMIT_DEBOUNCE_MS_BLOCK = 200
/* A trackpad pinch must travel this far (summed wheel deltaY, about 8% of
   scale) before it zooms. A two-finger scroll whose fingers drift together
   or apart sends a few small pinch events, and zooming on the first one
   turned ordinary reading into accidental zooms. The same "watch, do not
   claim" rule the touch pinch follows. */
const TRACKPAD_PINCH_ACTIVATION_DELTA_BLOCK = 8
/* A pause this long ends a pinch that never reached the threshold. */
const TRACKPAD_PINCH_GAP_MS_BLOCK = 250
/* Two fingers on a page is a scroll far more often than it is a pinch. Until
   the distance between them has changed by this much, the gesture is left
   alone and the browser scrolls it — which is what Preview does, and why a
   two-finger pan there never nudges the zoom. */
const PINCH_ACTIVATION_PX_BLOCK = 24
/* Two fingers that have moved this far together, without spreading by at
   least this share of it, are scrolling. */
const PINCH_SCROLL_TRAVEL_PX_BLOCK = 40
const PINCH_SPREAD_OVER_TRAVEL_BLOCK = 0.6

export function normalizePdfScaleBlock(value: number): number {
  return Number(Math.max(MIN_SCALE_BLOCK, Math.min(value, MAX_SCALE_BLOCK)).toFixed(2))
}

export interface PdfZoomTargetBlock {
  /** The scale the pages are laid out at. */
  laidOutScale: () => number
  /** The scale on screen: the preview's while there is one. */
  shownScale: () => number
  isZooming: () => boolean
  /** Starts a zoom about a point of the window. */
  begin: (clientX: number, clientY: number) => void
  /** Leaves a fit mode, keeping this scale. */
  holdScale: (scale: number) => void
  /** Shows a scale without laying the pages out. False when it is the one already shown. */
  preview: (scale: number) => boolean
  /** Lays the pages out at the previewed scale, after a pause. */
  commitAfter: (ms: number) => void
  cancelCommit: () => void
  /** Does a commit that is still waiting now. */
  commitWaiting: () => void
}

const isStylusBlock = (touches: TouchList): boolean =>
  Array.from(touches).some((touch) => (touch as Touch & { touchType?: string }).touchType === 'stylus')

/* How far apart the first two fingers are, and the point between them. */
const spanOfBlock = (touches: TouchList) => {
  const first = touches[0]
  const second = touches[1]
  return {
    distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY),
    x: (first.clientX + second.clientX) / 2,
    y: (first.clientY + second.clientY) / 2,
  }
}

/** Listens for pinches, by touch and by trackpad. Returns the way to stop. */
export function listenForPdfZoomBlock(
  viewport: HTMLElement,
  zoom: PdfZoomTargetBlock,
  onPlainWheel: (event: WheelEvent) => void,
): () => void {
  /* Two fingers are down. `claimed` once they have proved to be a pinch. */
  let pinch: { claimed: boolean; distance: number; x: number; y: number; scale: number } | null = null
  let trackpad = { travel: 0, lastAt: 0 }

  /* Apple Pencil must never scroll the document.

     `touch-action` and `preventDefault` on the pointer event both come too
     late: WebKit decides a touch is a scroll from its own touch pipeline
     before either is consulted, so a stroke dragged the page out from under
     the nib and a word could not be finished. Safari exposes
     `Touch.touchType`, which is 'stylus' for a Pencil — cancelling the
     touchstart at that point is what actually stops the scroll from starting.

     Deliberately a separate, non-passive listener: the pinch's own touchstart
     must stay passive to avoid making every two-finger scroll slower. */
  const onStylus = (event: TouchEvent) => {
    if (isStylusBlock(event.touches)) event.preventDefault()
  }

  /* Watch, do not claim. Nothing is zoomed, no mode is switched and no event
     is cancelled until the fingers have actually spread or pinched past the
     activation threshold; until then this is a two-finger scroll. */
  const onTouchStart = (event: TouchEvent) => {
    if (event.touches.length !== 2) return
    /* The Pencil with a palm or finger also down is writing, not zooming. */
    if (isStylusBlock(event.touches)) {
      if (!pinch?.claimed) pinch = null
      return
    }
    const span = spanOfBlock(event.touches)
    if (!(span.distance > 0)) return
    zoom.cancelCommit()
    pinch = { claimed: false, ...span, scale: zoom.laidOutScale() }
  }

  const onTouchMove = (event: TouchEvent) => {
    if (!pinch || event.touches.length < 2) return
    const span = spanOfBlock(event.touches)
    if (!(span.distance > 0)) return

    if (!pinch.claimed) {
      if (isStylusBlock(event.touches)) {
        pinch = null
        return
      }
      /* A pinch spreads or closes more than the fingers travel together. Two
         fingers scrolling drift apart or together by a few dozen px over a
         long drag, and that alone used to zoom on iPad: the spread is weighed
         against the travel, and a drag that has clearly become a scroll stays
         one until the fingers lift. */
      const spread = Math.abs(span.distance - pinch.distance)
      const travel = Math.hypot(span.x - pinch.x, span.y - pinch.y)
      if (travel >= PINCH_SCROLL_TRAVEL_PX_BLOCK && spread < travel * PINCH_SPREAD_OVER_TRAVEL_BLOCK) {
        pinch = null
        return
      }
      if (spread < PINCH_ACTIVATION_PX_BLOCK || spread < travel * PINCH_SPREAD_OVER_TRAVEL_BLOCK) return
      zoom.begin(span.x, span.y)
      zoom.holdScale(pinch.scale)
      pinch.claimed = true
    }

    event.preventDefault()
    zoom.preview(normalizePdfScaleBlock(pinch.scale * (span.distance / pinch.distance)))
  }

  const onTouchEnd = (event: TouchEvent) => {
    if (event.touches.length >= 2) return
    const claimed = pinch?.claimed
    pinch = null
    if (claimed) zoom.commitAfter(0)
  }

  const onWheel = (event: WheelEvent) => {
    if (!event.ctrlKey) {
      /* A scroll right after a pinch ends the pinch now. Otherwise it scrolls
         the temporary preview, and the commit landing up to 200ms later
         jumped the page mid-scroll. */
      zoom.commitWaiting()
      onPlainWheel(event)
      return
    }
    if (!Number.isFinite(event.deltaY) || event.deltaY === 0) return
    event.preventDefault()

    let deltaY = event.deltaY
    const scale = zoom.shownScale()
    if (!zoom.isZooming()) {
      /* Not zooming yet: wait for the pinch to mean it. Its travel so far is
         applied in one step once it does, so nothing is lost. */
      const now = performance.now()
      const travel = (now - trackpad.lastAt > TRACKPAD_PINCH_GAP_MS_BLOCK ? 0 : trackpad.travel) + event.deltaY
      trackpad = { travel, lastAt: now }
      if (Math.abs(travel) < TRACKPAD_PINCH_ACTIVATION_DELTA_BLOCK) return
      deltaY = travel
      trackpad.travel = 0
      /* Later ticks keep zooming about this same point until the commit. */
      zoom.begin(event.clientX, event.clientY)
    }

    zoom.holdScale(scale)
    if (zoom.preview(normalizePdfScaleBlock(scale * Math.exp(-deltaY * TRACKPAD_ZOOM_SENSITIVITY_BLOCK)))) {
      zoom.commitAfter(TRACKPAD_COMMIT_DEBOUNCE_MS_BLOCK)
    }
  }

  viewport.addEventListener('touchstart', onStylus, { passive: false })
  viewport.addEventListener('touchmove', onStylus, { passive: false })
  viewport.addEventListener('touchstart', onTouchStart, { passive: true })
  viewport.addEventListener('touchmove', onTouchMove, { passive: false })
  viewport.addEventListener('touchend', onTouchEnd, { passive: true })
  viewport.addEventListener('touchcancel', onTouchEnd, { passive: true })
  viewport.addEventListener('wheel', onWheel, { passive: false })
  return () => {
    viewport.removeEventListener('touchstart', onStylus)
    viewport.removeEventListener('touchmove', onStylus)
    viewport.removeEventListener('touchstart', onTouchStart)
    viewport.removeEventListener('touchmove', onTouchMove)
    viewport.removeEventListener('touchend', onTouchEnd)
    viewport.removeEventListener('touchcancel', onTouchEnd)
    viewport.removeEventListener('wheel', onWheel)
  }
}
