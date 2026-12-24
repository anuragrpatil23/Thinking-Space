// The web page on the desktop: Electron's `<webview>`, from when it is put on the page to when it is let go.
// Its state is in useElectronPageBlock; what listens to it is in useElectronPageEventsBlock, called after
// whatever must be listening before the address is set.
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'
import { SWIPE_NAVIGATE_EVENT_BLOCK } from '@/components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'
import { isValidHttpUrlBlock } from '@/services/lego_blocks/units/urlShortcutBlock'
import { startWebviewMagnifierBlock } from '@/services/lego_blocks/units/webviewPinchZoomBlock'
import { startWebviewShortcutRelayBlock } from '@/services/lego_blocks/units/webviewShortcutRelayBlock'
import { startWebviewSiteCleanupBlock } from '@/services/lego_blocks/units/webviewSiteCleanupBlock'

const ELECTRON_WEBVIEW_UNLOAD_DELAY_MS = 3 * 60 * 60 * 1000

export interface ElectronWebviewElementBlock extends HTMLElement {
  canGoBack?: () => boolean
  getURL?: () => string
  canGoForward?: () => boolean
  goBack?: () => void
  goForward?: () => void
  reload?: () => void
  executeJavaScript?: (script: string, userGesture?: boolean) => Promise<unknown>
  getAttribute: (qualifiedName: string) => string | null
  setAttribute: (qualifiedName: string, value: string) => void
}

/** `isPaused`: nobody is looking at it. After three hours of that the page is let go, and `isMounted` says so. */
export function useElectronPageBlock({ isElectron, isPaused }: { isElectron: boolean; isPaused: boolean }) {
  const webviewRef = useRef<ElectronWebviewElementBlock | null>(null)
  const [isMounted, setIsMounted] = useState(() => !isPaused)
  /** Another number is another `<webview>`. */
  const [instance, setInstance] = useState(0)
  const [canGoBack, setCanGoBack] = useState(false)
  /** Where the page is now, once it has gone somewhere by itself or by a click */
  const [pageUrl, setPageUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!isElectron) return
    if (!isPaused) {
      setIsMounted(true)
      return
    }

    const timeoutId = window.setTimeout(() => {
      setIsMounted(false)
      setCanGoBack(false)
    }, ELECTRON_WEBVIEW_UNLOAD_DELAY_MS)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [isElectron, isPaused])

  const remount = useCallback(() => {
    setCanGoBack(false)
    setIsMounted(true)
    setInstance(value => value + 1)
  }, [])

  const goBack = useCallback(() => {
    webviewRef.current?.goBack?.()
  }, [])

  const reload = useCallback(() => {
    const webview = webviewRef.current
    if (!isMounted || !webview?.reload) {
      remount()
      return
    }
    try {
      webview.reload()
    } catch (error) {
      if (error instanceof Error && error.message.includes('dom-ready')) {
        remount()
        return
      }
      throw error
    }
  }, [isMounted, remount])

  return { isElectron, webviewRef, isMounted, instance, canGoBack, setCanGoBack, pageUrl, setPageUrl, goBack, reload }
}

export function useElectronPageEventsBlock(page: ReturnType<typeof useElectronPageBlock>, { url, isTrusted, scrollerRef }: {
  url: string | null
  isTrusted: boolean
  scrollerRef?: MutableRefObject<((deltaPx: number) => void) | null>
}) {
  const { isElectron, webviewRef, isMounted, instance, setCanGoBack, setPageUrl } = page

  // Hand the parent a way to scroll the guest page from the host document.
  // Keyboard-driven readers need this: the user never clicks into the webview,
  // so the guest never receives the arrow keys itself.
  useEffect(() => {
    if (!scrollerRef) return
    if (!isElectron || !isMounted) {
      scrollerRef.current = null
      return
    }
    scrollerRef.current = (deltaPx: number) => {
      const webview = webviewRef.current
      if (!webview?.executeJavaScript) return
      // Throws (rather than rejects) while a new article's page is still
      // attaching; a keypress then is simply dropped.
      try {
        void webview
          .executeJavaScript(`window.scrollBy({ top: ${Number(deltaPx)}, behavior: 'instant' })`)
          .catch(() => { /* guest navigated or was destroyed mid-keypress */ })
      } catch { /* not dom-ready yet */ }
    }
    return () => { scrollerRef.current = null }
  }, [scrollerRef, isElectron, isMounted, webviewRef])

  // Electron guest views can reload when React re-applies the same `src`
  // during parent re-renders. Set `src` imperatively only when the target URL
  // actually changes so workspace-tab switches preserve the live page state,
  // or when the guest itself is a new one, which has no address yet.
  useEffect(() => {
    if (!isElectron || !url) return
    const webview = webviewRef.current
    if (!webview) return
    if (webview.getAttribute('src') === url) return
    webview.setAttribute('src', url)
  }, [isElectron, url, isMounted, instance, webviewRef])

  // Webview back-state tracking (Electron only)
  useEffect(() => {
    setCanGoBack(false)
    setPageUrl(null)
  }, [url, setCanGoBack, setPageUrl])

  useEffect(() => {
    if (!isElectron || !isTrusted || !isMounted) return
    const webview = webviewRef.current
    if (!webview) return

    const updateCanGoBack = () => {
      setCanGoBack(Boolean(webview.canGoBack?.()))
      try {
        const now = webview.getURL?.() ?? ''
        if (isValidHttpUrlBlock(now)) setPageUrl(now)
      } catch { /* not ready yet: the address asked for stands */ }
    }

    const stopMagnifier = startWebviewMagnifierBlock(webview)
    const stopShortcutRelay = startWebviewShortcutRelayBlock(webview, ['sidebar', 'header'])
    const stopSiteCleanup = startWebviewSiteCleanupBlock(webview as unknown as Parameters<typeof startWebviewSiteCleanupBlock>[0])

    webview.addEventListener('did-navigate', updateCanGoBack)
    webview.addEventListener('did-navigate-in-page', updateCanGoBack)
    webview.addEventListener('did-finish-load', updateCanGoBack as EventListener)
    return () => {
      stopMagnifier()
      stopShortcutRelay()
      stopSiteCleanup()
      webview.removeEventListener('did-navigate', updateCanGoBack)
      webview.removeEventListener('did-navigate-in-page', updateCanGoBack)
      webview.removeEventListener('did-finish-load', updateCanGoBack as EventListener)
    }
  }, [isMounted, instance, isElectron, isTrusted, webviewRef, setCanGoBack, setPageUrl])

  // macOS 2-finger swipe: useWorkspaceTabHistoryBlock receives it and offers it
  // here first. The web page on screen takes it if it can go that way; otherwise
  // the swipe moves through the tab's own history.
  useEffect(() => {
    if (!isElectron) return
    const onSwipe = (event: Event) => {
      const direction = (event as CustomEvent<{ direction: 'back' | 'forward' }>).detail?.direction
      const wv = webviewRef.current
      if (!wv?.isConnected) return
      const onScreen = typeof wv.checkVisibility === 'function'
        ? wv.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions)
        : wv.offsetParent !== null
      if (!onScreen) return
      if (direction === 'back' && wv.canGoBack?.()) {
        event.preventDefault()
        wv.goBack?.()
      } else if (direction === 'forward' && wv.canGoForward?.()) {
        event.preventDefault()
        wv.goForward?.()
      }
    }
    window.addEventListener(SWIPE_NAVIGATE_EVENT_BLOCK, onSwipe)
    return () => window.removeEventListener(SWIPE_NAVIGATE_EVENT_BLOCK, onSwipe)
  }, [isElectron, webviewRef])
}
