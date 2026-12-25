import { webviewWaitBlock } from '@/services/lego_blocks/units/webviewWaitBlock'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import { useFrameSiblingFilesBlock } from '@/components/lego_blocks/hooks/integrations/useFrameSiblingFilesBlock'
import { usePageTopicRequestBlock } from '@/components/lego_blocks/hooks/integrations/usePageTopicRequestBlock'
import DrawingWeightsAskBlock from '@/components/lego_blocks/units/DrawingWeightsAskBlock'
import { DrawingDetailsPaneBlock } from '@/components/lego_blocks/units/DrawingDetailsPaneBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { PanelRight } from 'lucide-react'

// A vault HTML page, running. The one way the app shows one: the file viewer
// (HtmlDocumentBlock) and a personal tab's live page both use it.
//
// In the desktop app it loads in a <webview> from its own served folder, or
// from a data: address when it has none (a linked page). Elsewhere it runs in a
// sandboxed frame with no allow-same-origin, and its relative `fetch` is answered
// by message (useFrameSiblingFilesBlock). The rules are in SECURITY.md.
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
  /** Given, the page may ask for a topic by name (`parent.postMessage({ open: '<name>' }, '*')`). The name is only a name: check it against what you know. */
  onOpenTopic?: (name: string) => void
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

/** The page's address in its own served folder. undefined = still asking main; null = none, so the page runs alone. */
function useServedPageUrlBlock(electron: boolean, path?: string): string | null | undefined {
  const [pageUrl, setPageUrl] = useState<string | null | undefined>(electron ? undefined : null)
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
  return pageUrl
}

