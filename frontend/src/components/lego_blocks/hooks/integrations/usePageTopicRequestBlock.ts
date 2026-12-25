import { webviewWaitBlock } from '@/services/lego_blocks/units/webviewWaitBlock'
import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { PAGE_TOPIC_WAIT_SCRIPT_BLOCK, parsePageTopicReplyBlock, parsePageTopicRequestBlock } from '@/services/lego_blocks/units/pageTopicRequestBlock'

// Hears a live page ask for a topic (pageTopicRequestBlock) and passes the name
// on. It listens only when the page's owner gave `onOpenTopic`, only to the
// page's own frame, and only while the reader is in that page: clicking a link
// in a page gives its frame the focus, so a page cannot move the reader by itself.

interface GuestBlock extends HTMLElement {
  executeJavaScript?: (code: string) => Promise<unknown>
  getURL?: () => string
}

/** One request is passed on at most this often. */
const PAUSE_MS = 500

export function usePageTopicRequestBlock({ webview, frame, address, onOpenTopic }: {
  /** The desktop app's page, once it exists. */
  webview: GuestBlock | null
  /** The web app's page. */
  frame: RefObject<HTMLIFrameElement | null>
  /** The page's own address without its fragment: a webview that has gone anywhere else is not heard. */
  address: string | null
  onOpenTopic?: (name: string) => void
}) {
  const open = useRef(onOpenTopic), last = useRef(-Infinity)
  open.current = onOpenTopic
  const listening = !!onOpenTopic

  const pass = useCallback((name: string | null, from: HTMLElement | null) => {
    if (!name || !from || document.activeElement !== from) return
    if (performance.now() - last.current < PAUSE_MS) return
    last.current = performance.now()
    open.current?.(name)
  }, [])

  useEffect(() => {
    if (!listening || !webview) return
    let load = 0
    const wait = webviewWaitBlock(webview)
    const listen = async (mine: number) => {
      while (mine === load) {
        const raw = await wait.ask(PAGE_TOPIC_WAIT_SCRIPT_BLOCK)
        if (mine !== load || raw === undefined) return
        if (address && webview.getURL?.().split('#')[0] === address) pass(parsePageTopicReplyBlock(raw), webview)
        // a page that asks without end is not answered faster than this
        await new Promise(r => setTimeout(r, PAUSE_MS))
      }
    }
    const onReady = () => { load += 1; listen(load).catch(() => { /* the page went away; the next load listens again */ }) }
    webview.addEventListener('dom-ready', onReady)
    return () => { load = -1; wait.stop(); webview.removeEventListener('dom-ready', onReady) }
  }, [listening, webview, address, pass])

  useEffect(() => {
    if (!listening || webview) return
    const onMessage = (e: MessageEvent) => {
      if (frame.current && e.source === frame.current.contentWindow) pass(parsePageTopicRequestBlock(e.data), frame.current)
    }
    addEventListener('message', onMessage)
    return () => removeEventListener('message', onMessage)
  }, [listening, webview, frame, pass])
}
