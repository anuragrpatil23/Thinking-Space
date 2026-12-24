import { memo, useCallback, useEffect, useMemo, useState, type MutableRefObject } from 'react'
import { Globe } from 'lucide-react'
import { useElectronPageBlock, useElectronPageEventsBlock, type ElectronWebviewElementBlock } from '@/components/lego_blocks/hooks/shared/useElectronPageBlock'
import { NO_CONNECTION_WORDS_BLOCK, useElectronWebviewLoadErrorBlock } from '@/components/lego_blocks/hooks/shared/useElectronWebviewLoadErrorBlock'
import { useInlinePageBlock } from '@/components/lego_blocks/hooks/shared/useInlinePageBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { useUrlToOpenBlock } from '@/components/lego_blocks/hooks/shared/useUrlToOpenBlock'
import { useWebviewColorSchemeBlock } from '@/components/lego_blocks/hooks/shared/useWebviewColorSchemeBlock'
import { useWebviewSiteCheckBlock } from '@/components/lego_blocks/hooks/shared/useWebviewSiteCheckBlock'
import { useWindowActivityBlock } from '@/components/lego_blocks/hooks/shared/useWindowActivityBlock'
import { DocumentFailedBlock, DocumentOpeningBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import { useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import UrlHeaderBlock from '@/components/lego_blocks/units/UrlHeaderBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { EmptyStateBlock, ErrorStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import type { InlineWebViewTheme } from '@/services/lego_blocks/units/inlineWebViewBlock'
import { openOutsideBlock } from '@/services/lego_blocks/units/openOutsideBlock'
import { isValidHttpUrlBlock } from '@/services/lego_blocks/units/urlShortcutBlock'
import { cn } from '@/lib/utils'
import { getCurrentWorkspaceProfileBlock } from '@/services/lego_blocks/units/profileContextBlock'

// Per-profile web partition: the default profile keeps the historic partition
// (existing logins survive), other profiles get their own cookie jar so e.g.
// work and personal Gmail can stay signed in side by side.
const LINK_WEBVIEW_PARTITION = getCurrentWorkspaceProfileBlock().webviewPartition
type ElectronWebviewRefBlock = MutableRefObject<ElectronWebviewElementBlock | null>

/** The page on screen, for a bar that stands somewhere else. */
export interface UrlOpenPageBlock {
  /** Where it is now, after any click in it */
  url: string
  /** Given while there is a page to go back to */
  onBack?: () => void
  onReload: () => void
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
  /** Tells the bar over the page what it needs for the page's buttons, which are then not drawn here. Null when the page goes. */
  onPage?: (page: UrlOpenPageBlock | null) => void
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

/** A browser never tells why a page in a frame did not come; that there is no connection it does say.
 *  Asked again for each address and each try. */
function useFrameLoadError(inFrame: boolean, url: string | null, attempt: number): string | null {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (inFrame && !navigator.onLine ? NO_CONNECTION_WORDS_BLOCK : null), [inFrame, url, attempt])
}

function UrlDocumentBlock({
  path,
  url: directUrl,
  onClose,
  showCloseButton,
  className,
  partition,
  hideHeader,
  roomy = false,
  onPage,
  suspended,
  scrollerRef,
  onCheckUnfinished,
  onPageLoaded,
  pageColorScheme,
}: UrlDocumentBlockProps) {
  const { url: resolvedUrl, loading, error } = useUrlToOpenBlock(path, directUrl)
  const [reloadKey, setReloadKey] = useState(0)
  const isElectronRuntime = Boolean(window.electronAPI?.isElectron)
  // Force the guest site's prefers-color-scheme to match the app. Electron
  // webviews already inherit this via nativeTheme.themeSource (uiThemeOrch);
  // iOS needs it pushed to the native WKWebView's overrideUserInterfaceStyle.
  const { resolvedColorMode } = useUIThemeBlock()
  const inlineWebViewTheme: InlineWebViewTheme = pageColorScheme ?? (resolvedColorMode === 'dark' ? 'dark' : 'light')
  const routeActive = useRouteActivityBlock()
  const windowActive = useWindowActivityBlock()
  // InlineWebView is iOS-only; exclude Electron even though Capacitor reports isNativePlatform() there
  const isCapacitorRuntime = isCapacitorNative() && !isElectronRuntime
  const shouldPauseElectronGuest = isElectronRuntime && (!routeActive || !windowActive || Boolean(suspended))
  const page = useElectronPageBlock({ isElectron: isElectronRuntime, isPaused: shouldPauseElectronGuest })
  const { webviewRef, isMounted: electronGuestMounted, instance: electronWebviewInstanceKey, canGoBack, goBack: handleGoBack } = page

  const isTrusted = useMemo(
    () => resolvedUrl !== null && isValidHttpUrlBlock(resolvedUrl),
    [resolvedUrl],
  )
  const electronLoadError = useElectronWebviewLoadErrorBlock({
    enabled: isElectronRuntime && isTrusted && electronGuestMounted,
    webviewRef,
    resolvedUrl,
    logSource: 'webview', instance: electronWebviewInstanceKey,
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
  const shownUrl = page.pageUrl ?? displayUrl
  const displayTitle = useMemo(() => {
    try { return new URL(displayUrl).hostname }
    catch { return 'Website' }
  }, [displayUrl])
  useElectronPageEventsBlock(page, { url: resolvedUrl, isTrusted, scrollerRef })
  const { areaRef: contentAreaRef, loadError: inlineLoadError } = useInlinePageBlock({ enabled: isCapacitorRuntime && isTrusted, url: resolvedUrl, suspended: Boolean(suspended) || !routeActive, theme: inlineWebViewTheme, reloadKey })
  const frameLoadError = useFrameLoadError(!isElectronRuntime && !isCapacitorRuntime, resolvedUrl, reloadKey)
  const pageLoadError = electronLoadError ?? inlineLoadError ?? frameLoadError

  const reloadElectronPage = page.reload
  const handleReload = useCallback(() => {
    if (isElectronRuntime) reloadElectronPage()
    else setReloadKey(k => k + 1)
  }, [isElectronRuntime, reloadElectronPage])

  const pageIsShown = !loading && !error && isTrusted
  useEffect(() => {
    if (!onPage || !pageIsShown) return
    onPage({ url: shownUrl, onBack: isElectronRuntime && canGoBack ? handleGoBack : undefined, onReload: handleReload })
    return () => onPage(null)
  }, [onPage, pageIsShown, shownUrl, isElectronRuntime, canGoBack, handleGoBack, handleReload])

  const openExternal = useCallback(() => {
    if (shownUrl) openOutsideBlock(shownUrl)
  }, [shownUrl])

  if (loading) {
    return <DocumentOpeningBlock label="Opening the page" className={cn('h-full', className)} />
  }

  if (error || !isTrusted) {
    return (
      <div className={cn('flex h-full flex-col items-center p-8', className)}>
        <DocumentFailedBlock what="This page" message={error ?? 'This address cannot be opened here. It has to begin with https.'} />
        {showCloseButton && onClose && (
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
        )}
      </div>
    )
  }

  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)}>
      {/* URL bar */}
      {!hideHeader && !onPage && (
        <UrlHeaderBlock
          url={shownUrl}
          path={path}
          canGoBack={canGoBack}
          onBack={isElectronRuntime ? handleGoBack : undefined}
          onReload={handleReload}
          onOpenOutside={openExternal}
          onClose={showCloseButton ? onClose : undefined}
        />
      )}

      {/* Content area */}
      <div ref={contentAreaRef} className={cn('relative min-h-0 flex-1 overflow-hidden', roomy && 'dark:mx-3 dark:mb-3 dark:mt-2 dark:rounded-xl')}>
        {/* The site would not load: say so here, with the ways out */}
        {pageLoadError && (
          <div className="absolute inset-0 z-10 flex bg-background">
            <ErrorStateBlock
              fill
              title="This page could not be loaded"
              description={pageLoadError}
              onRetry={handleReload}
              action={{ label: isCapacitorRuntime ? 'Open in Safari' : 'Open in browser', onClick: openExternal }}
            />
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
              <EmptyStateBlock
                fill
                icon={Globe}
                title="This page went to sleep"
                description="It had not been looked at for a while. Load it again to go on."
                action={{ label: 'Load it again', onClick: handleReload, icon: APP_ICONS.refresh }}
              />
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
