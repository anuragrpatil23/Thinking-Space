// What to call the device the app is running on, for "kept on this device only".

interface DeviceHintsBlock {
  electron: boolean
  /** The iPhone or iPad app, not a browser on one. */
  native?: boolean
  userAgent: string
  platform: string
}

function readDeviceHints(): DeviceHintsBlock {
  if (typeof window === 'undefined') return { electron: false, userAgent: '', platform: '' }
  const electron = Boolean((window as { electronAPI?: { isElectron?: boolean } }).electronAPI?.isElectron)
  const native = Boolean((window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.())
  return { electron, native, userAgent: navigator.userAgent ?? '', platform: navigator.platform ?? '' }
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

/** How a key or sign-in is protected on this device, to follow "Kept on this Mac only", or '' where nothing is (a browser). */
export function keptHowBlock(hints: DeviceHintsBlock = readDeviceHints()): string {
  const device = thisDeviceLabelBlock(hints)
  // On the Mac the key is in an encrypted file that only an entry in the Keychain opens.
  if (device === 'This Mac') return 'locked by its Keychain'
  if (hints.electron) return 'encrypted'
  return hints.native && /iPhone|iPad/.test(device) ? 'in its Keychain' : ''
}
