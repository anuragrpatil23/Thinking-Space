import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { UrlPageControlsBlock } from '@/components/lego_blocks/units/UrlPageControlsBlock'
import { SWIPE_NAVIGATE_EVENT_BLOCK } from '@/components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'
import { Check, ChevronLeft, Link2, Globe, X } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { copyTextToClipboardBlock } from '@/services/lego_blocks/units/clipboardBlock'
import { startWebviewShortcutRelayBlock } from '@/services/lego_blocks/units/webviewShortcutRelayBlock'
import { startWebviewMagnifierBlock } from '@/services/lego_blocks/units/webviewPinchZoomBlock'
import { startWebviewSiteCleanupBlock } from '@/services/lego_blocks/units/webviewSiteCleanupBlock'
import { useElectronWebviewLoadErrorBlock } from '@/components/lego_blocks/hooks/shared/useElectronWebviewLoadErrorBlock'
import { useWebviewColorSchemeBlock } from '@/components/lego_blocks/hooks/shared/useWebviewColorSchemeBlock'
import { useWebviewSiteCheckBlock } from '@/components/lego_blocks/hooks/shared/useWebviewSiteCheckBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { useWindowActivityBlock } from '@/components/lego_blocks/hooks/shared/useWindowActivityBlock'
import { readUrlShortcutOrch } from '@/services/orchestrators/urlShortcutOrch'
import { isValidHttpUrlBlock } from '@/services/lego_blocks/units/urlShortcutBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import {
  openInlineWebViewBlock,
  closeInlineWebViewBlock,
  suspendInlineWebViewBlock,
  resumeInlineWebViewBlock,
  updateInlineWebViewFrameBlock,
  setInlineWebViewThemeBlock,
  type InlineWebViewTheme,
} from '@/services/lego_blocks/units/inlineWebViewBlock'
import { useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import { cn } from '@/lib/utils'
import { getCurrentWorkspaceProfileBlock } from '@/services/lego_blocks/units/profileContextBlock'

// Per-profile web partition: the default profile keeps the historic partition
// (existing logins survive), other profiles get their own cookie jar so e.g.
// work and personal Gmail can stay signed in side by side.
const LINK_WEBVIEW_PARTITION = getCurrentWorkspaceProfileBlock().webviewPartition
const ELECTRON_WEBVIEW_UNLOAD_DELAY_MS = 3 * 60 * 60 * 1000
type ElectronWebviewRefBlock = React.MutableRefObject<ElectronWebviewElementBlock | null>

interface ElectronWebviewElementBlock extends HTMLElement {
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

interface UrlDocumentBlockProps {
  /** Path to a .url file, OR a direct URL to display. */
  path?: string
  url?: string
  onClose?: () => void
  showCloseButton?: boolean
  className?: string
  /** Override the Electron webview partition. Defaults to the shared links partition. */
  partition?: string
  /** Hide the URL bar (e.g. when top chrome provides a header toggle). */
  hideHeader?: boolean
  /** The page's edges as the Feed's reading side draws them: to the edge by day, a margin in the dark. */
  roomy?: boolean
  /** Where the page's buttons are drawn instead of in a bar of its own above it. Null until that place is there. */
  controlsHost?: HTMLElement | null
  /** Suspend the native WKWebView (iOS) — use when a native-layer overlay (e.g. drawer) is open. */
  suspended?: boolean
  /** The look the page is asked for, where this place has a mode of its own (the home canvas). Left out: the app's. */
  pageColorScheme?: 'dark' | 'light'
  /** Receives a scroller for the embedded page, letting a keyboard-driven
   *  parent scroll the document without the user clicking into it.
   *
   *  Only wired on Electron, where the <webview> exposes executeJavaScript.
   *  Stays null for the iOS native overlay and for the plain <iframe> fallback
   *  (cross-origin — the parent cannot script it). */
  scrollerRef?: MutableRefObject<UrlDocumentScrollerBlock | null>
  /** The site answered with a "verify you are human" check that did not finish (desktop only) */
  onCheckUnfinished?: () => void
  /** The page itself arrived, not a check (desktop only) */
  onPageLoaded?: () => void
}

/** Scrolls the embedded document by `deltaPx` (negative scrolls up). */
export type UrlDocumentScrollerBlock = (deltaPx: number) => void

const ElectronPersistentWebviewBlock = memo(function ElectronPersistentWebviewBlock({
  webviewRef,
  title,
  partition,
  useragent,
  className,
}: {
  webviewRef: ElectronWebviewRefBlock
  title: string
  partition: string
  useragent?: string
  className?: string
}) {
  return (
    <webview
      ref={(node) => {
        webviewRef.current = node as ElectronWebviewElementBlock | null
      }}
      title={title}
      partition={partition}
      useragent={useragent}
      // Spotify relies on Widevine/EME, which Electron only exposes to
      // guest content when browser plugins are explicitly enabled.
      plugins
      allowpopups
      className={className}
    />
  )
})

function UrlDocumentBlock({
  path,
  url: directUrl,
  onClose,
  showCloseButton,
  className,
  partition,
  hideHeader,
  roomy = false,
  controlsHost,
  suspended,
  scrollerRef,
  onCheckUnfinished,
  onPageLoaded,
  pageColorScheme,
}: UrlDocumentBlockProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(directUrl ?? null)
  const [loading, setLoading] = useState(!directUrl)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [canGoBack, setCanGoBack] = useState(false)
  /** Where the page is now, once it has gone somewhere by itself or by a click */
  const [pageUrl, setPageUrl] = useState<string | null>(null)
  const [electronWebviewInstanceKey, setElectronWebviewInstanceKey] = useState(0)
  const webviewRef = useRef<ElectronWebviewElementBlock | null>(null)
  const contentAreaRef = useRef<HTMLDivElement | null>(null)
  const isElectronRuntime = Boolean(window.electronAPI?.isElectron)
  // Force the guest site's prefers-color-scheme to match the app. Electron
  // webviews already inherit this via nativeTheme.themeSource (uiThemeOrch);
  // iOS needs it pushed to the native WKWebView's overrideUserInterfaceStyle.
  const { resolvedColorMode } = useUIThemeBlock()
  const inlineWebViewTheme: InlineWebViewTheme = pageColorScheme ?? (resolvedColorMode === 'dark' ? 'dark' : 'light')
  // Latest theme, read at open time without re-triggering the mount effect.
  const inlineWebViewThemeRef = useRef(inlineWebViewTheme)
  inlineWebViewThemeRef.current = inlineWebViewTheme
  const routeActive = useRouteActivityBlock()
  const windowActive = useWindowActivityBlock()
  // InlineWebView is iOS-only; exclude Electron even though Capacitor reports isNativePlatform() there
  const isCapacitorRuntime = isCapacitorNative() && !isElectronRuntime
  const shouldPauseElectronGuest = isElectronRuntime && (!routeActive || !windowActive || Boolean(suspended))
  const [electronGuestMounted, setElectronGuestMounted] = useState(() => !shouldPauseElectronGuest)

  // Resolve URL from .url file
  useEffect(() => {
    if (directUrl) {
      setResolvedUrl(directUrl)
      setLoading(false)
      setError(null)
      return
    }
    if (!path) {
      setError('No file path or URL provided')
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    readUrlShortcutOrch(path)
      .then(result => {
        if (!cancelled) {
          setResolvedUrl(result.url)
          setLoading(false)
        }
      })
      .catch(err => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to read .url file')
          setLoading(false)
        }
      })
    return () => { cancelled = true }
  }, [path, directUrl])

  const isTrusted = useMemo(
    () => resolvedUrl !== null && isValidHttpUrlBlock(resolvedUrl),
    [resolvedUrl],
  )
  const pageLoadError = useElectronWebviewLoadErrorBlock({
    enabled: isElectronRuntime && isTrusted && electronGuestMounted,
    webviewRef,
    resolvedUrl,
    logSource: 'webview',
  })
  useWebviewColorSchemeBlock({ webviewRef, scheme: isElectronRuntime && electronGuestMounted ? pageColorScheme : undefined, instance: String(electronWebviewInstanceKey), url: resolvedUrl })
  useWebviewSiteCheckBlock({
    enabled: isElectronRuntime && isTrusted && electronGuestMounted,
    webviewRef,
    url: resolvedUrl,
    instance: electronWebviewInstanceKey,
    onUnfinished: onCheckUnfinished,
    onLoaded: onPageLoaded,
  })

  // Strip Electron/app tokens so webview looks like a plain Chrome browser to sites like Gmail.
  const webviewUserAgent = useMemo(() => {
    if (!isElectronRuntime) return undefined
    return navigator.userAgent
      .replace(/\s*Electron\/[\d.]+/g, '')
      .replace(/\s*Thinking Space\/[\d.]+/g, '')
      .trim()
  }, [isElectronRuntime])

  const displayUrl = resolvedUrl ?? ''
  const shownUrl = pageUrl ?? displayUrl
  const displayTitle = useMemo(() => {
    try { return new URL(displayUrl).hostname }
    catch { return 'Website' }
  }, [displayUrl])
  useEffect(() => {
    if (!isElectronRuntime) return
    if (!shouldPauseElectronGuest) {
      setElectronGuestMounted(true)
      return
    }

    const timeoutId = window.setTimeout(() => {
      setElectronGuestMounted(false)
      setCanGoBack(false)
    }, ELECTRON_WEBVIEW_UNLOAD_DELAY_MS)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [isElectronRuntime, shouldPauseElectronGuest])

  const getElectronWebviewBlock = useCallback((): ElectronWebviewElementBlock | null => {
    if (!isElectronRuntime) return null
    return webviewRef.current
  }, [isElectronRuntime])

  // Hand the parent a way to scroll the guest page from the host document.
  // Keyboard-driven readers need this: the user never clicks into the webview,
  // so the guest never receives the arrow keys itself.
  useEffect(() => {
    if (!scrollerRef) return
    if (!isElectronRuntime || !electronGuestMounted) {
      scrollerRef.current = null
      return
    }
    scrollerRef.current = (deltaPx: number) => {
      const webview = getElectronWebviewBlock()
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
  }, [scrollerRef, isElectronRuntime, electronGuestMounted, getElectronWebviewBlock])

  const remountElectronWebviewBlock = useCallback(() => {
    setCanGoBack(false)
    setElectronGuestMounted(true)
    setElectronWebviewInstanceKey(value => value + 1)
  }, [])

  // Electron guest views can reload when React re-applies the same `src`
  // during parent re-renders. Set `src` imperatively only when the target URL
  // actually changes so workspace-tab switches preserve the live page state.
  useEffect(() => {
    if (!isElectronRuntime || !resolvedUrl) return
    const webview = getElectronWebviewBlock()
    if (!webview) return
    if (webview.getAttribute('src') === resolvedUrl) return
    webview.setAttribute('src', resolvedUrl)
  }, [getElectronWebviewBlock, isElectronRuntime, resolvedUrl])

  // iOS: track whether the native WKWebView was created by this component
  // instance so we can use suspend/resume to preserve full session state
  // (cookies, scroll, forms, auth) instead of destroying and recreating.
  const iosWebViewMountedRef = useRef(false)

  // iOS: suspend the native WKWebView offscreen (before paint) when the
  // component is hidden, preserving all session state.
  useLayoutEffect(() => {
    if (!isCapacitorRuntime || !isTrusted || !resolvedUrl || !suspended) return
    if (iosWebViewMountedRef.current) {
      void suspendInlineWebViewBlock()
    }
  }, [isCapacitorRuntime, isTrusted, resolvedUrl, suspended])

  // iOS: overlay a native WKWebView over the content area div, kept in sync
  // via ResizeObserver so it survives panel resizes and layout changes.
  // Uses resume (no reload) if the webview was previously suspended.
  useEffect(() => {
    if (!isCapacitorRuntime || !isTrusted || !resolvedUrl || suspended) return
    const el = contentAreaRef.current
    if (!el) return

    const getRect = () => el.getBoundingClientRect()

    if (iosWebViewMountedRef.current) {
      // Webview was suspended — restore it at the correct frame (no reload).
      void resumeInlineWebViewBlock(getRect()).then((resumed) => {
        // If resume failed (webview was destroyed externally), fall back to open.
        if (!resumed) void openInlineWebViewBlock(resolvedUrl, getRect(), inlineWebViewThemeRef.current)
      })
    } else {
      // First open — create and load.
      void openInlineWebViewBlock(resolvedUrl, getRect(), inlineWebViewThemeRef.current)
      iosWebViewMountedRef.current = true
    }

    const observer = new ResizeObserver(() => {
      void updateInlineWebViewFrameBlock(getRect())
    })
    observer.observe(el)

    return () => {
      observer.disconnect()
      // Component unmounting — truly destroy the webview.
      void closeInlineWebViewBlock()
      iosWebViewMountedRef.current = false
    }
  }, [isCapacitorRuntime, isTrusted, resolvedUrl, suspended])

  // Push app theme changes to the live iOS webview so an open article re-themes
  // when the user flips dark/light without needing a reload.
  useEffect(() => {
    if (!isCapacitorRuntime || !iosWebViewMountedRef.current || suspended) return
    void setInlineWebViewThemeBlock(inlineWebViewTheme)
  }, [isCapacitorRuntime, inlineWebViewTheme, suspended])

  // Webview back-state tracking (Electron only)
  useEffect(() => {
    setCanGoBack(false)
    setPageUrl(null)
  }, [resolvedUrl])

  useEffect(() => {
    if (!isElectronRuntime || !isTrusted || !electronGuestMounted) return
    const webview = getElectronWebviewBlock()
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
  }, [electronGuestMounted, getElectronWebviewBlock, isElectronRuntime, isTrusted])

  // macOS 2-finger swipe: useWorkspaceTabHistoryBlock receives it and offers it
  // here first. The web page on screen takes it if it can go that way; otherwise
  // the swipe moves through the tab's own history.
  useEffect(() => {
    if (!isElectronRuntime) return
    const onSwipe = (event: Event) => {
      const direction = (event as CustomEvent<{ direction: 'back' | 'forward' }>).detail?.direction
      const wv = getElectronWebviewBlock()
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
  }, [getElectronWebviewBlock, isElectronRuntime])

  const handleGoBack = useCallback(() => {
    getElectronWebviewBlock()?.goBack?.()
  }, [getElectronWebviewBlock])

  const handleReload = useCallback(() => {
    if (isElectronRuntime) {
      const webview = getElectronWebviewBlock()
      if (!electronGuestMounted || !webview?.reload) {
        remountElectronWebviewBlock()
        return
      }
      try {
        webview.reload()
      } catch (error) {
        if (error instanceof Error && error.message.includes('dom-ready')) {
          remountElectronWebviewBlock()
          return
        }
        throw error
      }
    } else {
      setReloadKey(k => k + 1)
    }
  }, [electronGuestMounted, getElectronWebviewBlock, isElectronRuntime, remountElectronWebviewBlock])

  // The page's current address, with a brief check as the only confirmation
  const [linkCopied, setLinkCopied] = useState(false)
  const copyLink = useCallback(async () => {
    if (!shownUrl) return
    await copyTextToClipboardBlock(shownUrl)
    setLinkCopied(true)
    window.setTimeout(() => setLinkCopied(false), 1500)
  }, [shownUrl])

  const openExternal = useCallback(() => {
    if (!shownUrl) return
    if (window.electronAPI?.openExternal) {
      window.electronAPI.openExternal(shownUrl)
    } else {
      window.open(shownUrl, '_blank', 'noopener,noreferrer')
    }
  }, [shownUrl])

  if (loading) {
    return (
      <div className={cn('flex h-full items-center justify-center', className)}>
        <APP_ICONS.loading className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (error || !isTrusted) {
    return (
      <div className={cn('flex h-full flex-col items-center justify-center gap-3 p-8', className)}>
        <Globe className="h-8 w-8 text-muted-foreground/50" />
        <div className="text-sm text-destructive">{error ?? 'Invalid or unsupported URL.'}</div>
        {showCloseButton && onClose && (
          <button type="button" onClick={onClose} className="text-xs text-muted-foreground hover:text-foreground">
            Close
          </button>
        )}
      </div>
    )
  }

  const barButton = 'shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted/80 hover:text-foreground'
  const barIcon = 'h-3.5 w-3.5'

  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)}>
      {controlsHost && createPortal(
        <UrlPageControlsBlock url={shownUrl} onBack={isElectronRuntime && canGoBack ? handleGoBack : undefined} onReload={handleReload} />,
        controlsHost,
      )}
      {/* URL bar */}
      {!hideHeader && controlsHost === undefined && (
        <div className="ts-doc-header flex shrink-0 items-center gap-2 border-b border-border/50 px-4 py-2">
          {isElectronRuntime && (
            <button
              type="button"
              onClick={handleGoBack}
              disabled={!canGoBack}
              className={cn(barButton, 'disabled:pointer-events-none disabled:opacity-30')}
              title="Go back"
            >
              <ChevronLeft className={barIcon} />
            </button>
          )}
          <Globe className="h-3.5 w-3.5 shrink-0 text-tone-blue-vivid" />
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{shownUrl}</span>
          <button
            type="button"
            onClick={handleReload}
            className={barButton}
            title="Reload"
          >
            <APP_ICONS.refresh className={barIcon} />
          </button>
          <button
            type="button"
            onClick={() => { void copyLink() }}
            className={barButton}
            title={linkCopied ? 'Copied' : 'Copy link'}
            aria-label="Copy link"
          >
            {linkCopied ? <Check className={cn(barIcon, 'text-success')} /> : <Link2 className={barIcon} />}
          </button>
          <button
            type="button"
            onClick={openExternal}
            className={barButton}
            title="Open in external browser"
          >
            <APP_ICONS.openOutside className={barIcon} />
          </button>
          {showCloseButton && onClose && (
            <button
              type="button"
              onClick={onClose}
              className={barButton}
              title="Close"
            >
              <X className={barIcon} />
            </button>
          )}
        </div>
      )}

      {/* Content area */}
      <div ref={contentAreaRef} className={cn('relative min-h-0 flex-1 overflow-hidden', roomy && 'dark:mx-3 dark:mb-3 dark:mt-2 dark:rounded-xl')}>
        {/* The site would not load: say so here, with the ways out */}
        {pageLoadError && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background p-6">
            <div className="w-full max-w-sm text-center">
              <div className="text-sm font-medium text-foreground">This page did not load</div>
              <p className="mt-1.5 text-xs text-muted-foreground">{pageLoadError}</p>
              <div className="mt-4 flex justify-center gap-2">
                <button type="button" onClick={handleReload} className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted">Try again</button>
                <button type="button" onClick={openExternal} className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted">Open in browser</button>
              </div>
            </div>
          </div>
        )}
        {isElectronRuntime ? (
          electronGuestMounted ? (
            <ElectronPersistentWebviewBlock
              key={electronWebviewInstanceKey}
              webviewRef={webviewRef}
              title={displayTitle}
              partition={partition ?? LINK_WEBVIEW_PARTITION}
              useragent={webviewUserAgent}
              className="absolute inset-0 bg-background"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-background p-6">
              <div className="w-full max-w-md rounded-2xl border border-border/50 bg-muted/20 p-6 text-center">
                <div className="text-sm font-medium text-foreground">Webview inactive</div>
                <p className="mt-2 text-sm text-muted-foreground">
                  This page was suspended after inactivity. Reload to restore it.
                </p>
                <button
                  type="button"
                  onClick={handleReload}
                  className="mt-4 inline-flex rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Reload webview
                </button>
              </div>
            </div>
          )
        ) : isCapacitorRuntime ? (
          // Native WKWebView is overlaid by the plugin — render a transparent
          // placeholder so the React layout reserves the same space.
          <div className="absolute inset-0" />
        ) : (
          <iframe
            key={reloadKey}
            title={displayTitle}
            src={resolvedUrl!}
            className="absolute inset-0 h-full w-full bg-background"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          />
        )}
      </div>
    </div>
  )
}

export default memo(UrlDocumentBlock)
