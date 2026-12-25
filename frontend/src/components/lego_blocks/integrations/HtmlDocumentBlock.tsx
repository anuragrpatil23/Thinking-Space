import { webviewWaitBlock } from '@/services/lego_blocks/units/webviewWaitBlock'
import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { Minus, Plus } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { DocumentOpeningBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import { cn } from '@/lib/utils'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import LiveHtmlPageBlock, { type LiveHtmlWebviewBlock } from '@/components/lego_blocks/integrations/LiveHtmlPageBlock'
import { PageTopicContext } from '@/components/lego_blocks/units/pageTopicContextBlock'
import NoteFindBarBlock from '@/components/lego_blocks/units/NoteFindBarBlock'
import MarkdownTableOfContentsBlock from '@/components/lego_blocks/integrations/MarkdownTableOfContentsBlock'
import {
  HTML_PAGE_OUTLINE_SCRIPT_BLOCK,
  HTML_PAGE_SCROLLBAR_CSS_BLOCK,
  buildHtmlPageChromeHiddenWaitScriptBlock,
  buildHtmlPageOutlineMarkdownBlock,
  buildHtmlPageScrollToHeadingScriptBlock,
  parseHtmlPageHeadingsBlock,
} from '@/services/lego_blocks/units/htmlPageGuestBlock'
import { startWebviewShortcutRelayBlock } from '@/services/lego_blocks/units/webviewShortcutRelayBlock'
import { startWebviewMagnifierBlock } from '@/services/lego_blocks/units/webviewPinchZoomBlock'
import type { MarkdownTableOfContentsItemBlock } from '@/services/lego_blocks/units/markdownTableOfContentsBlock'
import {
  useWebviewFindBlock,
  type FindableWebviewElementBlock,
} from '@/components/lego_blocks/hooks/units/useWebviewFindBlock'

interface HtmlDocumentBlockProps {
  html: string
  /** Vault path of the page. With it (Electron) the page loads from a real
   *  URL scoped to its own folder, so relative scripts/data and localStorage
   *  work; without it the page falls back to an address-less data: URL. */
  path?: string
  /** Whether this document owns keyboard shortcuts (Cmd/Ctrl+F). */
  active?: boolean
  /** Reader scrolled down (true) or back up / to the top (false) — lets the
   *  host hide its header the way it does for a scrolled markdown note. */
  onChromeHiddenChange?: (hidden: boolean) => void
  className?: string
}

type HtmlPageWebviewElementBlock = FindableWebviewElementBlock & LiveHtmlWebviewBlock
const ZOOM_STEPS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]

/** Tells when the page is scrolled so that the header should go or come back. `start` at each page load. */
function watchPageChromeBlock(webview: LiveHtmlWebviewBlock, onHidden: (hidden: boolean) => void) {
  // Each page load gets its own generation, so a watch left over from the
  // previous load can never report into this one.
  let generation = 0
  const wait = webviewWaitBlock(webview)
  const watch = async (mine: number) => {
    // What the app currently shows; a fresh load starts with the header up.
    let known = false
    while (mine === generation) {
      const hidden: unknown = await wait.ask(buildHtmlPageChromeHiddenWaitScriptBlock(known))
      if (mine !== generation || typeof hidden !== 'boolean') return
      known = hidden
      onHidden(hidden)
    }
  }
  return {
    // The page navigated or the guest went away: the next load re-arms.
    start: () => { generation += 1; watch(generation).catch(() => undefined) },
    stop: () => { generation = -1; wait.stop() },
  }
}

