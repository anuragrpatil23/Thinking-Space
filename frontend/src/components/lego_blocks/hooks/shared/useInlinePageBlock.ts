// The web page on iPhone and iPad: a native WKWebView laid over the element this gives the ref for.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  addInlineWebViewLoadFailedListenerBlock,
  openInlineWebViewBlock,
  closeInlineWebViewBlock,
  suspendInlineWebViewBlock,
  resumeInlineWebViewBlock,
  updateInlineWebViewFrameBlock,
  setInlineWebViewThemeBlock,
  type InlineWebViewTheme,
} from '@/services/lego_blocks/units/inlineWebViewBlock'

/** Once nothing around `el` moves any more: a page slides in from the side, and a place taken on the way is the wrong one. */
function whenAtRestBlock(el: Element, then: () => void): void {
  const moving = (document.getAnimations?.() ?? []).filter((animation) => {
    const effect = animation.effect
    return effect instanceof KeyframeEffect && effect.target?.contains(el) && effect.getComputedTiming().endTime !== Infinity
  })
  if (moving.length === 0) then()
  else void Promise.allSettled(moving.map((animation) => animation.finished)).then(then)
}

export function useInlinePageBlock({ enabled, url, suspended, theme, reloadKey }: {
  enabled: boolean
  url: string | null
  suspended: boolean
  theme: InlineWebViewTheme
  /** Another number loads the page anew. */
  reloadKey: number
}) {
  const areaRef = useRef<HTMLDivElement | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  // Latest theme, read at open time without re-triggering the mount effect.
  const themeRef = useRef(theme)
  themeRef.current = theme

  // Track whether the native WKWebView was created by this component
  // instance so we can use suspend/resume to preserve full session state
  // (cookies, scroll, forms, auth) instead of destroying and recreating.
  const mountedRef = useRef(false)

  // Suspend the native WKWebView offscreen (before paint) when the
  // component is hidden, preserving all session state.
  useLayoutEffect(() => {
    if (!enabled || !url || !suspended) return
    if (mountedRef.current) {
      void suspendInlineWebViewBlock()
    }
  }, [enabled, url, suspended])

  // Overlay a native WKWebView over the content area div, kept in sync
  // via ResizeObserver so it survives panel resizes and layout changes.
  // Uses resume (no reload) if the webview was previously suspended.
  useEffect(() => {
    if (!enabled || !url || suspended) return
    const el = areaRef.current
    if (!el) return

    let gone = false
    setLoadError(null)
    const failures = addInlineWebViewLoadFailedListenerBlock((message) => {
      if (gone) return
      mountedRef.current = false
      setLoadError(message)
    })

    const getRect = () => el.getBoundingClientRect()

    const observer = new ResizeObserver(() => {
      if (mountedRef.current) void updateInlineWebViewFrameBlock(getRect())
    })
    whenAtRestBlock(el, () => {
      if (gone) return
      if (mountedRef.current) {
        // Webview was suspended — restore it at the correct frame (no reload).
        void resumeInlineWebViewBlock(getRect()).then((resumed) => {
          // If resume failed (webview was destroyed externally), fall back to open.
          if (!resumed && !gone) void openInlineWebViewBlock(url, getRect(), themeRef.current)
        })
      } else {
        // First open — create and load.
        void openInlineWebViewBlock(url, getRect(), themeRef.current)
        mountedRef.current = true
      }
      observer.observe(el)
    })

    return () => {
      gone = true
      void failures.then((listener) => listener.remove())
      observer.disconnect()
      // Component unmounting — truly destroy the webview.
      void closeInlineWebViewBlock()
      mountedRef.current = false
    }
  }, [enabled, url, suspended, reloadKey])

  // Push app theme changes to the live webview so an open article re-themes
  // when the user flips dark/light without needing a reload.
  useEffect(() => {
    if (!mountedRef.current || suspended) return
    void setInlineWebViewThemeBlock(theme)
  }, [enabled, theme, suspended])

  return { areaRef, loadError }
}
