import { useEffect, useMemo, useSyncExternalStore } from 'react'
import {
  ensureExplorerFolderLabelProvidersBlock,
  explorerFolderLabelBlock,
  explorerFolderLabelsVersionBlock,
  hasExplorerFolderLabelProvidersBlock,
  subscribeExplorerFolderLabelsBlock,
} from '@/services/lego_blocks/units/explorerFolderLabelBlock'

/** Text that optional modules show beside folder names, none while hidden; re-renders when it changes. */
export function useExplorerFolderLabelsBlock(hidden: boolean): { available: boolean; folderLabel: (folderPath: string) => string | null } {
  useEffect(() => { ensureExplorerFolderLabelProvidersBlock() }, [])
  const version = useSyncExternalStore(subscribeExplorerFolderLabelsBlock, explorerFolderLabelsVersionBlock)
  // A new function each time the labels change, so memoized rows re-render.
  return useMemo(() => {
    void version
    return {
      available: hasExplorerFolderLabelProvidersBlock(),
      folderLabel: (folderPath: string) => (hidden ? null : explorerFolderLabelBlock(folderPath)),
    }
  }, [version, hidden])
}
