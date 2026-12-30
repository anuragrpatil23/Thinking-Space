import { useEffect, useRef, useState, type RefObject } from 'react'
import { isExcalidrawPathBlock } from '@/services/lego_blocks/units/excalidrawPathBlock'
import {
  claimReadingForegroundBlock,
  isReadingForegroundBlock,
  subscribeReadingForegroundBlock,
} from '@/services/lego_blocks/units/readingForegroundBlock'
import { setReadingLiveStateBlock } from '@/services/lego_blocks/units/readingTraceBlock'
import type { ThinkingspaceReadingSource } from '@/services/lego_blocks/units/thinkingspaceReadingParserBlock'
import { useScreenWakeLockBlock } from '@/components/lego_blocks/hooks/useScreenWakeLockBlock'
import { createReadingSittingBlock, type ReadingSittingOptionsBlock } from '@/components/lego_blocks/units/readingSittingBlock'

/**
 * Signs that a person is present *in this document*.
 *
 * Bound to the surface's own root element, not to `document`. That distinction
 * is the whole point: `attending` asks whether this is the active pane, never
 * whether the interaction is in it, so document-level listeners credited a PDF
 * sitting on its cover for every click in the explorer and every keystroke in a
 * side panel. One real span collected 15 minutes on a book cover that way.
 *
 * Capturing, so non-bubbling `scroll` from nested scrollers still reaches the
 * root during the capture phase, and interaction inside CM6 or the Excalidraw
 * canvas is seen without either needing to cooperate.
 *
 * `pointermove` is canvas-only and load-bearing there: an Apple Pencil hovering
 * above the glass generates moves and no touches, which is the same reason the
 * wake lock was extended to Excalidraw in edit mode. On markdown, scroll +
 * keydown + pointerdown already establish presence, so the highest-frequency
 * listener comes off the more common surface entirely.
 */
/** A sign of presence a surface reports for itself, dispatched on its own
 *  root (`surfaceRef`). For input this hook cannot hear: events inside an
 *  iframe never reach the parent document, and an EPUB's pages are iframes,
 *  so the book forwards its readers' touches, wheels and keys as this. */
export const READING_PRESENCE_EVENT_BLOCK = 'ts-reading-presence'

const TEXT_PRESENCE_EVENTS = ['pointerdown', 'wheel', 'scroll', READING_PRESENCE_EVENT_BLOCK] as const
const CANVAS_PRESENCE_EVENTS = [...TEXT_PRESENCE_EVENTS, 'pointermove'] as const

/** Ignore presence events closer together than this. The accumulator only
 *  needs to know that *some* signal arrived; refining a number whose ceiling
 *  is measured in minutes does not repay per-event work. */
const SIGNAL_THROTTLE_MS = 1_000

export interface ReadingAttentionOptions extends ReadingSittingOptionsBlock {
  /**
   * The document surface's root element. Presence listeners bind here, so
   * interaction anywhere else in the app is not this document's reading.
   * Includes the surface's own chrome — a PDF's page buttons are reading
   * interaction even though they sit outside the scroller.
   */
  surfaceRef?: RefObject<HTMLElement | null>
  /** Set by a surface that is not a document (see useAppWorkAttentionBlock);
   *  otherwise the source follows the file type. */
  source?: ThinkingspaceReadingSource
  /** A whole area of the app rather than one page: measured only while no
   *  page inside it (or anywhere) holds foreground. See readingForegroundBlock. */
  fallback?: boolean
}

function sourceForPath(path: string): ThinkingspaceReadingSource {
  if (isExcalidrawPathBlock(path)) return 'reading-draw'
  if (/\.pdf$/i.test(path)) return 'reading-pdf'
  if (/\.epub$/i.test(path)) return 'reading-epub'
  return 'reading-md'
}

/* Whether this document is the one that holds the foreground, while it wants to. */
function useReadingForegroundBlock(wants: boolean, fallback: boolean): boolean {
  // Foreground is exclusive: two documents cannot both own the same minute,
  // and every mounted reader sees the same document-level events.
  const tokenRef = useRef<symbol | null>(null)
  if (tokenRef.current === null) tokenRef.current = Symbol('reading-foreground')
  const [hasForeground, setHasForeground] = useState(false)

  useEffect(() => {
    const token = tokenRef.current!
    if (!wants) {
      setHasForeground(false)
      return
    }
    const unsubscribe = subscribeReadingForegroundBlock(() => {
      setHasForeground(isReadingForegroundBlock(token))
    })
    const release = claimReadingForegroundBlock(token, { fallback })
    setHasForeground(isReadingForegroundBlock(token))
    return () => {
      unsubscribe()
      release()
    }
  }, [wants, fallback])
  return hasForeground
}

