import { useEffect, useMemo, useSyncExternalStore } from 'react'
import {
  ensureExplorerFolderLabelProvidersBlock,
  explorerFolderLabelBlock,
  explorerFolderLabelsVersionBlock,
  subscribeExplorerFolderLabelsBlock,
} from '@/services/lego_blocks/units/explorerFolderLabelBlock'

/** Text that optional modules show beside folder names; re-renders when it changes. */
export function useExplorerFolderLabelsBlock(): (folderPath: string) => string | null {
  useEffect(() => { ensureExplorerFolderLabelProvidersBlock() }, [])
  const version = useSyncExternalStore(subscribeExplorerFolderLabelsBlock, explorerFolderLabelsVersionBlock)
  // A new function each time the labels change, so memoized rows re-render.
  return useMemo(() => {
    void version
    return (folderPath: string) => explorerFolderLabelBlock(folderPath)
  }, [version])
}
