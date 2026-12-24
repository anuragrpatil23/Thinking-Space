import { useCallback, useEffect, useRef } from 'react'
import type { RuledNotebookFileBlock } from '@/components/lego_blocks/hooks/shared/useRuledNotebookFileBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { appendMemorizedSessionInPlace } from '@/services/lego_blocks/units/memorizedSessionsBlock'

// Opening a ruled notebook auto-starts a memorization session; it only counts
// once the document has been open for at least this long. Anything shorter is
// treated as a passing glance and never written (avoids YAML churn).
const MEMORIZE_MIN_MS = 10 * 60_000

/* The time spent memorizing a note in the ruled notebook, written to the note
   when it is left. */
export function useMemorizingTimeBlock({ path, showing, content, change }: { path: string; /** Not behind another tab of the app. */ showing: boolean } & Pick<RuledNotebookFileBlock, 'content' | 'change'>): void {
  /* Memorization is measured in ACTIVE time, not wall-clock-since-open: we only
     accumulate while this window is focused + visible, so a notebook left open
     in the background (or forgotten for days) doesn't inflate the session.
     - firstActive: when reading actually began (anchors the recorded start).
     - activeMs: total focused time accumulated so far.
     - segmentStart: Date.now() of the current active stretch, or null when paused. */
  const memorizeFirstActiveRef = useRef<Date | null>(null)
  const activeMsRef = useRef(0)
  const segmentStartRef = useRef<number | null>(null)
  const showingRef = useRef(showing)
  showingRef.current = showing

  const pauseMemorizeActive = useCallback(() => {
    if (segmentStartRef.current !== null) {
      activeMsRef.current += Date.now() - segmentStartRef.current
      segmentStartRef.current = null
    }
  }, [])

  const resumeMemorizeActive = useCallback(() => {
    if (segmentStartRef.current !== null || !showingRef.current) return
    // Visibility is the reliable cross-platform signal — it fires on iPad/iOS
    // (background, tab switch, screen lock) where window focus events are flaky.
    // Desktop app-switching (window stays visible but loses focus) is covered by
    // the explicit blur/focus listeners, which pause/resume directly.
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    segmentStartRef.current = Date.now()
    if (memorizeFirstActiveRef.current === null) memorizeFirstActiveRef.current = new Date()
  }, [])

  useEffect(() => {
    if (showing) resumeMemorizeActive()
    else pauseMemorizeActive()
  }, [pauseMemorizeActive, resumeMemorizeActive, showing])

  const commitMemorizedSession = useCallback(async () => {
    if (content === null) return
    pauseMemorizeActive() // flush the in-flight active stretch
    const activeMs = activeMsRef.current
    const firstActive = memorizeFirstActiveRef.current
    activeMsRef.current = 0
    memorizeFirstActiveRef.current = null
    // Only a real sitting counts — ignore anything under the active threshold.
    if (firstActive === null || activeMs < MEMORIZE_MIN_MS) return
    // Record a contiguous block whose duration equals the active time read.
    const endedAt = new Date(firstActive.getTime() + activeMs)
    try {
      await change(text => appendMemorizedSessionInPlace(text, firstActive, endedAt))
    } catch (err) {
      tellFailureBlock('This memorizing session could not be saved to the note.', err, 'Notebook')
    }
  }, [change, content, pauseMemorizeActive])

  const commitMemorizedSessionRef = useRef(commitMemorizedSession)
  useEffect(() => { commitMemorizedSessionRef.current = commitMemorizedSession }, [commitMemorizedSession])

  /* Auto-record: being in the ruled-notebook view IS the memorization session.
     Opening a document starts active-time tracking; focus/visibility changes
     pause and resume it so background time doesn't count; closing the document
     (unmount) or switching to another one commits the sitting into
     `memorized_sessions` YAML. No manual toggle. Sub-threshold sittings are
     dropped in the commit. */
  useEffect(() => {
    activeMsRef.current = 0
    memorizeFirstActiveRef.current = null
    segmentStartRef.current = null
    resumeMemorizeActive()

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') pauseMemorizeActive()
      else resumeMemorizeActive()
    }
    window.addEventListener('focus', resumeMemorizeActive)
    window.addEventListener('blur', pauseMemorizeActive)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      window.removeEventListener('focus', resumeMemorizeActive)
      window.removeEventListener('blur', pauseMemorizeActive)
      document.removeEventListener('visibilitychange', onVisibility)
      void commitMemorizedSessionRef.current()
    }
  }, [path, pauseMemorizeActive, resumeMemorizeActive])
}
