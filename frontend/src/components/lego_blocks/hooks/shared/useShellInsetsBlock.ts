import { useEffect, useMemo, type CSSProperties } from 'react'
import { deriveAdaptiveShellStateBlock } from '@/services/lego_blocks/integrations/uiNavigationBlock'
import type { UILayoutState } from '@/services/lego_blocks/units/uiLayoutBlock'

/**
 * The room the shell leaves free: the screen's safe areas and the on-screen keyboard, as numbers
 * for the shell's parts and as CSS variables for everything else.
 */
export function useShellInsetsBlock(layout: UILayoutState, useNativeTopChrome: boolean) {
  const { compactNav: narrowNav, topInset, rightInset, bottomInset, leftInset, drawerBottomInset } = useMemo(() => deriveAdaptiveShellStateBlock(layout), [layout])
  const keyboardVisible = layout.keyboardVisible
  const onIos = layout.surface === 'capacitor-ios'
  const compactNav = narrowNav || (onIos && keyboardVisible)
  const shouldUsePhoneSafeBottomPadding = onIos && layout.mode === 'phone' && !keyboardVisible && !useNativeTopChrome
  const mainBottomPadding = keyboardVisible
    ? Math.max(0, Math.round(layout.keyboardInset))
    : (shouldUsePhoneSafeBottomPadding ? Math.max(bottomInset, 14) : 0)
  const mainStageStyle = useMemo<CSSProperties | undefined>(() => (
    mainBottomPadding ? { paddingBottom: `${mainBottomPadding}px` } : undefined
  ), [mainBottomPadding])
  const shellSafeAreaVars = useMemo<CSSProperties>(() => ({
    '--ltm-safe-top': `${topInset}px`,
    '--ltm-safe-right': `${rightInset}px`,
    '--ltm-safe-bottom': `${bottomInset}px`,
    '--ltm-safe-left': `${leftInset}px`,
  }) as CSSProperties, [bottomInset, leftInset, rightInset, topInset])
  // Mirror the safe-area insets onto the document root as well: fixed overlays
  // that mount OUTSIDE .ltm-app-shell (BackgroundActivityBannerBlock, runtime
  // error surface, portals) otherwise resolve `var(--ltm-safe-top, 0px)` to the
  // 0px fallback and slide under the iOS status bar.
  useEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--ltm-safe-top', `${topInset}px`)
    root.setProperty('--ltm-safe-right', `${rightInset}px`)
    root.setProperty('--ltm-safe-bottom', `${bottomInset}px`)
    root.setProperty('--ltm-safe-left', `${leftInset}px`)
  }, [topInset, rightInset, bottomInset, leftInset])
  // The on-screen keyboard's height (0 when it is down), for overlays that must stay above it: a
  // dialog with a field would otherwise be centred behind the keyboard on the iPhone.
  const keyboardOverlayInset = keyboardVisible ? Math.max(0, Math.round(layout.keyboardInset)) : 0
  useEffect(() => {
    document.documentElement.style.setProperty('--ltm-keyboard-inset', `${keyboardOverlayInset}px`)
  }, [keyboardOverlayInset])

  return {
    compactNav,
    keyboardVisible,
    topInset,
    drawerBottomInset,
    mainStageStyle,
    shellSafeAreaVars,
    commandPaletteTopPadding: Math.max(80, topInset + 56),
    commandPaletteBottomPadding: Math.max(16, bottomInset + 12),
    /** Where the round button that opens the navigation sits on a narrow window. */
    drawerTriggerStyle: {
      bottom: `${bottomInset + (onIos ? 24 : 16)}px`,
      left: `${Math.max(16, leftInset + 16)}px`,
    },
  }
}
