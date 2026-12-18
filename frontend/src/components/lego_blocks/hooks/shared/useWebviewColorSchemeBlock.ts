import { useEffect, useRef, type RefObject } from 'react'

interface SchemedWebviewBlock extends HTMLElement {
  getWebContentsId?: () => number
  executeJavaScript?: (code: string) => Promise<unknown>
}

// Does the page paint its own ground? One that does neither this nor offer a dark look is meant for white.
const PAINTS_ITS_GROUND = `[document.documentElement, document.body].some(e => { const c = e && getComputedStyle(e); return c && (c.backgroundImage !== 'none' || !/^(transparent|rgba\\(.*, 0\\))$/.test(c.backgroundColor) || /dark/.test(c.colorScheme)) })`

/**
 * Tells the page in a webview to show its dark or light look, for a place whose
 * mode is not the app's (a web card on the home canvas). Changes without a
 * reload. Until the page has been told, the webview stays out of sight, so what
 * shows is the ground behind it and never a white flash.
 */
export function useWebviewColorSchemeBlock({ webviewRef, scheme, instance, url }: {
  webviewRef: RefObject<HTMLElement | null>
  /** Undefined: the page follows the app, as every webview does by itself. */
  scheme: 'dark' | 'light' | undefined
  /** Changes when the webview itself is made anew */
  instance: string
  url: string | null
}): void {
  const schemeRef = useRef(scheme)
  schemeRef.current = scheme
  const pageId = useRef<number | null>(null)
  const own = scheme !== undefined

  useEffect(() => {
    const webview = webviewRef.current as SchemedWebviewBlock | null
    const tell = window.electronAPI?.webviewColorScheme
    if (!own || !webview || !tell) return
    webview.style.opacity = '0'
    webview.style.background = 'transparent'
    const show = () => { webview.style.opacity = '' }
    const onReady = () => {
      try { pageId.current = webview.getWebContentsId?.() ?? null } catch { pageId.current = null }
      const id = pageId.current
      void (id === null ? Promise.resolve(false) : tell(id, schemeRef.current ?? null)).catch(() => false).finally(show)
    }
    // Asked once the page is loaded, since many set their ground late: one that paints none and has no dark look is meant for white
    const onLoaded = () => {
      void webview.executeJavaScript?.(PAINTS_ITS_GROUND).then(paints => { webview.style.background = paints === false ? '#fff' : 'transparent' }).catch(() => undefined)
    }
    webview.addEventListener('dom-ready', onReady)
    webview.addEventListener('did-finish-load', onLoaded)
    webview.addEventListener('did-fail-load', show)
    return () => {
      webview.removeEventListener('dom-ready', onReady)
      webview.removeEventListener('did-finish-load', onLoaded)
      webview.removeEventListener('did-fail-load', show)
      show()
      webview.style.background = ''
      if (pageId.current !== null) void tell(pageId.current, null).catch(() => undefined)
      pageId.current = null
    }
  }, [own, webviewRef, instance, url])

  useEffect(() => {
    if (scheme && pageId.current !== null) void window.electronAPI?.webviewColorScheme?.(pageId.current, scheme).catch(() => undefined)
  }, [scheme])
}
