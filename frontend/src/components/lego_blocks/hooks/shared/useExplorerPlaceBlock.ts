import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  EXPLORER_PERSISTENCE_PREFIX,
  getParentPath,
  normalizePersistedExpandedPaths,
  type PersistedExplorerState,
  readPersistedExplorerState,
} from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import { normalizeExplorerViewMode, type ExplorerPathKind, type ExplorerViewModeBlock } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'

/**
 * Where the person is in the file list, remembered on this device under `persistenceKey`: which folders are open, which
 * folder and file are selected, and how it is shown. `onRead` runs each time that is read, when the list starts afresh.
 */
export function useExplorerPlaceBlock(persistenceKey: string, onRead: () => void) {
  const storageKey = `${EXPLORER_PERSISTENCE_PREFIX}:${persistenceKey}`

  const initialPersistedState = useMemo(
    () => readPersistedExplorerState(storageKey),
    [storageKey],
  )
  const [expandedPaths, setExpandedPaths] = useState<string[]>(
    () => normalizePersistedExpandedPaths(initialPersistedState?.expandedPaths),
  )
  const [selectedFolderPath, setSelectedFolderPath] = useState<string | null>(
    () => (typeof initialPersistedState?.selectedFolderPath === 'string'
      ? initialPersistedState.selectedFolderPath
      : null),
  )
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(
    () => (typeof initialPersistedState?.selectedFilePath === 'string'
      ? initialPersistedState.selectedFilePath
      : null),
  )
  const [viewMode, setViewMode] = useState<ExplorerViewModeBlock>(
    () => normalizeExplorerViewMode(initialPersistedState?.viewMode),
  )
  const [hideFolderLabels, setHideFolderLabels] = useState<boolean>(
    () => initialPersistedState?.hideFolderLabels === true,
  )

  useEffect(() => {
    const persisted = readPersistedExplorerState(storageKey)
    setExpandedPaths(normalizePersistedExpandedPaths(persisted?.expandedPaths))
    setSelectedFolderPath(
      typeof persisted?.selectedFolderPath === 'string' ? persisted.selectedFolderPath : null,
    )
    setSelectedFilePath(
      typeof persisted?.selectedFilePath === 'string' ? persisted.selectedFilePath : null,
    )
    setViewMode(normalizeExplorerViewMode(persisted?.viewMode))
    setHideFolderLabels(persisted?.hideFolderLabels === true)
    onRead()
  }, [onRead, storageKey])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const payload: PersistedExplorerState = {
        expandedPaths: normalizePersistedExpandedPaths(expandedPaths),
        selectedFolderPath,
        selectedFilePath,
        viewMode,
        hideFolderLabels,
      }
      window.localStorage.setItem(storageKey, JSON.stringify(payload))
    } catch {
      // Ignore persistence failures; explorer should still work in-memory.
    }
  }, [expandedPaths, hideFolderLabels, selectedFilePath, selectedFolderPath, storageKey, viewMode])

  const selectRow = useCallback((path: string, kind: ExplorerPathKind) => {
    if (kind === 'file') {
      setSelectedFilePath(path)
      setSelectedFolderPath(getParentPath(path))
    } else {
      setSelectedFolderPath(path)
    }
  }, [])

  /** Every folder closed and nothing selected. */
  const closeAll = useCallback(() => {
    setExpandedPaths([''])
    setSelectedFolderPath(null)
    setSelectedFilePath(null)
  }, [])

  return {
    expandedPaths, setExpandedPaths, selectedFolderPath, setSelectedFolderPath, selectedFilePath, setSelectedFilePath,
    viewMode, setViewMode, hideFolderLabels, setHideFolderLabels, selectRow, closeAll,
  }
}
