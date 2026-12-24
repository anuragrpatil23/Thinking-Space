import { useEffect, useMemo, type CSSProperties } from 'react'
import { deriveAdaptiveShellStateBlock } from '@/services/lego_blocks/integrations/uiNavigationBlock'
import type { UILayoutState } from '@/services/lego_blocks/units/uiLayoutBlock'

/**
 * The room the shell leaves free: the screen's safe areas and the on-screen keyboard, as numbers
 * for the shell's parts. A page takes the safe areas from CSS, `--ltm-safe-*` (base.css), which
 * follow the system by themselves; a copy written here in pixels was late, and the page jumped.
 */
export function useShellInsetsBlock(layout: UILayoutState, useNativeTopChrome: boolean) {
  const { compactNav: narrowNav, topInset, bottomInset, drawerBottomInset } = useMemo(() => deriveAdaptiveShellStateBlock(layout), [layout])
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
  // The on-screen keyboard's height (0 when it is down), for overlays that must stay above it: a
  // dialog with a field would otherwise be centred behind the keyboard on the iPhone.
  const keyboardOverlayInset = keyboardVisible ? Math.max(0, Math.round(layout.keyboardInset)) : 0
  useEffect(() => {
    document.documentElement.style.setProperty('--ltm-keyboard-inset', `${keyboardOverlayInset}px`)
    // iOS had pushed the whole window up to show the field. The dialog, the sheet, the open note or New note it is in now
    // stands clear of the keyboard by itself, and pushed as well, its title and Done stood under the clock.
    const field = document.activeElement
    if (!onIos || !keyboardOverlayInset || !field?.closest('[role="dialog"], .ts-md-viewer-root, .ltm-newthought-shell')) return
    window.scrollTo(0, 0)
    // A note's text is taller than the room: the line that is written on, not the text.
    const caretAt = field instanceof HTMLElement && field.isContentEditable ? document.getSelection()?.focusNode : null
    const line = caretAt instanceof Element ? caretAt : caretAt?.parentElement
    ;(line && field.contains(line) ? line : field).scrollIntoView({ block: 'nearest' })
  }, [keyboardOverlayInset, onIos])

  return {
    compactNav,
    keyboardVisible,
    topInset,
    drawerBottomInset,
    mainStageStyle,
    // Search stands clear of the iPad's bar (64 high, in Swift) and of the keyboard, which opens with
    // it: a card reaching under the keyboard was pushed up, and its field went behind the bar.
    commandPaletteTopPadding: Math.max(80, topInset + (useNativeTopChrome && layout.mode !== 'phone' ? 72 : 56)),
    commandPaletteBottomPadding: Math.max(16, bottomInset + 12, keyboardOverlayInset + 12),
  }
}
