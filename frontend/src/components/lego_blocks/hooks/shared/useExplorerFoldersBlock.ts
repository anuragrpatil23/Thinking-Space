import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useHiddenFoldersBlock } from '@/components/lego_blocks/hooks/units/useHiddenFoldersBlock'
import type { FolderEntries, NodeState } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { subscribeExternalVaultChangesBlock } from '@/services/lego_blocks/integrations/vaultExternalChangeBlock'
import { withoutHiddenFoldersBlock } from '@/services/lego_blocks/units/hiddenFoldersBlock'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'

/** The folders the file list has read so far, by path. `listens`: it reads them again when the app refreshes or a file comes or goes outside it. */
export function useExplorerFoldersBlock(loadEntries: (path: string) => Promise<FolderEntries>, listens: boolean) {
  const [read, setNodes] = useState<Record<string, NodeState>>({})
  const nodesRef = useRef(read)
  nodesRef.current = read
  const { folders: hidden, areShown } = useHiddenFoldersBlock()
  const nodes = useMemo(() => (hidden.length === 0 || areShown ? read : Object.fromEntries(Object.entries(read).map(([path, node]) => {
    const folders = withoutHiddenFoldersBlock(path, node.folders)
    return [path, folders === node.folders ? node : { ...node, folders }]
  }))), [read, hidden, areShown])

  const getNode = useCallback(
    (path: string): NodeState =>
      nodes[path] ?? { folders: [], files: [], loaded: false, loading: false, error: null },
    [nodes],
  )

  const loadPath = useCallback(
    async (path: string, force = false) => {
      let shouldLoad = true

      setNodes(prev => {
        const existing = prev[path]
        if (!force && existing?.loaded) {
          shouldLoad = false
          return prev
        }

        return {
          ...prev,
          [path]: {
            ...(existing ?? { folders: [], files: [] }),
            // Keep `loaded: true` when re-fetching so existing data stays
            // visible (stale-while-revalidate). Only go to false on first load
            // when there is no data yet.
            loaded: existing?.loaded ?? false,
            loading: true,
            error: null,
          },
        }
      })

      if (!shouldLoad) return

      try {
        const entries = await loadEntries(path)
        setNodes(prev => ({
          ...prev,
          [path]: {
            ...entries,
            loaded: true,
            loading: false,
            error: null,
          },
        }))
      } catch (err) {
        setNodes(prev => ({
          ...prev,
          [path]: {
            // What was read of it before stays below the reason
            ...(prev[path] ?? { folders: [], files: [], loaded: false }),
            loading: false,
            error: err instanceof Error ? err.message : 'Failed to load folder',
          },
        }))
      }
    },
    [loadEntries],
  )

  const forgetFolders = useCallback(() => setNodes({}), [])
  const loadedPaths = useCallback(() => Object.keys(nodesRef.current).filter(path => nodesRef.current[path].loaded || nodesRef.current[path].error !== null), [])

  useEffect(() => {
    if (!listens) return undefined
    return addGlobalSyncRefreshListenerBlock(() => {
      // Reload all currently-loaded folder paths in-place so the tree stays
      // expanded and selected state is preserved.  refreshRoot() would reset
      // expandedPaths to [''] which collapses everything — avoid that here.
      const loaded = loadedPaths()
      void loadPath('', true)
      for (const path of loaded) if (path) void loadPath(path, true)
    })
  }, [listens, loadPath, loadedPaths])

  // Files created or removed outside the app (an agent, Obsidian, iCloud) show
  // up without a manual refresh: re-list just the parent folder, and only if
  // it is already loaded — an unopened folder lists fresh when it is opened.
  // Content edits ('change') don't alter the tree, so they are ignored.
  useEffect(() => {
    if (!listens) return undefined
    const pending = new Set<string>()
    let timer: number | null = null
    const unsubscribe = subscribeExternalVaultChangesBlock(change => {
      if (change.kind === 'change' || change.relPath === null || change.relPath === '') return
      const cut = change.relPath.lastIndexOf('/')
      pending.add(cut > 0 ? change.relPath.slice(0, cut) : '')
      if (timer !== null) window.clearTimeout(timer)
      // Agents often write several files in a burst; list each folder once.
      timer = window.setTimeout(() => {
        timer = null
        const loaded = nodesRef.current
        for (const folder of pending) {
          if (loaded[folder]?.loaded) void loadPath(folder, true)
        }
        pending.clear()
      }, 250)
    })
    return () => {
      unsubscribe()
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [listens, loadPath])

  return { nodes, getNode, loadPath, forgetFolders, loadedPaths }
}

/** Reads every open folder that has not been read. One that failed is read again when it is asked for, or it would be asked without end. */
export function useReadOpenFoldersBlock(open: string[], getNode: (path: string) => NodeState, loadPath: (path: string) => Promise<void>): void {
  useEffect(() => {
    for (const path of open) {
      const { loaded, loading, error } = getNode(path)
      if (path && !loaded && !loading && !error) void loadPath(path)
    }
  }, [open, getNode, loadPath])
}
