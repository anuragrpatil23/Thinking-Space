// The web page on iPhone and iPad: a native WKWebView laid over the element this gives the ref for.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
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
import { isCoveredByOverlayBlock, onOverlaysChangedBlock } from '@/services/lego_blocks/units/overlayStackBlock'

/** Once nothing around `el` moves any more: a page slides in from the side, and a place taken on the way is the wrong one. */
function whenAtRestBlock(el: Element, then: () => void): void {
  const moving = (document.getAnimations?.() ?? []).filter((animation) => {
    const effect = animation.effect
    return effect instanceof KeyframeEffect && effect.target?.contains(el) && effect.getComputedTiming().endTime !== Infinity
  })
  if (moving.length === 0) then()
  else void Promise.allSettled(moving.map((animation) => animation.finished)).then(then)
}

/** The native page lies over all that this page draws, so it goes out of the way of a sheet, the search or a menu over it. */
function useIsCoveredBlock(areaRef: RefObject<Element | null>, enabled: boolean): boolean {
  const [covered, setCovered] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let frame = 0
    // A popover gets its place as it is drawn: looked at in the next frame
    const look = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => setCovered(areaRef.current !== null && isCoveredByOverlayBlock(areaRef.current))) }
    look()
    const off = onOverlaysChangedBlock(look)
    return () => { off(); cancelAnimationFrame(frame) }
  }, [areaRef, enabled])
  return enabled && covered
}

export function useInlinePageBlock({ enabled, url, suspended, theme, reloadKey }: {
  enabled: boolean
  url: string | null
  /** Out of sight, behind another file or another place: the page is closed, and loaded anew when it is shown again. */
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

  /** This component's native page is there. */
  const mountedRef = useRef(false)
  const covered = useIsCoveredBlock(areaRef, enabled && Boolean(url) && !suspended)
  const coveredRef = useRef(covered)
  coveredRef.current = covered

  // Overlay a native WKWebView over the content area div, kept in sync
  // via ResizeObserver so it survives panel resizes and layout changes.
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
      if (mountedRef.current && !coveredRef.current) void updateInlineWebViewFrameBlock(getRect())
    })
    whenAtRestBlock(el, () => {
      if (gone) return
      void openInlineWebViewBlock(url, getRect(), themeRef.current)
      mountedRef.current = true
      if (coveredRef.current) void suspendInlineWebViewBlock()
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

  // Out of the way and back, without loading it again: what was typed in it and where it was scrolled to stay.
  useLayoutEffect(() => {
    const el = areaRef.current
    if (!mountedRef.current || !el) return
    if (covered) void suspendInlineWebViewBlock()
    else void resumeInlineWebViewBlock(el.getBoundingClientRect())
  }, [covered])

  // Push app theme changes to the live webview so an open article re-themes
  // when the user flips dark/light without needing a reload.
  useEffect(() => {
    if (!mountedRef.current || suspended) return
    void setInlineWebViewThemeBlock(theme)
  }, [enabled, theme, suspended])

  return { areaRef, loadError }
}
