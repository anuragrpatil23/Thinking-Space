import { useEffect } from 'react'

/** What the shell sets on the page around it: no pinch zoom on an iPhone, and a see-through page in the desktop window. */
export function useShellDocumentBlock({ iPhoneHandsetMode, isElectronDesktopSurface }: { iPhoneHandsetMode: boolean; isElectronDesktopSurface: boolean }) {
  useEffect(() => {
    if (typeof document === 'undefined') return
    const viewportMeta = document.querySelector('meta[name="viewport"]')
    if (!(viewportMeta instanceof HTMLMetaElement)) return
    const defaultViewport = 'width=device-width, initial-scale=1.0, viewport-fit=cover'
    // Sheets portal to <body>, outside the shell, so the phone flag rides <html> too
    document.documentElement.setAttribute('data-ltm-ios-phone', iPhoneHandsetMode ? 'true' : 'false')
    if (!iPhoneHandsetMode) {
      viewportMeta.setAttribute('content', defaultViewport)
      return
    }
    viewportMeta.setAttribute(
      'content',
      'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover',
    )
    return () => {
      viewportMeta.setAttribute('content', defaultViewport)
    }
  }, [iPhoneHandsetMode])

  useEffect(() => {
    if (typeof document === 'undefined') return
    if (!isElectronDesktopSurface) return

    const htmlElement = document.documentElement
    const bodyElement = document.body
    const rootElement = document.getElementById('root')
    const previousHtmlBackground = htmlElement.style.backgroundColor
    const previousBodyBackground = bodyElement.style.backgroundColor
    const previousRootBackground = rootElement?.style.backgroundColor ?? ''

    htmlElement.style.backgroundColor = 'transparent'
    bodyElement.style.backgroundColor = 'transparent'
    if (rootElement) rootElement.style.backgroundColor = 'transparent'

    return () => {
      htmlElement.style.backgroundColor = previousHtmlBackground
      bodyElement.style.backgroundColor = previousBodyBackground
      if (rootElement) rootElement.style.backgroundColor = previousRootBackground
    }
  }, [isElectronDesktopSurface])
}
