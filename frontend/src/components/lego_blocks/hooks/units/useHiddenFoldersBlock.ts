import { useSyncExternalStore } from 'react'
import { areHiddenFoldersShownBlock, followHiddenFoldersBlock, hiddenFoldersBlock } from '@/services/lego_blocks/units/hiddenFoldersBlock'

/** The folders the person hid, and whether they are shown for now. */
export function useHiddenFoldersBlock(): { folders: readonly string[]; areShown: boolean } {
  const folders = useSyncExternalStore(followHiddenFoldersBlock, hiddenFoldersBlock)
  const areShown = useSyncExternalStore(followHiddenFoldersBlock, areHiddenFoldersShownBlock)
  return { folders, areShown }
}
