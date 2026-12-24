// @vitest-environment jsdom
// A web page as a document: on the desktop (Electron's <webview>), on iPhone and iPad (a native page laid
// over it) and in the browser (an iframe). The guest page is a stand-in; what is asked of it is what counts.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ isWindowActive: true, isInFront: true, isPhone: false, log: [] as string[], fail: (_message: string) => {} }))
const say = vi.hoisted(() => (name: string) => (...args: unknown[]) => { env.log.push([name, ...args.filter(arg => typeof arg === 'string')].join(' ')); return Promise.resolve(true) })
vi.mock('@/components/lego_blocks/hooks/shared/useWindowActivityBlock', () => ({ useWindowActivityBlock: () => env.isWindowActive }))
vi.mock('@/components/lego_blocks/hooks/shared/useRouteActivityBlock', () => ({ useRouteActivityBlock: () => env.isInFront }))
vi.mock('@/components/lego_blocks/units/UIThemeBlock', () => ({ useUIThemeBlock: () => ({ resolvedColorMode: 'dark' }) }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), isCapacitorNative: () => env.isPhone }))
vi.mock('@/services/orchestrators/urlShortcutOrch', () => ({
  readUrlShortcutOrch: async (path: string) => { if (path.includes('gone')) throw new Error('No such file'); return { url: 'https://b.example/from-file' } },
}))
vi.mock('@/services/lego_blocks/units/openOutsideBlock', () => ({ openOutsideBlock: (url: string) => env.log.push(`outside ${url}`) }))
vi.mock('@/services/lego_blocks/units/clipboardBlock', () => ({ copyTextToClipboardBlock: async (text: string) => { env.log.push(`copy ${text}`) } }))
vi.mock('@/services/lego_blocks/units/inlineWebViewBlock', () => ({
  openInlineWebViewBlock: say('open'), closeInlineWebViewBlock: say('close'), suspendInlineWebViewBlock: say('suspend'),
  resumeInlineWebViewBlock: say('resume'), updateInlineWebViewFrameBlock: say('frame'), setInlineWebViewThemeBlock: say('theme'),
  addInlineWebViewLoadFailedListenerBlock: async (handler: (message: string) => void) => { env.fail = handler; return { remove: async () => {} } },
}))

import UrlDocumentBlock from '@/components/lego_blocks/integrations/UrlDocumentBlock'
import { openOverlayBlock } from '@/services/lego_blocks/units/overlayStackBlock'
import { SWIPE_NAVIGATE_EVENT_BLOCK } from '@/components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'

const A = 'https://a.example/one'
const guest = () => document.querySelector('webview') as (HTMLElement & Record<string, unknown>) | null
/** The guest page has gone to `url`, and says whether it can go back. */
function goes(url: string, canGoBack: boolean) {
  const page = guest()!
  Object.assign(page, {
    getURL: () => url, canGoBack: () => canGoBack, canGoForward: () => false, checkVisibility: () => true,
    goBack: () => env.log.push('back'), reload: () => env.log.push('reload'),
    executeJavaScript: async (script: string) => { if (script.includes('scrollBy')) env.log.push(script) },
  })
  act(() => { page.dispatchEvent(new Event('did-navigate')) })
}
const swipe = (direction: string) => !window.dispatchEvent(new CustomEvent(SWIPE_NAVIGATE_EVENT_BLOCK, { detail: { direction }, cancelable: true }))
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  Object.assign(env, { isWindowActive: true, isInFront: true, isPhone: false, log: [] })
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  ;(window as { electronAPI?: unknown }).electronAPI = { isElectron: true }
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); delete (window as { electronAPI?: unknown }).electronAPI })

