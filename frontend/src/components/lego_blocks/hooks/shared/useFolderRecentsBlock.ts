import { useCallback, useEffect, useState } from 'react'
import { parseRecents } from '@/services/lego_blocks/units/recentFoldersBlock'

/** The folders lately picked under one storage key, kept in step with every other picker of that key. */
export function useFolderRecentsBlock(storageKey: string): string[][] {
  const [recents, setRecents] = useState<string[][]>([])
  const refreshRecents = useCallback(() => {
    setRecents(parseRecents(localStorage.getItem(storageKey)))
  }, [storageKey])

  useEffect(refreshRecents, [refreshRecents])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey) refreshRecents()
    }

    const onCustom = (event: Event) => {
      if ((event as CustomEvent).detail === storageKey) refreshRecents()
    }

    window.addEventListener('storage', onStorage)
    window.addEventListener('folder-recents-updated', onCustom)

    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('folder-recents-updated', onCustom)
    }
  }, [refreshRecents, storageKey])

  return recents
}
