import { describe, expect, it } from 'vitest'
import { deriveAppSurfaceBlock } from '@/services/lego_blocks/units/appSurfaceBlock'

const MAC = { platform: 'MacIntel', userAgent: 'Mozilla/5.0 (Macintosh)' }
const IPHONE = { platform: 'iPhone', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)' }

describe('what kind of machine the app is on', () => {
  it('the desktop window on a Mac', () => {
    expect(deriveAppSurfaceBlock({ surface: 'electron', mode: 'desktop' }, MAC)).toMatchObject({
      isElectronDesktopSurface: true, isMacDesktopSurface: true, isMacPlatform: true, phoneMode: false, useNativeTopChrome: false,
    })
  })

  it('a narrow window of the Mac app still has the system’s round buttons on its corner', () => {
    expect(deriveAppSurfaceBlock({ surface: 'electron', mode: 'tablet' }, MAC).isMacDesktopSurface).toBe(true)
    expect(deriveAppSurfaceBlock({ surface: 'browser', mode: 'tablet' }, MAC).isMacDesktopSurface).toBe(false)
  })

  it('the desktop window elsewhere has Ctrl in its hints', () => {
    expect(deriveAppSurfaceBlock({ surface: 'electron', mode: 'desktop' }, { platform: 'Win32', userAgent: 'Windows' })).toMatchObject({
      isElectronDesktopSurface: true, isMacDesktopSurface: false, isMacPlatform: false,
    })
  })

  it('an iPhone and an iPad have the native bar; only the iPhone is held as a phone', () => {
    expect(deriveAppSurfaceBlock({ surface: 'capacitor-ios', mode: 'phone' }, IPHONE)).toMatchObject({
      iPhoneMode: true, iPhoneHandsetMode: true, useNativeTopChrome: true, isCapacitorSurface: true,
    })
    expect(deriveAppSurfaceBlock({ surface: 'capacitor-ios', mode: 'tablet' }, MAC)).toMatchObject({
      iPhoneMode: false, iPhoneHandsetMode: false, useNativeTopChrome: true,
    })
  })

  it('the website: a phone in the hand, but not a narrow window on a Mac', () => {
    expect(deriveAppSurfaceBlock({ surface: 'browser', mode: 'phone' }, IPHONE)).toMatchObject({ iPhoneMode: false, iPhoneHandsetMode: true, useNativeTopChrome: false })
    expect(deriveAppSurfaceBlock({ surface: 'browser', mode: 'phone' }, MAC).iPhoneHandsetMode).toBe(false)
  })
})
