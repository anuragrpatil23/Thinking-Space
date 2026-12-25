import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { getCachedSnapshot, loadAiActivity, subscribeAiActivitySnapshotBlock } from '@/services/lego_blocks/integrations/aiActivityCacheBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { loadProjectRegistryBlock } from '@/services/lego_blocks/integrations/projectRegistryLoaderBlock'
import { PROJECTS_CHANGE_EVENT_BLOCK } from '@/services/lego_blocks/integrations/projectsStorageBlock'
import { subscribeAiActivityMappingBlock } from '@/services/lego_blocks/units/aiActivityMappingBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'

/** Every session there is, kept current: read once, again on a refresh and on a new day, and taken over when another reader has newer ones. */
export function useAiActivitySessionsBlock(todayIso: string) {
  // Seed from the module-level snapshot so a remount (or a second consumer
  // mounting after the first) gets instant paint instead of a loading flash.
  const initialSnapshot = getCachedSnapshot()
  const [allSessions, setAllSessions] = useState<ParsedSession[]>(
    initialSnapshot?.sessions ?? [],
  )
  const [loading, setLoading] = useState(initialSnapshot == null)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  // Bumped whenever the user edits the project mapping so every derived view
  // (chains, chips, heatmap, table) regroups/recolors without a reparse.
  const [mappingVersion, setMappingVersion] = useState(0)
  useEffect(
    () => subscribeAiActivityMappingBlock(() => setMappingVersion(v => v + 1)),
    [],
  )
  // A folder given to a project, here or on another device: its sessions are that project's from now on.
  useEffect(() => {
    const reread = () => { void loadProjectRegistryBlock() }
    window.addEventListener(PROJECTS_CHANGE_EVENT_BLOCK, reread)
    return () => window.removeEventListener(PROJECTS_CHANGE_EVENT_BLOCK, reread)
  }, [])
  // On a cold launch the load effect below may resolve with the device-persisted
  // seed while the real vault load keeps running in the background — adopt the
  // fresh result silently when it lands (same array reference on no-op, so this
  // never causes churn).
  // Behind another place (the shell keeps places mounted), the fresh result waits until the place
  // is shown again: drawn while hidden, Home's charts animated every bar for nothing.
  const snapshotWaitingRef = useRef(false)
  const adoptSnapshot = useCallback(() => {
    const snap = getCachedSnapshot()
    if (snap) {
      setAllSessions(snap.sessions)
      setLoading(false)
    }
  }, [])
  const shownRef = useRouteActivityListenerBlock(shown => {
    if (shown && snapshotWaitingRef.current) { snapshotWaitingRef.current = false; adoptSnapshot() }
  })
  useEffect(
    () =>
      subscribeAiActivitySnapshotBlock(() => {
        if (shownRef.current) adoptSnapshot()
        else snapshotWaitingRef.current = true
      }),
    [adoptSnapshot, shownRef],
  )

  useEffect(() => {
    let cancelled = false
    // Don't flip back to loading=true if we already painted from the snapshot —
    // background refreshes should feel seamless. refreshKey > 0 means the user
    // hit refresh; we show the spinner so they get feedback.
    if (refreshKey > 0 || allSessions.length === 0) setLoading(true)
    setError(null)
    const fs = getVaultFS()
    // Warm the project registry before sessions land, so the canonical-project
    // memo downstream reads a populated cache and folder variants collapse.
    Promise.all([loadProjectRegistryBlock(), loadAiActivity(fs, { force: refreshKey > 0 })])
      .then(([, result]) => {
        if (cancelled) return
        setAllSessions(result.sessions)
        setLoading(false)
      })
      .catch(err => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Failed to load Claude activity.')
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey])

  // A new day wants its sessions too. The load is incremental, and its result
  // arrives through the snapshot subscription above.
  const loadedDayRef = useRef(todayIso)
  useEffect(() => {
    if (loadedDayRef.current === todayIso) return
    loadedDayRef.current = todayIso
    void loadAiActivity(getVaultFS()).catch(() => {})
  }, [todayIso])

  const refresh = useCallback(() => setRefreshKey(k => k + 1), [])

  // The top-chrome "Refresh" button is the single refresh affordance — when it
  // fires, force-reload AI activity from the vault too (no panel-local button).
  useEffect(() => addGlobalSyncRefreshListenerBlock(() => setRefreshKey(k => k + 1)), [])

  return { allSessions, mappingVersion, loading, error, refresh }
}
