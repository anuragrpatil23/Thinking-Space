// Run something whenever the app comes to the front, built not to be felt: it waits until the
// app has been in front for a few seconds and the main thread is idle, and going to the back
// again before then cancels it. Desktop only. For syncs: what is due is fetched then, never on a timer.
import { useEffect, useRef } from 'react'

const SETTLE_MS = 4000

export function useAppFrontTriggerBlock(run: () => void): void {
  const latest = useRef(run)
  latest.current = run
  useEffect(() => {
    if (!window.electronAPI?.isElectron) return
    let settle: number | null = null
    let idle: number | null = null
    const cancel = () => {
      if (settle !== null) window.clearTimeout(settle)
      if (idle !== null && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idle)
      settle = idle = null
    }
    const schedule = () => {
      cancel()
      if (document.visibilityState !== 'visible') return
      settle = window.setTimeout(() => {
        settle = null
        const go = () => { idle = null; latest.current() }
        if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(go, { timeout: 10_000 })
        else go()
      }, SETTLE_MS)
    }
    const onVisibility = () => (document.visibilityState === 'visible' ? schedule() : cancel())
    schedule()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancel()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])
}
