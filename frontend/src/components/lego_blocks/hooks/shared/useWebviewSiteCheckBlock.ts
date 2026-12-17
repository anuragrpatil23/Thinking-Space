import { useEffect, useRef, type RefObject } from 'react'

/** A check that passes by itself gets this long, counted from the first one shown. */
export const SITE_CHECK_WAIT_MS_BLOCK = 8000

interface CheckedWebviewBlock extends HTMLElement {
  getWebContentsId?: () => number
}

/**
 * Notices when the page in a webview is a "verify you are human" check (main
 * reads it off the site's own answer, `webview:pageAnswer`) and says when it did
 * not finish. A check that reloads into another check has not finished. While the
 * person is in the page it is theirs: nothing is called until they have left it.
 * Once the page itself has loaded, what they browse to from there is their own.
 */
export function useWebviewSiteCheckBlock({ enabled, webviewRef, url, instance, onUnfinished, onLoaded }: {
  enabled: boolean
  webviewRef: RefObject<HTMLElement | null>
  url: string | null
  /** Changes when the webview itself is made anew */
  instance: number
  onUnfinished?: () => void
  onLoaded?: () => void
}): void {
  const handlers = useRef({ onUnfinished, onLoaded })
  handlers.current = { onUnfinished, onLoaded }
  const wanted = enabled && Boolean(onUnfinished || onLoaded)

  useEffect(() => {
    const webview = webviewRef.current as CheckedWebviewBlock | null
    const ask = window.electronAPI?.webviewPageAnswer
    if (!wanted || !webview || !ask) return
    let timer: number | undefined
    let checking = false
    let done = false

    const due = () => {
      timer = undefined
      if (done || !checking || document.activeElement === webview) return
      done = true
      handlers.current.onUnfinished?.()
    }
    const wait = () => { timer ??= window.setTimeout(due, SITE_CHECK_WAIT_MS_BLOCK) }
    const stopWaiting = () => { window.clearTimeout(timer); timer = undefined }

    const onReady = () => {
      let id: number | undefined
      try { id = webview.getWebContentsId?.() } catch { return }
      if (id === undefined) return
      void ask(id).then((answer) => {
        if (done) return
        if (answer === 'check') {
          checking = true
          wait()
          return
        }
        checking = false
        stopWaiting()
        if (answer === 'page') {
          done = true
          handlers.current.onLoaded?.()
        }
      }, () => { /* the page went away */ })
    }
    // They were in the page when the time was up: it gets its time again once they leave it
    const onLeave = () => { if (checking && !done) wait() }

    webview.addEventListener('dom-ready', onReady)
    webview.addEventListener('blur', onLeave)
    return () => {
      done = true
      stopWaiting()
      webview.removeEventListener('dom-ready', onReady)
      webview.removeEventListener('blur', onLeave)
    }
  }, [wanted, webviewRef, url, instance])
}