export default function LiveHtmlPageBlock({ html, path, title, drawing, onOpenTopic, onWebview, allowPopups, className = 'h-full w-full', waiting = null }: LiveHtmlPagePropsBlock) {
  const electron = isElectron()
  const pageUrl = useServedPageUrlBlock(electron, path)
  const speaks = !!drawing && !!html && pageSpeaksDrawingBlock(html)
  // The page opens at the step and theme it was asked for; later changes go through the handshake, without a reload.
  const start = useRef({ step: drawing?.step, theme: drawing?.theme })
  const startHash = speaks ? drawingStartHashBlock(start.current) : ''

  const dataUrl = useMemo(() => (electron && pageUrl === null && html ? encodeHtmlAsDataUrl(html) + startHash : null), [electron, pageUrl, html, startHash])
  const webviewSrc = pageUrl ? pageUrl + startHash : dataUrl
  const { frame, frameHtml } = useFrameSiblingFilesBlock({ path: electron ? null : path, html })
  const frameUrl = useMemo(() => (!electron && frameHtml ? URL.createObjectURL(new Blob([speaks ? withDrawingFrameBridgeBlock(frameHtml) : frameHtml], { type: 'text/html;charset=utf-8' })) : null), [electron, frameHtml, speaks])
  useEffect(() => () => { if (frameUrl) URL.revokeObjectURL(frameUrl) }, [frameUrl])

  const [webview, setWebview] = useState<LiveHtmlWebviewBlock | null>(null)
  const told = useRef(drawing?.onMoment)
  told.current = drawing?.onMoment
  const lastStep = useRef<number | null | undefined>(start.current.step)

  useEffect(() => { onWebview?.(webview) }, [webview, onWebview])
  usePageTopicRequestBlock({ webview, frame, address: webviewSrc ? webviewSrc.split('#')[0] : null, onOpenTopic })

  // ---- the page's details, in the app's side panel (desktop): what it reported last, and what is in focus
  const [seen, setSeen] = useState<DrawingMomentReportBlock | null>(null)
  const [paneOpen, setPaneOpen] = useState(false), [thing, setThing] = useState('')
  const ask = useCallback((o: { step?: number; host?: boolean; point?: string }) => {
    const script = drawingCommandScriptBlock(o)
    if (!script || !webview || !guestReady.current) return
    try { webview.executeJavaScript?.(script).catch(() => undefined) } catch { /* not ready: nothing to ask yet */ }
  }, [webview])

  // ---- the page tells: in the webview by a script that waits on the page's own events; in a frame by a message
  useEffect(() => {
    if (!speaks || !webview) return
    let generation = 0
    const wait = webviewWaitBlock(webview)
    const listen = async (mine: number) => {
      let last = '', hosted = false, lastShown = '', lastNow = -1
      setSeen(null)
      while (mine === generation) {
        const raw = await wait.ask(drawingWaitScriptBlock(last))
        if (mine !== generation) return
        const report = parseDrawingReportBlock(raw)
        if (!report || typeof raw !== 'string') return
        last = raw
        lastStep.current = report.now
        told.current?.(report)
        setSeen(report)
        // the app shows the details, so the page need not draw its own panel
        if (report.details && !hosted) { hosted = true; ask({ host: true }) }
        // a thing tapped in the drawing opens the panel on it; moving to another step puts the step in focus
        if (report.shown && report.shown !== lastShown) { setThing(report.shown); setPaneOpen(true) }
        else if (report.now !== lastNow) setThing('')
        lastShown = report.shown ?? ''; lastNow = report.now
        // a page that reports without end is not answered faster than this
        await new Promise(r => setTimeout(r, 100))
      }
    }
    const onReady = () => { generation += 1; listen(generation).catch(() => { /* the page navigated or went away; the next load listens again */ }) }
    webview.addEventListener('dom-ready', onReady)
    return () => { generation = -1; wait.stop(); webview.removeEventListener('dom-ready', onReady) }
  }, [speaks, webview, ask])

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
  }, [speaks, electron, frame])

  // ---- the app asks: a theme from the list, a whole step, and nothing else
  const theme = drawing?.theme, step = drawing?.step
  const wantedRef = useRef({ theme, step })
  wantedRef.current = { theme, step }
  // A webview throws (it does not reject) when called before its first dom-ready, and a throw
  // inside an effect takes the whole app down. So: call it only after dom-ready, and a theme
  // or step asked for before then is sent at dom-ready instead of being dropped.
  const guestReady = useRef(false), missed = useRef(false)
  const sendToGuest = useCallback((target: LiveHtmlWebviewBlock) => {
    const { theme: t, step: s } = wantedRef.current
    const script = drawingCommandScriptBlock({ theme: t, step: s !== lastStep.current ? s : null })
    if (!script) return
    if (!guestReady.current) { missed.current = true; return }
    try { target.executeJavaScript?.(script).catch(() => undefined) } catch { missed.current = true }
  }, [])
  useEffect(() => {
    if (!speaks || !electron || !webview) return
    guestReady.current = false; missed.current = false
    const onReady = () => { guestReady.current = true; if (missed.current) { missed.current = false; sendToGuest(webview) } }
    webview.addEventListener('dom-ready', onReady)
    return () => { guestReady.current = false; webview.removeEventListener('dom-ready', onReady) }
  }, [speaks, electron, webview, sendToGuest])
  useEffect(() => {
    if (!speaks) return
    if (electron) { if (webview) sendToGuest(webview) }
    else frame.current?.contentWindow?.postMessage({ tag: DRAWING_FRAME_MESSAGE_BLOCK, theme, step: step !== lastStep.current ? step : null }, '*')
  }, [speaks, electron, webview, theme, step, sendToGuest, frame])

  // a drawing that names a model's weights: the app asks the person, and only after a yes gives the page float tensors
  const weights = useDrawingWeightsBlock({ html: html ?? "", pagePath: path, address: webviewSrc ? webviewSrc.split("#")[0] : null, webview: webview as never, enabled: electron && !!drawing })

  if (electron) {
    // One tree whether or not the app is asking, so the ask bar coming or going never reloads the page.
    // A separate WebContents with its own session, so the app's CSP and storage are not the page's.
    // Keyed on the address: a change of step or theme does not reload it.
    return webviewSrc ? (
      <div className={`flex flex-col ${className ?? ''}`}>
        {weights.asks.length > 0 && <DrawingWeightsAskBlock asks={weights.asks} onAnswer={weights.answer} />}
        <div className="relative flex min-h-0 flex-1">
          <webview
            key={webviewSrc.split('#')[0]}
            ref={(node: HTMLElement | null) => setWebview(node as LiveHtmlWebviewBlock | null)}
            src={webviewSrc}
            partition={HTML_PAGE_WEBVIEW_PARTITION}
            allowpopups={allowPopups ? true : undefined}
            className="h-full min-w-0 flex-1"
          />
          {seen?.details && !paneOpen && (
            <div className="absolute right-3 top-3"><IconButtonBlock icon={PanelRight} label="Details" onClick={() => setPaneOpen(true)} className="bg-card shadow-sm" /></div>
          )}
          {seen?.details && paneOpen && (
            <DrawingDetailsPaneBlock
              details={seen.details}
              moments={seen.moments}
              now={seen.now}
              thing={thing}
              onStep={(n) => { setThing(''); ask({ step: n }) }}
              onThing={(id) => { setThing(id); if (id) ask({ point: id }) }}
              onPoint={(id) => ask({ point: id })}
              onClose={() => setPaneOpen(false)}
            />
          )}
        </div>
      </div>
    ) : <>{waiting}</>
  }
  return frameUrl ? (
    // No allow-same-origin: a blob address carries the app's origin, and with it the page's
    // scripts could read the app's storage, a browser vault's folder handle among it (SECURITY.md).
    <iframe ref={frame} title={title} src={frameUrl + startHash} sandbox="allow-scripts allow-forms allow-popups" className={className} />
  ) : <>{waiting}</>
}
