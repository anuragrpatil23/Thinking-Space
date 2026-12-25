import { STORAGE_KEYS, getStorageItem, setStorageItem } from './storageKeyBlock'

// Two fingers magnify the whole window, as in Safari: Chromium's own visual zoom, which leaves the layout as it is.
// Off unless the person turns it on in Settings → Appearance; kept per device. Only the desktop app has it
// (preload: appPinchZoomSet). Places with a pinch of their own (canvas, PDF, picture, graph) keep theirs.

/** On <html> while the window is magnified: base.css then lets the view slide past a scroller's end. */
const MAGNIFIED = 'data-magnified'

export const canPinchMagnifyBlock = (): boolean => typeof window.electronAPI?.appPinchZoomSet === 'function'

export const isPinchMagnifyOnBlock = (): boolean => getStorageItem(STORAGE_KEYS.pinchMagnify) === 'on'

export const isWindowMagnifiedBlock = (): boolean => (window.visualViewport?.scale ?? 1) > 1.01

const apply = () => window.electronAPI?.appPinchZoomSet?.(isPinchMagnifyOnBlock())

/** Off also brings a magnified window back to its normal size. */
export function setPinchMagnifyBlock(on: boolean): void {
  setStorageItem(STORAGE_KEYS.pinchMagnify, on ? 'on' : 'off')
  apply()
}

/** Another page or note opens at normal size. Not allowing any magnification for a moment is what brings it back. */
export function backToNormalSizeBlock(): void {
  if (!isWindowMagnifiedBlock()) return
  window.electronAPI?.appPinchZoomSet?.(false)
  apply()
}

/** Once, at the start of the window. */
export function startPinchMagnifyBlock(): void {
  if (!canPinchMagnifyBlock()) return
  apply()
  // Another window turned it on or off
  window.addEventListener('storage', (event) => {
    if (event.key === null || event.key === STORAGE_KEYS.pinchMagnify) apply()
  })
  window.visualViewport?.addEventListener('resize', () => {
    document.documentElement.toggleAttribute(MAGNIFIED, isWindowMagnifiedBlock())
  })
}
