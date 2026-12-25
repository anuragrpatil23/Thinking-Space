import { STORAGE_KEYS, getStorageItem, setStorageItem } from './storageKeyBlock'

// The app's own zoom (⌘+, the View menu, the row in the ⋯ menu), remembered per device. The desktop shell forgets
// it with the window, so the page keeps it: whoever changes it, the page is laid out anew and hears a `resize`.

/** Null when it was never changed here, or what stands there is no number. */
function keptLevel(): number | null {
  const level = Number.parseFloat(getStorageItem(STORAGE_KEYS.appZoom) ?? '')
  return Number.isFinite(level) ? level : null
}

/** Once, at the start of the window and before anything is drawn, so that nothing jumps. */
export function startAppZoomBlock(): void {
  const { appZoomGet, appZoomSet } = window.electronAPI ?? {}
  if (!appZoomGet || !appZoomSet) return
  const apply = (level: number) => { if (appZoomGet() !== level) appZoomSet(level) }
  const kept = keptLevel()
  if (kept !== null) apply(kept)
  window.addEventListener('resize', () => {
    const level = appZoomGet()
    if (level !== (keptLevel() ?? 0)) setStorageItem(STORAGE_KEYS.appZoom, String(level))
  })
  // Another window was zoomed: this one goes along
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEYS.appZoom) apply(keptLevel() ?? 0)
  })
}
