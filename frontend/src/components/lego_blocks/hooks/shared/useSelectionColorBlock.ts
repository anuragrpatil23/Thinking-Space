import { useEffect, useState } from 'react'
import { getStorageItem, setStorageItem, STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'
import { resolveSelectionColorBlock } from '@/services/lego_blocks/units/vaultUiPreferencesBlock'

/** The colour selected things are drawn in: the one picked in Settings, else
 *  the Mac's own selection colour, else the standard Mac blue. The last one the
 *  Mac reported is kept on this device, so a launch does not flash blue first. */
export function useSelectionColorBlock(preference: string): string {
  const [system, setSystem] = useState<string | null>(
    () => (window.electronAPI?.systemSelectionColorGet ? getStorageItem(STORAGE_KEYS.systemSelectionColor) : null),
  )
  useEffect(() => {
    const api = window.electronAPI
    if (!api?.systemSelectionColorGet) return
    let cancelled = false
    const adopt = (color: string | null) => {
      if (cancelled || !color) return
      setSystem(color)
      setStorageItem(STORAGE_KEYS.systemSelectionColor, color)
    }
    void api.systemSelectionColorGet().then(adopt).catch(() => undefined)
    const stop = api.onSystemSelectionColorChanged?.(adopt)
    return () => {
      cancelled = true
      stop?.()
    }
  }, [])
  return resolveSelectionColorBlock(preference, system)
}