describe('on the desktop', () => {
  it('sets the address once, and says where the page has gone', () => {
    const { rerender } = render(<UrlDocumentBlock url={A} />)
    const first = guest()
    expect(first!.getAttribute('src')).toBe(A)
    expect(button('Go back').disabled).toBe(true)
    goes('https://a.example/two', true)
    expect(screen.getByText('https://a.example/two')).toBeTruthy()
    fireEvent.click(button('Go back'))
    fireEvent.click(button('Reload'))
    fireEvent.click(button('Open in external browser'))
    expect(env.log).toEqual(['back', 'reload', 'outside https://a.example/two'])
    rerender(<UrlDocumentBlock url="https://c.example/" />)
    expect(guest()).toBe(first)
    expect(first!.getAttribute('src')).toBe('https://c.example/')
    expect(button('Go back').disabled).toBe(true)
    expect(screen.getByText('https://c.example/')).toBeTruthy()
  })

  it('makes the page anew when it cannot be reloaded', () => {
    render(<UrlDocumentBlock url={A} />)
    goes(A, true)
    const first = guest()!
    first.reload = () => { throw new Error('must be attached and dom-ready') }
    fireEvent.click(button('Reload'))
    expect(guest()).not.toBe(first)
    expect(guest()!.getAttribute('src')).toBe(A)
    expect(button('Go back').disabled).toBe(true)
  })

  it('lets the page go after three hours unseen, and loads it again when asked', () => {
    const { rerender } = render(<UrlDocumentBlock url={A} />)
    env.isWindowActive = false
    rerender(<UrlDocumentBlock url={A} className="x" />)
    act(() => { vi.advanceTimersByTime(3 * 60 * 60 * 1000 - 1) })
    expect(guest()).toBeTruthy()
    act(() => { vi.advanceTimersByTime(1) })
    expect(guest()).toBeNull()
    fireEvent.click(button('Load it again'))
    expect(guest()!.getAttribute('src')).toBe(A)
    goes('https://a.example/two', true)
    expect(screen.getByText('https://a.example/two')).toBeTruthy()
  })

  it('loads by itself when the person comes back after three hours, or first looks at a page opened behind', () => {
    env.isWindowActive = false
    const { rerender } = render(<UrlDocumentBlock url={A} />)
    expect(guest()).toBeNull()
    for (const className of ['x', 'y']) {
      env.isWindowActive = true
      rerender(<UrlDocumentBlock url={A} className={className} />)
      expect(guest()!.getAttribute('src')).toBe(A)
      env.isWindowActive = false
      rerender(<UrlDocumentBlock url={A} className={`${className}-away`} />)
      act(() => { vi.advanceTimersByTime(3 * 60 * 60 * 1000) })
      expect(guest()).toBeNull()
    }
  })

  it('says so when a page made anew does not come either', () => {
    render(<UrlDocumentBlock url={A} />)
    goes(A, true)
    guest()!.reload = () => { throw new Error('must be attached and dom-ready') }
    fireEvent.click(button('Reload'))
    act(() => { guest()!.dispatchEvent(Object.assign(new Event('did-fail-load'), { errorCode: -105, errorDescription: 'ERR_NAME_NOT_RESOLVED', isMainFrame: true })) })
    expect(screen.getByText('This page could not be loaded')).toBeTruthy()
  })

  it('takes a swipe back only when the page can go back', () => {
    render(<UrlDocumentBlock url={A} />)
    goes(A, false)
    expect(swipe('back')).toBe(false)
    goes(A, true)
    expect(swipe('back')).toBe(true)
    expect(swipe('forward')).toBe(false)
    expect(env.log).toEqual(['back'])
  })

  it('gives a scroller and the page to whoever stands around it, and takes them back', () => {
    const scrollerRef = { current: null as ((px: number) => void) | null }
    const onPage = vi.fn()
    const { unmount } = render(<UrlDocumentBlock url={A} scrollerRef={scrollerRef} onPage={onPage} />)
    goes('https://a.example/two', true)
    scrollerRef.current!(40)
    expect(env.log).toEqual(["window.scrollBy({ top: 40, behavior: 'instant' })"])
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull()
    expect(onPage).toHaveBeenLastCalledWith({ url: 'https://a.example/two', onBack: expect.any(Function), onReload: expect.any(Function) })
    unmount()
    expect(onPage).toHaveBeenLastCalledWith(null)
    expect(scrollerRef.current).toBeNull()
  })
})

describe('the address', () => {
  it('is read from the file, and a file or an address that cannot be opened is said', async () => {
    const { rerender } = render(<UrlDocumentBlock path="links/a.url" />)
    await act(async () => {})
    expect(guest()!.getAttribute('src')).toBe('https://b.example/from-file')
    rerender(<UrlDocumentBlock path="links/gone.url" />)
    await act(async () => {})
    expect(screen.getByText(/No such file/)).toBeTruthy()
    rerender(<UrlDocumentBlock url="file:///etc/hosts" />)
    expect(guest()).toBeNull()
    expect(screen.getByText(/It has to begin with https/)).toBeTruthy()
  })

  it('is copied as it is now, and the button says so for a moment', async () => {
    render(<UrlDocumentBlock url={A} onClose={() => env.log.push('closed')} showCloseButton />)
    fireEvent.click(button('Copy link'))
    await act(async () => {})
    expect(env.log).toEqual([`copy ${A}`])
    expect(document.body.innerHTML).toContain('Copied')
    act(() => { vi.advanceTimersByTime(1500) })
    expect(document.body.innerHTML).not.toContain('Copied')
    fireEvent.click(button('Close'))
    expect(env.log[env.log.length - 1]).toBe('closed')
  })
})

