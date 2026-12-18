import { useEffect, useMemo, useRef, useState } from 'react'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { isLinkedDocumentPathBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import {
  DRAWING_FRAME_MESSAGE_BLOCK,
  drawingCommandScriptBlock,
  drawingStartHashBlock,
  drawingWaitScriptBlock,
  pageSpeaksDrawingBlock,
  parseDrawingReportBlock,
  withDrawingFrameBridgeBlock,
  type DrawingMomentReportBlock,
  type DrawingThemeBlock,
} from '@/services/lego_blocks/units/drawingHandshakeBlock'
import { useDrawingWeightsBlock } from '@/components/lego_blocks/hooks/integrations/useDrawingWeightsBlock'
import DrawingWeightsAskBlock from '@/components/lego_blocks/units/DrawingWeightsAskBlock'

// A vault HTML page, running. The one way the app shows one: the file viewer
// (HtmlDocumentBlock) and a personal tab's live page both use it.
//
// In the desktop app it loads in a <webview> from its own served folder, or
// from a data: address when it has none (a linked page). Elsewhere it runs in a
// sandboxed frame with no allow-same-origin. Both rules are in SECURITY.md.
//
// A page that offers the drawing handshake (drawingHandshakeBlock) is also
// given the app's theme and a step, and says which step it is on. What it says
// is data, checked before use. A page that offers none is shown as before.

// Must match VAULT_HTML_PAGE_PARTITION_BLOCK in electron vaultHtmlPageBlock.ts.
const HTML_PAGE_WEBVIEW_PARTITION = 'persist:thinking-space-html-pages'

export interface LiveHtmlWebviewBlock extends HTMLElement {
  executeJavaScript?: (code: string) => Promise<unknown>
  reload?: () => void
  setZoomFactor?: (factor: number) => void
  insertCSS?: (css: string) => Promise<string>
}

export interface LiveHtmlDrawingPropsBlock {
  theme: DrawingThemeBlock
  /** The step to show, from 1. Changing it moves the page there. */
  step?: number | null
  /** Told what the page is on, and what it offers. */
  onMoment?: (report: DrawingMomentReportBlock) => void
}

interface LiveHtmlPagePropsBlock {
  /** The page's text; null while it is read. */
  html: string | null
  /** Its vault path: with it, the desktop app serves it from its own folder. */
  path?: string
  title: string
  /** Given, a page that speaks the drawing handshake follows it. */
  drawing?: LiveHtmlDrawingPropsBlock
  /** The <webview> once it exists (desktop only), for find, zoom and reload. */
  onWebview?: (webview: LiveHtmlWebviewBlock | null) => void
  allowPopups?: boolean
  className?: string
  /** Shown while the address is being made. */
  waiting?: React.ReactNode
}

function encodeHtmlAsDataUrl(html: string): string {
  const utf8 = new TextEncoder().encode(html)
  let binary = ''
  for (let i = 0; i < utf8.length; i += 0x8000) binary += String.fromCharCode(...utf8.subarray(i, i + 0x8000))
  return `data:text/html;charset=utf-8;base64,${btoa(binary)}`
}

export default function LiveHtmlPageBlock({ html, path, title, drawing, onWebview, allowPopups, className = 'h-full w-full', waiting = null }: LiveHtmlPagePropsBlock) {
  const electron = isElectron()
  // undefined = still asking main for the served address; null = none, so the page runs alone.
  const [pageUrl, setPageUrl] = useState<string | null | undefined>(electron ? undefined : null)
  const speaks = !!drawing && !!html && pageSpeaksDrawingBlock(html)
  // The page opens at the step and theme it was asked for; later changes go through the handshake, without a reload.
  const start = useRef({ step: drawing?.step, theme: drawing?.theme })
  const startHash = speaks ? drawingStartHashBlock(start.current) : ''

  useEffect(() => {
    if (!electron) return
    const root = getStoredVaultRoot()
    const mint = window.electronAPI?.vaultHtmlPageUrl
    // A linked page gets no served folder: it runs alone from a data: URL and can reach no other file.
    if (!path || !root || !mint || isLinkedDocumentPathBlock(path)) { setPageUrl(null); return }
    let live = true
    setPageUrl(undefined)
    mint(root, path).then(url => { if (live) setPageUrl(url) }).catch(() => { if (live) setPageUrl(null) })
    return () => { live = false }
  }, [electron, path])

  const dataUrl = useMemo(() => (electron && pageUrl === null && html ? encodeHtmlAsDataUrl(html) + startHash : null), [electron, pageUrl, html, startHash])
  const webviewSrc = pageUrl ? pageUrl + startHash : dataUrl
  const frameUrl = useMemo(() => (!electron && html ? URL.createObjectURL(new Blob([speaks ? withDrawingFrameBridgeBlock(html) : html], { type: 'text/html;charset=utf-8' })) : null), [electron, html, speaks])
  useEffect(() => () => { if (frameUrl) URL.revokeObjectURL(frameUrl) }, [frameUrl])

  const [webview, setWebview] = useState<LiveHtmlWebviewBlock | null>(null)
  const frame = useRef<HTMLIFrameElement | null>(null)
  const told = useRef(drawing?.onMoment)
  told.current = drawing?.onMoment
  const lastStep = useRef<number | null | undefined>(start.current.step)

  useEffect(() => { onWebview?.(webview) }, [webview, onWebview])

  // ---- the page tells: in the webview by a script that waits on the page's own events; in a frame by a message
  useEffect(() => {
    if (!speaks || !webview) return
    let generation = 0
    const listen = async (mine: number) => {
      let last = ''
      while (mine === generation) {
        const raw = await webview.executeJavaScript?.(drawingWaitScriptBlock(last))
        if (mine !== generation) return
        const report = parseDrawingReportBlock(raw)
        if (!report || typeof raw !== 'string') return
        last = raw
        lastStep.current = report.now
        told.current?.(report)
        // a page that reports without end is not answered faster than this
        await new Promise(r => setTimeout(r, 100))
      }
    }
    const onReady = () => { generation += 1; listen(generation).catch(() => { /* the page navigated or went away; the next load listens again */ }) }
    webview.addEventListener('dom-ready', onReady)
    return () => { generation = -1; webview.removeEventListener('dom-ready', onReady) }
  }, [speaks, webview])

  useEffect(() => {
    if (!speaks || electron) return
    const onMessage = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return
      const data = e.data as { tag?: unknown; report?: unknown } | null
      if (!data || data.tag !== DRAWING_FRAME_MESSAGE_BLOCK) return
      const report = parseDrawingReportBlock(data.report)
      if (!report) return
      lastStep.current = report.now
      told.current?.(report)
    }
    addEventListener('message', onMessage)
    return () => removeEventListener('message', onMessage)
  }, [speaks, electron])

  // ---- the app asks: a theme from the list, a whole step, and nothing else
  const theme = drawing?.theme, step = drawing?.step
  useEffect(() => {
    if (!speaks) return
    const wanted = { theme, step: step !== lastStep.current ? step : null }
    if (electron) {
      const script = drawingCommandScriptBlock(wanted)
      if (script && webview) webview.executeJavaScript?.(script).catch(() => { /* not loaded yet: it opened at its start step */ })
    } else frame.current?.contentWindow?.postMessage({ tag: DRAWING_FRAME_MESSAGE_BLOCK, theme: wanted.theme, step: wanted.step }, '*')
  }, [speaks, electron, webview, theme, step])

  // a drawing that names a model's weights: the app asks the person, and only after a yes gives the page float tensors
  const weights = useDrawingWeightsBlock({ html: html ?? "", pagePath: path, webview: webview as never, enabled: electron && !!drawing })

  if (electron) {
    if (webviewSrc && weights.asks.length) return (
      <div className={`flex flex-col ${className}`}>
        <DrawingWeightsAskBlock asks={weights.asks} onAnswer={weights.answer} />
        <webview
          key={webviewSrc.split('#')[0]}
          ref={(node: HTMLElement | null) => setWebview(node as LiveHtmlWebviewBlock | null)}
          src={webviewSrc}
          partition={HTML_PAGE_WEBVIEW_PARTITION}
          allowpopups={allowPopups ? true : undefined}
          className="min-h-0 w-full flex-1"
        />
      </div>
    )
    return webviewSrc ? (
      // A separate WebContents with its own session, so the app's CSP and storage are not the page's.
      // Keyed on the address: a change of step or theme does not reload it.
      <webview
        key={webviewSrc.split('#')[0]}
        ref={(node: HTMLElement | null) => setWebview(node as LiveHtmlWebviewBlock | null)}
        src={webviewSrc}
        partition={HTML_PAGE_WEBVIEW_PARTITION}
        allowpopups={allowPopups ? true : undefined}
        className={className}
      />
    ) : <>{waiting}</>
  }
  return frameUrl ? (
    // No allow-same-origin: a blob address carries the app's origin, and with it the page's
    // scripts could read the app's storage, a browser vault's folder handle among it (SECURITY.md).
    <iframe ref={frame} title={title} src={frameUrl + startHash} sandbox="allow-scripts allow-forms allow-popups" className={className} />
  ) : <>{waiting}</>
}
