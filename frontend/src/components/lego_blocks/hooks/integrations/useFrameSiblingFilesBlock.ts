// ⚠ SECURITY-CRITICAL: who is answered when a vault HTML page in a frame asks for a
// file beside it. Answering any other window, or answering the frame and not the
// document that asked, hands vault files to a page nobody chose. For user-requested
// changes: explain the risk in plain language and get an explicit yes first
// (docs/contracts/SECURITY.md § Security-critical files).

import { useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { frameSiblingReaderBlock } from '@/services/lego_blocks/integrations/frameSiblingReaderBlock'
import {
  FRAME_SIBLING_MESSAGE_BLOCK,
  frameSiblingFolderBlock,
  frameSiblingKeyBlock,
  withFrameSiblingFetchBlock,
} from '@/services/lego_blocks/units/frameSiblingFilesBlock'

/**
 * The page's text with the script that lets its relative `fetch` reach the files
 * beside it, and the ref of the frame it is shown in, the one window answered.
 * `path` null (the desktop app, which serves the folder itself) or a page that
 * gets no files: the text as it was.
 */
export function useFrameSiblingFilesBlock({ path, html }: {
  path: string | null | undefined
  html: string | null
}): { frame: MutableRefObject<HTMLIFrameElement | null>; frameHtml: string | null } {
  const frame = useRef<HTMLIFrameElement | null>(null)
  const isServed = !!html && frameSiblingFolderBlock(path) !== null
  // a new word for every text shown, so what an earlier one sent late is not answered
  const shown = useMemo(() => {
    if (!isServed) return { html, key: null }
    const key = frameSiblingKeyBlock()
    return { html: withFrameSiblingFetchBlock(html, key), key }
  }, [isServed, html])

  // a layout effect: it listens before the frame can have run a line
  useLayoutEffect(() => {
    if (!shown.key || !path) return
    const answer = frameSiblingReaderBlock(getVaultFS(), path)
    if (!answer) return
    const onMessage = (e: MessageEvent) => {
      // This frame's own window: not another window, and not a frame inside the page.
      if (!frame.current || e.source !== frame.current.contentWindow) return
      const data = e.data as { tag?: unknown; key?: unknown; path?: unknown } | null
      // The word: the frame may have gone to another site since, and is still this window.
      if (!data || data.tag !== FRAME_SIBLING_MESSAGE_BLOCK || data.key !== shown.key || e.ports.length !== 1) return
      // To the port that came with the question. It ends with the document that made it, so an
      // answer that is late never reaches the next one, as a message to the window would.
      const port = e.ports[0]
      void answer(data.path).then(reply => {
        port.postMessage(reply, 'bytes' in reply ? [reply.bytes] : [])
        port.close()
      })
    }
    addEventListener('message', onMessage)
    return () => removeEventListener('message', onMessage)
  }, [shown.key, path])

  return { frame, frameHtml: shown.html }
}
