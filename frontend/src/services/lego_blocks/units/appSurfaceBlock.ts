import type { UILayoutState } from '@/services/lego_blocks/units/uiLayoutBlock'

/** What kind of machine and window the app is on, for the parts of the shell that differ there. */
export function deriveAppSurfaceBlock(
  layout: Pick<UILayoutState, 'surface' | 'mode'>,
  { platform = '', userAgent = '' }: { platform?: string; userAgent?: string } = typeof navigator === 'undefined' ? {} : navigator,
) {
  const phoneMode = layout.mode === 'phone'
  const isElectronDesktopSurface = layout.surface === 'electron' && layout.mode === 'desktop'
  /** An Apple keyboard: ⌘ in the shortcut hints, Ctrl elsewhere. */
  const isMacPlatform = /(Mac|iPhone|iPad|iPod)/i.test(platform || userAgent)
  const iPhoneMode = layout.surface === 'capacitor-ios' && phoneMode
  return {
    phoneMode,
    isElectronDesktopSurface,
    isMacPlatform,
    /** The Mac app, however narrow its window: the system's three round buttons lie on its top left corner. */
    isMacDesktopSurface: layout.surface === 'electron' && isMacPlatform,
    iPhoneMode,
    /** An iPhone in the hand, the app there or the website in its browser. */
    iPhoneHandsetMode: phoneMode && (iPhoneMode || /iPhone/i.test(userAgent)),
    /** An iPad window as narrow as a phone: a phone's pages under the iPad's bar. */
    iPadNarrowMode: iPhoneMode && !/iPhone|iPod/i.test(userAgent),
    isCapacitorSurface: layout.surface === 'capacitor-ios' || layout.surface === 'capacitor-android',
    // Native SwiftUI chrome on iPhone AND iPad (decided 2026-07-19): the web
    // top bar never matched the native Liquid Glass language on iPad no matter
    // how it was styled. Mirrors shouldUseNativeTopChrome in
    // RootShellViewController.swift.
    useNativeTopChrome: layout.surface === 'capacitor-ios',
  }
}
