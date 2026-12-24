import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import type { SessionTelemetry } from '@/services/orchestrators/sessionTelemetryOrch'

/** The files recent AI sessions touched, as the file list shows them: whose dots, and whether only those files are shown. */
export function useExplorerTelemetryBlock(sessionTelemetry: SessionTelemetry | null, setExpandedPaths: Dispatch<SetStateAction<string[]>>) {
  // Count-strip toggle: restrict the tree to the latest session's touched files.
  const [telemetryFilterOn, setTelemetryFilterOn] = useState(false)
  // Which recent AI session the dots/filter describe; null = all of them.
  const [telemetrySessionKey, setTelemetrySessionKey] = useState<string | null>(null)
  const [telemetryListOpen, setTelemetryListOpen] = useState(false)

  // The chosen session, if it is still recent; otherwise fall back to all.
  const telemetrySession = useMemo(
    () => (telemetrySessionKey
      ? sessionTelemetry?.sessions.find(s => s.sessionKey === telemetrySessionKey) ?? null
      : null),
    [sessionTelemetry, telemetrySessionKey],
  )
  // What the dots, folder dots and filter paint: one session, or the union.
  const activeTelemetry = sessionTelemetry ? telemetrySession ?? sessionTelemetry.all : null

  // Telemetry is session-scoped: when the sessions age out (or a vault without
  // activity loads), the filter must not keep hiding the whole tree; a chosen
  // session that aged out drops back to "all".
  useEffect(() => {
    if (!sessionTelemetry) {
      setTelemetryFilterOn(false)
      setTelemetryListOpen(false)
    }
    if (telemetrySessionKey && !sessionTelemetry?.sessions.some(s => s.sessionKey === telemetrySessionKey)) {
      setTelemetrySessionKey(null)
    }
  }, [sessionTelemetry, telemetrySessionKey])

  // Expand every folder on the touched paths so the filtered tree shows the
  // files immediately instead of a wall of collapsed folders.
  const expandTelemetryFolders = useCallback((folders: ReadonlySet<string>) => {
    setExpandedPaths(prevPaths => {
      const set = new Set(prevPaths)
      for (const folder of folders) set.add(folder)
      return set.size === prevPaths.length ? prevPaths : [...set]
    })
  }, [setExpandedPaths])

  const toggleTelemetryFilter = useCallback(() => {
    setTelemetryFilterOn(prev => {
      const next = !prev
      if (next && activeTelemetry) expandTelemetryFolders(activeTelemetry.folders)
      return next
    })
  }, [activeTelemetry, expandTelemetryFolders])

  // Picking one session is a request to see its files, so it filters too.
  const selectTelemetrySession = useCallback((sessionKey: string | null) => {
    setTelemetrySessionKey(sessionKey)
    setTelemetryListOpen(false)
    const scope = sessionKey
      ? sessionTelemetry?.sessions.find(s => s.sessionKey === sessionKey)
      : sessionTelemetry?.all
    if (sessionKey) setTelemetryFilterOn(true)
    if (scope && (sessionKey || telemetryFilterOn)) expandTelemetryFolders(scope.folders)
  }, [expandTelemetryFolders, sessionTelemetry, telemetryFilterOn])

  // Dot tooltip: name the most recently active session that touched the file.
  const describeTelemetryTouch = useCallback((filePath: string, touch: 'created' | 'edited') => {
    const verb = touch === 'created' ? 'Created' : 'Edited'
    const session = telemetrySession ?? sessionTelemetry?.sessions.find(s => s.files.has(filePath))
    return session?.topic ? `${verb} by AI session: ${session.topic}` : `${verb} by a recent AI session`
  }, [sessionTelemetry, telemetrySession])

  const toggleTelemetryList = useCallback(() => setTelemetryListOpen(prev => !prev), [])

  return { telemetrySession, activeTelemetry, telemetryFilterOn, telemetryListOpen, toggleTelemetryFilter, toggleTelemetryList, selectTelemetrySession, describeTelemetryTouch }
}
