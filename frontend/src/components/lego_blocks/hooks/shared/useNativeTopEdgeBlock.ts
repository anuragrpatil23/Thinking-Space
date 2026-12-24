import { useEffect, useState } from 'react'
import { useNativeMenuOpenBlock } from '@/components/lego_blocks/hooks/shared/useNativeMenuOpenBlock'
import { usePageTopColorBlock } from '@/components/lego_blocks/hooks/shared/usePageTopColorBlock'
import { isDarkColorBlock } from '@/services/lego_blocks/units/pageTopColorBlock'
import { useThemeSurfaceColorBlock } from '@/components/lego_blocks/hooks/shared/useThemeSurfaceColorBlock'
import { getTopChromeAppearanceBlock, TOP_CHROME_APPEARANCE_EVENT_BLOCK, type TopChromeAppearanceStateBlock } from '@/services/lego_blocks/units/topChromeAppearanceBlock'
import { getPageTopInsetBlock, PAGE_TOP_INSET_EVENT_BLOCK, type PageTopInsetModeBlock, type PageTopInsetStateBlock } from '@/services/lego_blocks/units/pageTopInsetBlock'
import { isNativeChromeImmersedBlock, subscribeNativeChromeImmersionBlock } from '@/services/lego_blocks/units/nativeChromeImmersionBlock'
import { useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'

/**
 * What the iOS shell is told about the top of the screen, behind the clock: whether it is dark, which
 * colour it has, and whether the shell's own veil lies over it (IOS-NATIVE-CHROME.md, "The bars").
 */
export function useNativeTopEdgeBlock({ enabled, isNewThoughtRoute, pageBehindBar, pathname, route }: {
  enabled: boolean
  isNewThoughtRoute: boolean
  /** False on an iPad turned on its side: with the rail, every page is a card below the bar, Home's night sky too. */
  pageBehindBar: boolean
  pathname: string
  route: string
}) {
  useNativeMenuOpenBlock(enabled)
  // Fullscreen web overlays (Excalidraw focus mode etc.) hold an immersion
  // lease; while one is active the native iOS chrome hides entirely so the
  // overlay owns the screen, mirroring Electron focus mode.
  const [nativeChromeImmersed, setNativeChromeImmersed] = useState(() => isNativeChromeImmersedBlock())
  useEffect(() => subscribeNativeChromeImmersionBlock(setNativeChromeImmersed), [])
  // Native dark signal = app-level dark theme OR a page-reported dark surface
  // (Home's time-of-day night backdrop via topChromeAppearanceBlock). Forwarded
  // to the iOS shell, which flips ONE root trait override — status glyphs,
  // top scrim, drawer, and bottom chrome all adapt from that single switch.
  const { resolvedColorMode, themeId } = useUIThemeBlock()
  const [pageReportedDarkSurface, setPageReportedDarkSurface] = useState(() => getTopChromeAppearanceBlock().dark)
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<TopChromeAppearanceStateBlock>).detail
      setPageReportedDarkSurface(Boolean(detail?.dark))
    }
    window.addEventListener(TOP_CHROME_APPEARANCE_EVENT_BLOCK, handler)
    // Child effects run BEFORE parent effects: the page (e.g. HomeFlatOrch)
    // dispatches its dark-surface state on mount before this listener exists.
    // Re-sync from the block's snapshot so the initial dispatch isn't lost.
    setPageReportedDarkSurface(getTopChromeAppearanceBlock().dark)
    return () => window.removeEventListener(TOP_CHROME_APPEARANCE_EVENT_BLOCK, handler)
  }, [])
  const themeSurfaceColor = useThemeSurfaceColorBlock(enabled)
  // Pages that are card-white under the status bar (the document viewer on
  // iPhone) ask for a paper-colored top inset here; same mount-order re-sync as
  // the appearance signal above, since the publisher's effect runs before this
  // listener binds.
  const [pageTopInsetMode, setPageTopInsetMode] = useState<PageTopInsetModeBlock>(() => getPageTopInsetBlock().mode)
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<PageTopInsetStateBlock>).detail
      setPageTopInsetMode(detail?.mode === 'paper' || detail?.mode === 'flush' ? detail.mode : 'default')
    }
    window.addEventListener(PAGE_TOP_INSET_EVENT_BLOCK, handler)
    setPageTopInsetMode(getPageTopInsetBlock().mode)
    return () => window.removeEventListener(PAGE_TOP_INSET_EVENT_BLOCK, handler)
  }, [])
  // New Note paints its own opaque strip under the status bar and the document viewer asks for a
  // paper one, so the native veil has nothing to refract over either and shows as a grey feathered
  // band. The reels deck (`flush`) runs a photo under the clock and darkens it itself.
  const topScrimHidden = isNewThoughtRoute || pageTopInsetMode !== 'default'
  // With the veil gone the page itself stands under the clock, in its own colour (a Night book in a
  // light app), and iOS fades it there in the colour it is told.
  const pageTopColor = usePageTopColorBlock(
    enabled && (nativeChromeImmersed || topScrimHidden),
    `${route} ${themeSurfaceColor} ${nativeChromeImmersed} ${pageTopInsetMode} ${pageReportedDarkSurface}`,
  )
  // Home runs its own picture under the clock, so the veil keeps its bare material there ('' = none).
  const onHome = pageBehindBar && (pathname === '/' || pathname === '/home-canvas')
  const topScrimColor = pageTopColor ?? (onHome ? '' : themeSurfaceColor)
  const nativeTopBarDark = nativeChromeImmersed && pageTopColor
    ? isDarkColorBlock(pageTopColor)
    : (pageReportedDarkSurface && (pageBehindBar || nativeChromeImmersed)) || resolvedColorMode === 'dark'
  return { pageLook: `${themeId} ${resolvedColorMode}`, nativeChromeImmersed, nativeTopBarDark, pageTopInsetMode, topScrimColor, topScrimHidden }
}