export default function HtmlDocumentBlock({
  html,
  path,
  active = true,
  onChromeHiddenChange,
  className,
}: HtmlDocumentBlockProps) {
  const electron = isElectron()
  const webviewRef = useRef<HtmlPageWebviewElementBlock | null>(null)
  const [webview, setWebview] = useState<HtmlPageWebviewElementBlock | null>(null)
  const onWebview = useCallback((node: LiveHtmlWebviewBlock | null) => { webviewRef.current = node as HtmlPageWebviewElementBlock | null; setWebview(node as HtmlPageWebviewElementBlock | null) }, [])
  const { resolvedColorMode } = useUIThemeBlock()
  const onOpenTopic = useContext(PageTopicContext)
  const guestReadyRef = useRef(false)
  const [zoom, setZoom] = useState(1)
  const [findOpen, setFindOpen] = useState(false)
  const find = useWebviewFindBlock(webviewRef, { active: findOpen })
  const [outlineMarkdown, setOutlineMarkdown] = useState('')
  const onChromeHiddenChangeRef = useRef(onChromeHiddenChange)
  onChromeHiddenChangeRef.current = onChromeHiddenChange

  const reload = useCallback(() => {
    if (!guestReadyRef.current) return
    try {
      webviewRef.current?.reload?.()
    } catch {
      // Guest detached between the ready event and now.
    }
  }, [])

  useEffect(() => {
    if (!webview) return
    guestReadyRef.current = false
    const chrome = watchPageChromeBlock(webview, hidden => onChromeHiddenChangeRef.current?.(hidden))
    const onReady = () => {
      guestReadyRef.current = true
      // A fresh load starts at the top, whatever the last one reported.
      onChromeHiddenChangeRef.current?.(false)
      webview.insertCSS?.(HTML_PAGE_SCROLLBAR_CSS_BLOCK).catch(() => { /* guest went away */ })
      webview.executeJavaScript?.(HTML_PAGE_OUTLINE_SCRIPT_BLOCK)
        .then((value) => setOutlineMarkdown(buildHtmlPageOutlineMarkdownBlock(parseHtmlPageHeadingsBlock(value))))
        .catch(() => setOutlineMarkdown(''))
      chrome.start()
      // Chromium keeps zoom per origin; re-assert ours so the control and the
      // page never disagree after a reload or a remount.
      try {
        webview.setZoomFactor?.(zoomRef.current)
      } catch {
        // Guest detached.
      }
    }
    webview.addEventListener('dom-ready', onReady)
    const stopMagnifier = startWebviewMagnifierBlock(webview)
    const stopShortcutRelay = startWebviewShortcutRelayBlock(webview, ['sidebar', 'header', 'find'])
    return () => {
      stopMagnifier()
      stopShortcutRelay()
      chrome.stop()
      webview.removeEventListener('dom-ready', onReady)
      onChromeHiddenChangeRef.current?.(false)
    }
  }, [webview])

  const scrollToHeading = useCallback((heading: MarkdownTableOfContentsItemBlock) => {
    if (!guestReadyRef.current) return
    // The outline is one heading per line (1-based), so the line locates it.
    try {
      webviewRef.current?.executeJavaScript?.(buildHtmlPageScrollToHeadingScriptBlock(heading.line - 1))
        .catch(() => { /* guest went away */ })
    } catch { /* detached between the ready event and now: a webview throws, not rejects */ }
  }, [])

  // The page URL is stable while the file changes underneath it, so a saved
  // edit (ours or an agent's) needs an explicit reload to show up.
  const loadedHtmlRef = useRef(html)
  useEffect(() => {
    if (loadedHtmlRef.current === html) return
    loadedHtmlRef.current = html
    if (path) reload()
  }, [html, path, reload])

  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  const stepZoom = useCallback((direction: 1 | -1) => {
    const current = ZOOM_STEPS.findIndex((step) => step >= zoomRef.current - 0.001)
    const index = Math.min(ZOOM_STEPS.length - 1, Math.max(0, (current < 0 ? ZOOM_STEPS.length - 1 : current) + direction))
    const next = ZOOM_STEPS[index]
    setZoom(next)
    if (!guestReadyRef.current) return
    try {
      webviewRef.current?.setZoomFactor?.(next)
    } catch {
      // Guest detached.
    }
  }, [])

  const showWebview = electron && Boolean(webview)
  useEffect(() => {
    if (!showWebview || !active) return
    // Pressed inside the page, the shortcut is relayed out and replayed on
    // this window (webviewShortcutRelayBlock), so it lands here either way.
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && (event.key === 'f' || event.key === 'F')) {
        event.preventDefault()
        setFindOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showWebview, active])

  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)}>
      {showWebview && (
        // Same strip a markdown note has under its header: Contents on the
        // left; the page tools take the place of the markdown-only ones.
        <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-border/50 bg-paper p-2">
          <MarkdownTableOfContentsBlock
            content={outlineMarkdown}
            currentLine={0}
            onSelectHeading={scrollToHeading}
          />
          <div className="ml-auto flex items-center gap-0.5">
            <IconButtonBlock icon={APP_ICONS.search} label="Find in page" size="sm" onClick={() => setFindOpen(true)} />
            <IconButtonBlock icon={Minus} label="Zoom out" size="sm" disabled={zoom <= ZOOM_STEPS[0]} onClick={() => stepZoom(-1)} />
            <span className="min-w-[2.75rem] text-center text-label leading-4 font-semibold tabular-nums text-muted-foreground">
              {Math.round(zoom * 100)}%
            </span>
            <IconButtonBlock icon={Plus} label="Zoom in" size="sm" disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]} onClick={() => stepZoom(1)} />
            <IconButtonBlock icon={APP_ICONS.refresh} label="Reload page" size="sm" onClick={reload} />
          </div>
        </div>
      )}
      {/* Edge to edge: every pixel of inset narrows the page's own viewport
          and can tip it into its small-screen layout. */}
      <div className="relative min-h-0 flex-1 overflow-hidden bg-background">
        {findOpen && showWebview && (
          <div className="absolute right-3 top-3 z-10">
            <NoteFindBarBlock
              value={find.query}
              onChange={find.setQuery}
              count={find.matchCount}
              current={find.activePosition - 1}
              onStep={direction => (direction > 0 ? find.next() : find.prev())}
              onClose={() => setFindOpen(false)}
              focusKey={1}
              placeholder="Find in page"
            />
          </div>
        )}
        <LiveHtmlPageBlock
          html={html}
          path={path}
          title="HTML page"
          drawing={{ theme: resolvedColorMode }}
          onOpenTopic={onOpenTopic}
          onWebview={onWebview}
          allowPopups
          className="h-full w-full bg-white"
          waiting={(
            <DocumentOpeningBlock label="Opening the page" className="h-full min-h-[40vh]" />
          )}
        />
      </div>
    </div>
  )
}
