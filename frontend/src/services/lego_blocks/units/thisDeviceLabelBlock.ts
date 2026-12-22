// What to call the device the app is running on, for "kept on this device only".

interface DeviceHintsBlock {
  electron: boolean
  userAgent: string
  platform: string
}

function readDeviceHints(): DeviceHintsBlock {
  if (typeof window === 'undefined') return { electron: false, userAgent: '', platform: '' }
  const electron = Boolean((window as { electronAPI?: { isElectron?: boolean } }).electronAPI?.isElectron)
  return { electron, userAgent: navigator.userAgent ?? '', platform: navigator.platform ?? '' }
}

/** "This Mac", "This iPhone", "This iPad", "This computer" or, in a browser, "This browser". */
export function thisDeviceLabelBlock(hints: DeviceHintsBlock = readDeviceHints()): string {
  if (/iPhone/.test(hints.userAgent)) return 'This iPhone'
  // iPadOS reports itself as a Mac; touch is what tells them apart.
  if (/iPad/.test(hints.userAgent) || (/Macintosh/.test(hints.userAgent) && !hints.electron && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)) return 'This iPad'
  if (hints.electron) return /Mac/.test(hints.platform) ? 'This Mac' : 'This computer'
  if (/Android/.test(hints.userAgent)) return 'This device'
  return 'This browser'
}
