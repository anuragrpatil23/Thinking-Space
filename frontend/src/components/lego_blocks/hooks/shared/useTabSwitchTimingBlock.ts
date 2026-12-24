import { useEffect, useLayoutEffect, useRef, type MutableRefObject } from 'react'
import { logPerfTraceBootBanner, measureFrameAndSettle, perfReport, perfTraceEnabled } from '@/services/lego_blocks/units/perfTraceBlock'

/**
 * Logs how long each change of place takes, however it was asked for (tab strip, rail, ⌘K).
 * Costs nothing until switched on: `localStorage.thinkspc.perfTrace = '1'` or `?perfTrace=1`.
 * `clickRef` holds the moment of the click, when the change came from the tab strip.
 */
export function useTabSwitchTimingBlock(pathname: string, clickRef: MutableRefObject<{ clickAt: number } | null>) {
  const lastPathRef = useRef<string>(pathname)
  useLayoutEffect(() => {
    if (pathname === lastPathRef.current) return
    const prevPath = lastPathRef.current
    lastPathRef.current = pathname
    if (!perfTraceEnabled()) {
      clickRef.current = null
      return
    }
    const click = clickRef.current
    clickRef.current = null
    const commitAt = performance.now()
    const startAt = click?.clickAt ?? commitAt
    const renderMs = commitAt - startAt
    const sourceLabel = click ? 'click→commit' : 'detect→commit'
    void measureFrameAndSettle(commitAt).then(({ paintMs, settleMs, settleCapped, mutationCount, topMutators, byAncestor }) => {
      const mutatorsLine = topMutators.length
        ? '\n  top mutators:\n' +
          topMutators.map(m =>
            `    ${String(m.count).padStart(4)}×  ${m.target}  [${m.kinds}]`,
          ).join('\n')
        : ''
      const ancestorsLine = byAncestor.length
        ? '\n  by surface ancestor:\n' +
          byAncestor.map(a => `    ${String(a.count).padStart(4)}×  ${a.ancestor}`).join('\n')
        : ''
      perfReport(`tab-switch ${prevPath} → ${pathname}`, {
        [sourceLabel]: renderMs,
        'commit→paint': paintMs,
        'commit→settle': settleCapped
          ? `${settleMs.toFixed(1)}ms (CAPPED — ongoing mutations)`
          : settleMs,
        mutations: `${mutationCount} total${mutatorsLine}${ancestorsLine}`,
        total: settleMs + renderMs,
      })
    })
  }, [clickRef, pathname])

  // Boot banner — only logs if perf tracing is enabled. Makes it obvious that
  // the instrumented bundle is live without polluting normal sessions.
  useEffect(() => {
    logPerfTraceBootBanner()
  }, [])
}