describe('elsewhere', () => {
  it('lays a native page over it on the phone, puts it away while hidden, and closes it at the end', () => {
    delete (window as { electronAPI?: unknown }).electronAPI
    env.isPhone = true
    const { rerender, unmount } = render(<UrlDocumentBlock url={A} />)
    expect(guest()).toBeNull()
    rerender(<UrlDocumentBlock url={A} pageColorScheme="light" />)
    rerender(<UrlDocumentBlock url={A} pageColorScheme="light" suspended />)
    rerender(<UrlDocumentBlock url={A} pageColorScheme="light" />)
    unmount()
    expect(env.log).toEqual([`open ${A} dark`, 'theme dark', 'theme light', 'close', `open ${A} light`, 'theme light', 'close'])
  })

  it('leaves the phone when another place comes to the front, and is there again on the way back', () => {
    delete (window as { electronAPI?: unknown }).electronAPI
    env.isPhone = true
    const { rerender } = render(<UrlDocumentBlock url={A} />)
    env.log = []
    env.isInFront = false
    rerender(<UrlDocumentBlock url={A} className="x" />)
    expect(env.log).toEqual(['close'])
    env.isInFront = true
    rerender(<UrlDocumentBlock url={A} />)
    expect(env.log[1]).toBe(`open ${A} dark`)
  })

  it('goes out of the way of a sheet, and of a menu that lies over it, and comes back as it was', () => {
    delete (window as { electronAPI?: unknown }).electronAPI
    env.isPhone = true
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => { run(); return 0 })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 400, 700))
    render(<UrlDocumentBlock url={A} />)
    env.log = []
    const over = (modal: boolean, box: DOMRect) => {
      const scope = document.createElement('div')
      scope.getBoundingClientRect = () => box
      let close = () => {}
      act(() => { close = openOverlayBlock({ scope: () => scope, layer: 100, modal, onEscape: () => {} }) })
      act(() => close())
    }
    over(true, new DOMRect(0, 0, 400, 800))
    expect(env.log).toEqual(['suspend', 'resume'])
    over(false, new DOMRect(200, 60, 180, 300))
    expect(env.log).toEqual(['suspend', 'resume', 'suspend', 'resume'])
    over(false, new DOMRect(200, 0, 180, 90))
    expect(env.log).toHaveLength(4)
    vi.restoreAllMocks()
  })

  it('says on the phone that a page did not come, and asks for it again', () => {
    delete (window as { electronAPI?: unknown }).electronAPI
    env.isPhone = true
    render(<UrlDocumentBlock url={A} />)
    act(() => env.fail('A server with the specified hostname could not be found.'))
    expect(screen.getByText(/could not be found/)).toBeTruthy()
    fireEvent.click(button('Open in Safari'))
    env.log.push('again')
    fireEvent.click(button('Try again'))
    expect(screen.queryByText(/could not be found/)).toBeNull()
    expect(env.log.filter(line => !line.startsWith('theme'))).toEqual([`open ${A} dark`, `outside ${A}`, 'again', 'close', `open ${A} dark`])
  })

  it('is an iframe in the browser, made anew by Reload', () => {
    delete (window as { electronAPI?: unknown }).electronAPI
    render(<UrlDocumentBlock url={A} />)
    const frame = document.querySelector('iframe')!
    expect(frame.getAttribute('src')).toBe(A)
    expect(screen.queryByRole('button', { name: 'Go back' })).toBeNull()
    fireEvent.click(button('Reload'))
    expect(document.querySelector('iframe')).not.toBe(frame)
  })
})

describe('a page that does not come', () => {
  it('is said in plain words on the desktop, with two ways out', () => {
    render(<UrlDocumentBlock url={A} />)
    act(() => { guest()!.dispatchEvent(Object.assign(new Event('did-fail-load'), { errorCode: -105, errorDescription: 'ERR_NAME_NOT_RESOLVED', isMainFrame: true })) })
    expect(screen.getByText('This page could not be loaded')).toBeTruthy()
    expect(screen.queryByText(/ERR_/)).toBeNull()
    expect(button('Try again')).toBeTruthy()
    fireEvent.click(button('Open in browser'))
    expect(env.log).toContain(`outside ${A}`)
  })

  it('and in the browser, when there is no connection', () => {
    delete (window as { electronAPI?: unknown }).electronAPI
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    render(<UrlDocumentBlock url={A} />)
    expect(screen.getByText('There is no internet connection.')).toBeTruthy()
    online.mockReturnValue(true)
    fireEvent.click(button('Try again'))
    expect(screen.queryByText('This page could not be loaded')).toBeNull()
    online.mockRestore()
  })
})