/**
 * Measure attention on an open document and append a span when the sitting
 * ends.
 *
 * `attending` is the caller's answer to "is this document being read right
 * now" — the same expression that leases the screen wake lock, so the two can
 * never disagree about what reading means. Time accrues only while it is true,
 * only between observed signs of presence, and only for the one document
 * holding app-wide foreground (see readingForegroundBlock).
 *
 * A sitting ends on unmount, on a path change, when `attending` goes false, or
 * when another document takes foreground. It is also flushed — without ending
 * — when the app hides, because closing a window does not reliably unmount
 * React and reading-then-quitting is a normal way to finish.
 *
 * Nothing here polls. Every credit happens on an event that was going to fire
 * anyway.
 */
export function useReadingAttentionBlock(
  path: string | null,
  attending: boolean,
  options: ReadingAttentionOptions = {},
): void {
  // Every reader keeps the screen on, by being measured at all; an app page that is worked on is touched anyway.
  useScreenWakeLockBlock(Boolean(path) && attending && options.source !== 'working-app')
  const hasForeground = useReadingForegroundBlock(Boolean(path) && attending, options.fallback === true)

  // In a ref, so a sitting that ends reads the values current then rather than a
  // stale closure.
  const optionsRef = useRef(options)
  optionsRef.current = options

  useEffect(() => {
    if (!path || !attending || !hasForeground) {
      // A fallback steps aside every time a page inside it opens. Its effect
      // runs after that page's (parent after child), so publishing here would
      // overwrite the page's "measuring" line with this one's "not measuring".
      if (optionsRef.current.fallback && path && attending) return
      // An empty "Measuring now" used to have three possible causes and no way
      // to tell them apart. Name the one that actually applies.
      setReadingLiveStateBlock({
        measuring: false,
        reason: !path ? 'no path (countsAsReading off, or no document)'
          : !attending ? 'not attending (inactive pane, editing, loading, or error)'
            : 'another document holds foreground',
        path: path ?? null,
        attending,
        hasForeground,
      })
      return
    }

    const source = optionsRef.current.source ?? sourceForPath(path)
    const isCanvas = source === 'reading-draw'
    // Mounting does not start a sitting — the first sign of presence does.
    const sitting = createReadingSittingBlock(path, source, () => optionsRef.current)
    let lastSignal = 0

    const onSignal = (event: Event) => {
      const at = Date.now()
      if (at - lastSignal < SIGNAL_THROTTLE_MS) return
      lastSignal = at
      sitting.creditAt(at)
      if (event.type === 'scroll') sitting.sampleScroll()
    }

    // Returning needs no handler. The state is suspended, so the next real
    // signal re-arms the clock from itself and the absence costs nothing —
    // and if the absence was long enough, `creditAt` breaks the sitting first.
    const onVisibility = () => {
      if (document.visibilityState === 'visible') return
      sitting.leave()
      sitting.flush()
    }

    // Keydown cannot be scoped to the element: a PDF binds its page-turn
    // shortcuts on `window`, so reading by arrow key with focus on `body` is
    // normal and must count. Instead it is refused when focus is in an editable
    // field somewhere else — which is what "typing in a side panel while a
    // document happens to be open" looks like.
    const onKeySignal = (event: Event) => {
      const focused = document.activeElement as HTMLElement | null
      if (focused && focused !== document.body) {
        const root = optionsRef.current.surfaceRef?.current ?? null
        const outside = !root || !root.contains(focused)
        const editable = focused.tagName === 'INPUT'
          || focused.tagName === 'TEXTAREA'
          || focused.isContentEditable === true
        if (outside && editable) return
      }
      onSignal(event)
    }

    const presenceEvents = isCanvas ? CANVAS_PRESENCE_EVENTS : TEXT_PRESENCE_EVENTS
    // Bound to the element present when the sitting started. A surface that
    // swaps its root mid-sitting ends the sitting anyway, because `attending`
    // flips with it.
    const bindTarget: EventTarget = options.surfaceRef?.current ?? document
    for (const type of presenceEvents) {
      bindTarget.addEventListener(type, onSignal, { passive: true, capture: true })
    }
    window.addEventListener('keydown', onKeySignal, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', sitting.leave)
    window.addEventListener('pagehide', sitting.flush)

    return () => {
      for (const type of presenceEvents) {
        bindTarget.removeEventListener(type, onSignal, { capture: true })
      }
      window.removeEventListener('keydown', onKeySignal)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', sitting.leave)
      window.removeEventListener('pagehide', sitting.flush)
      sitting.end()
    }
  }, [path, attending, hasForeground])
}
