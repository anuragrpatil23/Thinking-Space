/**
 * Main-thread stall detector. Where the browser tells of long tasks itself
 * (Electron, Chrome) it listens, and no timer runs. Elsewhere (Safari, the
 * phone) a fast heartbeat stands in, while somebody touches the app: a gap
 * between ticks above `stallMs` means the main thread was pinned. Either way a synthetic "Working…" activity shows,
 * and ends once the thread was free for `recoverMs`.
 *
 * This is the safety net for background paths that aren't explicitly
 * instrumented via backgroundActivityBlock.
 */

import {
  getActivities,
  startActivity,
  type BackgroundActivityHandle,
} from './backgroundActivityBlock'
import { onUntouchedBlock } from './untouchedBlock'

/** Untouched for so long, nobody waits for an answer and the heartbeat rests: a page that is only read costs no timer. */
const REST_AFTER_MS = 10_000

/** What labelled work is running, so a stall names its suspect instead of
 *  saying only "busy". Unlabelled work shows as nothing — label it. */
function inFlightLabelsBlock(): string {
  return getActivities()
    .filter(activity => activity.kind !== 'stall')
    .map(activity => (activity.detail ? `${activity.label} (${activity.detail})` : activity.label))
    .join(', ')
}

export interface StallDetectorOptions {
  /** Frame-gap (ms) above which we consider the main thread stalled. */
  stallMs?: number
  /** How long ticks must remain normal before we end the stall activity. */
  recoverMs?: number
  /** Tick cadence (ms). Lower = faster detection, slightly more wakeups. */
  tickIntervalMs?: number
  /** Label shown when stall is detected with no labeled activity in flight. */
  label?: string
}

export function startStallDetector(options: StallDetectorOptions = {}): () => void {
  const stallMs = options.stallMs ?? 350
  const recoverMs = options.recoverMs ?? 400
  const tickIntervalMs = options.tickIntervalMs ?? 100
  const label = options.label ?? 'Working…'

  let lastTick = performance.now()
  let stallHandle: BackgroundActivityHandle | null = null
  let lastStallSeenAt = 0
  let stallStartedAt = 0
  let longestGapMs = 0
  let suspects = ''
  let disposed = false

  // One line per stall in the debug console: how long the thread was held,
  // the single worst freeze, and what was in flight. Info, not warn — a warn
  // raises a toast, and the banner already showed.
  const endStall = (reason: string) => {
    if (!stallHandle) return
    stallHandle.end()
    stallHandle = null
    console.info(`[stall] main thread busy ~${Math.round(lastStallSeenAt - stallStartedAt + longestGapMs)}ms, worst freeze ${Math.round(longestGapMs)}ms, during: ${suspects || 'nothing labelled'}${reason ? ` (${reason})` : ''}`)
  }

  /** The thread was held for `heldMs`, until `now`. */
  const noteFreeze = (now: number, heldMs: number) => {
    lastStallSeenAt = now
    if (!stallHandle) {
      stallStartedAt = now - heldMs
      longestGapMs = 0
      suspects = inFlightLabelsBlock()
      // Ambient: spins the refresh pill like a sync rather than raising
      // the banner — a stall is worth seeing, not worth interrupting.
      stallHandle = startActivity({
        kind: 'stall',
        channel: 'ambient',
        label,
        detail: suspects ? `Main thread is busy · ${suspects}` : 'Main thread is busy',
      })
    } else {
      const more = inFlightLabelsBlock()
      if (more && !suspects.includes(more)) suspects = suspects ? `${suspects}, ${more}` : more
    }
    longestGapMs = Math.max(longestGapMs, heldMs)
  }

  if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
    let recovery: number | undefined
    const observer = new PerformanceObserver((list) => {
      const freezes = list.getEntries().filter(entry => entry.duration > stallMs)
      if (freezes.length === 0 || document.visibilityState !== 'visible') return
      for (const { startTime, duration } of freezes) noteFreeze(startTime + duration, duration)
      window.clearTimeout(recovery)
      recovery = window.setTimeout(() => endStall(''), recoverMs)
    })
    observer.observe({ type: 'longtask' })
    const onVisibility = () => { window.clearTimeout(recovery); endStall(document.visibilityState === 'visible' ? 'cut short: app shown' : 'cut short: app hidden') }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      observer.disconnect()
      window.clearTimeout(recovery)
      document.removeEventListener('visibilitychange', onVisibility)
      endStall('')
    }
  }

  const tick = () => {
    if (disposed) return
    const now = performance.now()
    const gap = now - lastTick
    lastTick = now
    // Subtract the scheduled cadence to get the actual overrun.
    if (gap - tickIntervalMs > stallMs) noteFreeze(now, gap)
    else if (stallHandle && now - lastStallSeenAt > recoverMs) endStall('')
  }

  // STOPPED WHILE HIDDEN, not just reset. This is a 10 Hz heartbeat that exists
  // only to notice main-thread jank, and a periodic timer is the one thing that
  // reliably keeps a CPU out of its deep idle states — running it against a
  // webview nobody is looking at is pure battery burn. There is also nothing to
  // detect: a hidden document isn't rendering, and the throttled timer would
  // report phantom stalls anyway (which is what the old reset was papering
  // over). Matters most on iPad, where this is the app's only unconditional
  // wakeup source and idle draw is the whole ballgame.
  let intervalId: number | null = null
  let stopListening: (() => void) | null = null

  const startTicking = () => {
    if (intervalId !== null || disposed) return
    lastTick = performance.now()
    intervalId = window.setInterval(tick, tickIntervalMs)
  }

  const pauseTicking = () => {
    if (intervalId === null) return
    window.clearInterval(intervalId)
    intervalId = null
  }

  const startWatching = () => {
    if (stopListening || disposed) return
    startTicking()
    stopListening = onUntouchedBlock(REST_AFTER_MS, (resting) => {
      if (!resting) { startTicking(); return }
      pauseTicking()
      endStall('')
    })
  }

  const stopWatching = () => {
    stopListening?.()
    stopListening = null
    pauseTicking()
  }

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      startWatching()
      endStall('cut short: app shown')
    } else {
      stopWatching()
      endStall('cut short: app hidden')
    }
  }
  document.addEventListener('visibilitychange', onVisibilityChange)

  if (document.visibilityState === 'visible') startWatching()

  return () => {
    disposed = true
    stopWatching()
    document.removeEventListener('visibilitychange', onVisibilityChange)
    endStall('')
  }
}
