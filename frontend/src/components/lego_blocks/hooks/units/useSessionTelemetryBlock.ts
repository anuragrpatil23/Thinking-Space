// Live recent-session telemetry for the explorer. Vault writes from outside
// the app (an agent saving a note) push fresh telemetry within seconds; the
// slow poll and window focus are only the safety net.
// The orchestrator preserves object identity when nothing changed, so the
// poll doesn't cause re-renders on quiet minutes. Behind another place, or in a
// hidden window, nothing is read until it is seen again.

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  catchUpSessionTelemetry,
  loadSessionTelemetry,
  subscribeSessionTelemetry,
  type SessionTelemetry,
} from '@/services/orchestrators/sessionTelemetryOrch'
import { useRouteActivityListenerBlock } from '../shared/useRouteActivityBlock'
import { useVisibleIntervalBlock } from '../shared/useVisibleIntervalBlock'

const POLL_MS = 60_000

export function useSessionTelemetryBlock(enabled = true): SessionTelemetry | null {
  const [telemetry, setTelemetry] = useState<SessionTelemetry | null>(null)

  const disposedRef = useRef(false)
  useEffect(() => {
    disposedRef.current = false
    return () => { disposedRef.current = true }
  }, [])

  const tick = useCallback(() => {
    void loadSessionTelemetry()
      .then(value => {
        if (!disposedRef.current) setTelemetry(value)
      })
      .catch(() => {
        if (!disposedRef.current) setTelemetry(null)
      })
  }, [])

  const isShown = useRouteActivityListenerBlock(shown => { if (shown) catchUpSessionTelemetry() })

  useEffect(() => {
    if (!enabled) {
      setTelemetry(null)
      return
    }
    tick()
    // `focus` is kept alongside the hook's own visibility handling: in Electron
    // a blurred-but-visible window never fires `visibilitychange`, so this is
    // the event that catches "user came back to the window".
    const onFocus = () => { if (isShown.current) tick() }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', catchUpSessionTelemetry)
    const unsubscribe = subscribeSessionTelemetry(value => {
      if (!disposedRef.current) setTelemetry(value)
    }, () => isShown.current && document.visibilityState === 'visible')
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', catchUpSessionTelemetry)
      unsubscribe()
    }
  }, [enabled, isShown, tick])

  useVisibleIntervalBlock(tick, enabled ? POLL_MS : null)

  return telemetry
}
