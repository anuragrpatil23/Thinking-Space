// The PDF reader's spring and rubber band: how the page settles after a zoom and stretches at
// an edge. Moved out of PdfDocumentBlock.tsx unchanged (2026-12-20).

/* The settle after a zoom or a pull: a short overshoot, so the page lands
   like an object rather than being corrected. */
export const SPRING_EASING_BLOCK = 'cubic-bezier(0.25, 1.15, 0.5, 1)'
export const SPRING_DURATION_MS_BLOCK = 300
/* A rubber band lets go without overshoot: on a stretch of a few dozen px
   the bounce that reads as physics after a zoom reads as a twitch. */
export const RUBBER_BAND_EASING_BLOCK = 'cubic-bezier(0.22, 1, 0.36, 1)'
/* How far a rubber-band pull can ever stretch, in px. Scaled to the window it
   let a hard swipe drag the page a third of the way across, and even 140px
   read as the page coming loose; small pulls were the ones that felt right. */
export const RUBBER_BAND_REACH_PX_BLOCK = 56
/* Releasing a pull. Waiting for the wheel to go quiet does not work: macOS
   trails a swipe with a second or more of tiny momentum events, and vertical
   scrolling carries sideways noise, so the page sat stretched for seconds.
   Instead a pull lets go when the fingers lift (deltas collapse into the
   momentum tail) or when nothing arrives for a beat, and the rest of the
   tail is ignored. */
export const RUBBER_BAND_RELEASE_MS_BLOCK = 60
/* Sideways travel that is absorbed before a pull starts. Small sideways
   nudges at an edge are mostly accidental (a vertical scroll that drifts);
   only a deliberate push should move the page. */
export const RUBBER_BAND_DEAD_ZONE_PX_BLOCK = 24
export const RUBBER_BAND_TAIL_DELTA_PX_BLOCK = 3
export const RUBBER_BAND_TAIL_IGNORE_MS_BLOCK = 1500

/* iOS's rubber band: the further you pull, the less the page follows, and
   it never passes `dimension`. */
export function rubberBandBlock(offset: number, dimension: number): number {
  if (dimension <= 0) return 0
  return Math.sign(offset) * (1 - 1 / ((Math.abs(offset) * 0.55) / dimension + 1)) * dimension
}

/* Inverse of rubberBandBlock: the pull that would show `shown`. Lets a pull
   that starts while a spring is still settling pick up from where the page
   is, instead of jumping it home first. */
export function unrubberBandBlock(shown: number, dimension: number): number {
  if (dimension <= 0) return 0
  const ratio = Math.min(Math.abs(shown) / dimension, 0.95)
  return Math.sign(shown) * ((1 / (1 - ratio) - 1) * dimension) / 0.55
}

/* Where a settling spring has the page right now, in px. */
export function currentTranslateXBlock(element: HTMLElement): number {
  const value = window.getComputedStyle(element).translate
  if (!value || value === 'none') return 0
  return Number.parseFloat(value) || 0
}

/* Plays the page from a displaced position back to where layout put it.

   On the individual CSS `translate` property, not `transform`. The pinch
   preview owns `transform` (a scale about the fingers); `translate` composes
   outside it unscaled, so a spring keeps playing underneath a new pinch
   instead of being cancelled — a pinch begun mid-settle used to jump the page
   home first.

   `will-change` matters as much: the column holds every rendered page canvas,
   and without a layer of its own each frame of movement repainted all of
   them. The hint is dropped when the spring ends, so a parked reader does not
   keep a document-sized layer alive (docs/contracts/IOS-MEMORY.md). */
export function springBackBlock(element: HTMLElement, fromX: number, fromY: number, easing = SPRING_EASING_BLOCK): void {
  for (const animation of element.getAnimations()) animation.cancel()
  element.style.translate = ''
  if (Math.abs(fromX) < 0.5 && Math.abs(fromY) < 0.5) {
    if (!element.style.transform) element.style.willChange = ''
    return
  }
  element.style.willChange = 'transform, translate'
  const animation = element.animate(
    [{ translate: `${fromX}px ${fromY}px` }, { translate: '0px 0px' }],
    { duration: SPRING_DURATION_MS_BLOCK, easing },
  )
  animation.onfinish = () => { if (!element.style.transform) element.style.willChange = '' }
}

/* Runs a layout that has to be done when it returns, and springs the column
   home from where `measured`, something in it, was seen before. Whatever the
   layout could not honour — centring, the ends of the scroll — is that gap;
   in the same task as the layout, so it is never painted as a jump. */
export function springAfterLayoutBlock(column: HTMLElement | null, measured: HTMLElement | null, layOut: () => void): void {
  const before = measured?.getBoundingClientRect()
  layOut()
  if (!column || !measured || !before) return
  /* `before` includes any spring still settling from the last gesture; stop it
     before measuring `after`, so the new spring starts from everything the eye
     can see. */
  for (const animation of column.getAnimations()) animation.cancel()
  column.style.translate = ''
  const after = measured.getBoundingClientRect()
  springBackBlock(column, before.left - after.left, before.top - after.top)
}
