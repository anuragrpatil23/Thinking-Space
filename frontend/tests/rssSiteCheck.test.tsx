// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { SITE_CHECK_KEPT_MS_BLOCK, rememberSiteCheckBlock, siteAsksForCheckBlock, siteOfUrlBlock } from '@/services/lego_blocks/units/siteCheckMemoryBlock'
import { SITE_CHECK_WAIT_MS_BLOCK } from '@/components/lego_blocks/hooks/shared/useWebviewSiteCheckBlock'
import { pageAnswerBlock } from '../electron/src/lego_blocks/pageAnswerBlock'

// A story whose page is a "verify you are human" check is shown as text. The
// site is made up; it answers with the header a real one sends.

const keptText = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('@/services/orchestrators/rssFeedOrch', () => ({
  markRssItemViewedOrch: async () => {}, moveRssArticleToVaultOrch: async () => '', updateRssItemMetaOrch: async () => {}, setRssItemFullTextOrch: keptText,
}))
vi.mock('@/services/lego_blocks/units/articleExtractBlock', () => ({ extractArticleTextBlock: async (html: string) => html || null }))
const { default: RssArticleViewBlock } = await import('@/components/lego_blocks/integrations/RssArticleViewBlock')

const SITE = 'https://news.check.example'
const LONG = 'The whole story, sentence after sentence. '.repeat(40)
const item = (id: string, over: Partial<RssFeedItemBlock> = {}): RssFeedItemBlock => ({
  id, feedId: 'made-up', title: `Story ${id}`, link: `${SITE}/${id}`, description: LONG, pubDate: '2026-12-17T12:00:00', imageUrl: null,
  read: true, viewedAt: null, dismissedAt: null, tags: [], keep: false, important: false, ...over,
})

let headers: Record<string, string[]>
let status: number
const fetchText = vi.fn()
const openExternal = vi.fn()
const update = vi.fn()

const CHECK = { 'CF-Mitigated': ['challenge'] }
const page = () => document.querySelector('webview') as (HTMLElement & { getWebContentsId?: () => number }) | null
const line = () => screen.queryByText(/asked for a check that does not finish here|asks for a check that only finishes in your browser/)
/** The story stands as text, with nothing said about its page: the bar has the ways to it. */
const asText = () => document.querySelector('article') !== null && page() === null && line() === null && screen.queryByRole('button', { name: 'More for this article' }) !== null

/** Opens the "…" over the story and says what is in it. */
const more = () => {
  fireEvent.click(screen.getByRole('button', { name: 'More for this article' }))
  return [...document.querySelectorAll('.context-menu-item')].map(row => row.textContent)
}

/** The site answers the page now open, the way Electron tells it. */
async function answer(next: Record<string, string[]>, code = 403) {
  headers = next; status = code
  const webview = page()!
  webview.getWebContentsId = () => 7
  await act(async () => { webview.dispatchEvent(new Event('dom-ready')) })
}
const pass = (ms: number) => act(async () => { vi.advanceTimersByTime(ms) })
const story = (of: RssFeedItemBlock) => <RssArticleViewBlock item={of} onClose={() => {}} onItemUpdate={update} onMoved={() => {}} appearance="reading" />
const show = (of: RssFeedItemBlock) => render(story(of), { wrapper: MemoryRouter })

beforeEach(() => {
  vi.useFakeTimers()
  Element.prototype.scrollTo = () => {}
  document.hasFocus = () => true
  for (const fn of [fetchText, openExternal, update, keptText]) fn.mockReset()
  fetchText.mockResolvedValue({ status: 403, body: '' })
  localStorage.clear()
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  Object.assign(window, { electronAPI: { isElectron: true, fetchText, openExternal, webviewPageAnswer: async () => pageAnswerBlock(status, headers) } })
})
afterEach(() => { cleanup(); vi.useRealTimers(); delete (window as { electronAPI?: unknown }).electronAPI })

describe('what the site answered', () => {
  it('is a check only when the site says so itself', () => {
    expect(pageAnswerBlock(403, { 'cf-mitigated': ['challenge'] })).toBe('check')
    expect(pageAnswerBlock(200, { 'CF-Mitigated': 'Challenge' })).toBe('check')
    expect(pageAnswerBlock(403, { server: ['cloudflare'] })).toBe('error')
    expect(pageAnswerBlock(200, {})).toBe('page')
    expect(pageAnswerBlock(503, undefined)).toBe('error')
  })
})

describe('one site, however its address starts', () => {
  it('is told by its name', () => {
    expect(siteOfUrlBlock('https://tech.slashdot.org/story/1')).toBe('slashdot.org')
    expect(siteOfUrlBlock('https://www.bbc.co.uk/news')).toBe('bbc.co.uk')
    expect(siteOfUrlBlock('file:///etc/hosts')).toBeNull()
    expect(siteOfUrlBlock('not a link')).toBeNull()
    rememberSiteCheckBlock('https://tech.check.example/a')
    expect(siteAsksForCheckBlock('https://check.example/b')).toBe(true)
    expect(siteAsksForCheckBlock('https://uncheck.example/b')).toBe(false)
  })
})

describe('a story whose page is a check', () => {
  it('becomes the feed\'s text after a few seconds, and the site\'s next story is text at once', async () => {
    const view = show(item('a'))
    await answer(CHECK)
    await pass(SITE_CHECK_WAIT_MS_BLOCK - 100)
    expect(line()).toBeNull()
    await pass(200)
    expect(asText()).toBe(true)
    expect(document.querySelector('article')!.textContent).toContain('sentence after sentence')
    // The feed's own text is neither fetched again nor marked as a page's article
    expect(fetchText).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()

    view.rerender(story(item('b')))
    expect(asText()).toBe(true)
  })

  it('is left to finish when it passes by itself', async () => {
    show(item('a'))
    await answer(CHECK)
    await pass(4000)
    await answer({}, 200)
    await pass(60_000)
    expect(page()).not.toBeNull()
    expect(line()).toBeNull()
  })

  it('has not finished when it only leads to another check', async () => {
    show(item('a'))
    await answer(CHECK)
    await pass(5000)
    await answer(CHECK)
    await pass(SITE_CHECK_WAIT_MS_BLOCK - 5000 + 100)
    expect(asText()).toBe(true)
  })

  it('is never taken away while the person is in it', async () => {
    show(item('a'))
    await answer(CHECK)
    page()!.tabIndex = 0
    act(() => page()!.focus())
    await pass(60_000)
    expect(page()).not.toBeNull()
    act(() => page()!.blur())
    await pass(SITE_CHECK_WAIT_MS_BLOCK - 100)
    expect(page()).not.toBeNull()
    await pass(200)
    expect(asText()).toBe(true)
  })

  it('opens again on "Try the page", and a page that loads is open for the next story too', async () => {
    const view = show(item('a'))
    await answer(CHECK)
    await pass(SITE_CHECK_WAIT_MS_BLOCK + 100)
    fireEvent.click(screen.getByRole('button', { name: 'Show the page itself (R)' }))
    expect(page()).not.toBeNull()
    expect(siteAsksForCheckBlock(SITE)).toBe(true)
    await answer({}, 200)
    expect(siteAsksForCheckBlock(SITE)).toBe(false)
    view.rerender(story(item('b')))
    expect(page()).not.toBeNull()
  })

  it('opens each story\'s text at its top, wherever the last one was left', () => {
    rememberSiteCheckBlock(SITE)
    const view = show(item('a'))
    const text = () => document.querySelector('article')!.parentElement!
    text().scrollTop = 400
    view.rerender(story(item('a', { important: true })))
    expect(text().scrollTop).toBe(400) // the same story keeps its place
    view.rerender(story(item('b')))
    expect(text().scrollTop).toBe(0)
    const scrollBy = vi.fn()
    text().scrollBy = scrollBy
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(scrollBy).toHaveBeenCalled() // and the arrow keys move the new one
  })

  it('opens in the browser when asked', () => {
    rememberSiteCheckBlock(SITE)
    show(item('a'))
    more()
    fireEvent.click(screen.getByText('Open in the browser'))
    expect(openExternal).toHaveBeenCalledWith(`${SITE}/a`)
  })

  it('fetches the article when the feed has only a teaser, and shows the teaser when there is none', async () => {
    rememberSiteCheckBlock(SITE)
    fetchText.mockResolvedValue({ status: 200, body: 'Fetched article' })
    show(item('teaser-1', { description: 'Only a teaser.' }))
    await pass(0)
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ description: 'Fetched article', textInCache: true }))
    cleanup()

    fetchText.mockResolvedValue({ status: 403, body: '' })
    show(item('teaser-2', { description: 'Only a teaser.' }))
    expect(screen.queryByText('Only a teaser.')).toBeNull()
    await pass(0)
    expect(screen.queryByText('Only a teaser.')).not.toBeNull()
    expect(screen.queryByText(/The feed has only a teaser/)).not.toBeNull()
  })

  it('shows markup in the feed\'s text as text', () => {
    rememberSiteCheckBlock(SITE)
    show(item('a', { description: `<img src=x onerror=alert(1)> ${LONG}` }))
    expect(document.querySelector('article img')).toBeNull()
    expect(document.querySelector('article')!.textContent).toContain('<img src=x')
  })
})

describe('Slashdot', () => {
  const short = item('s', { link: 'https://science.slashdot.org/story/1', description: 'SpaceX launched its rocket.\n\nIt landed.\n\n\n\nRead more of this story at Slashdot.' })

  it('is read whole from its feed, however short, with nothing fetched and no talk of a teaser', async () => {
    rememberSiteCheckBlock(short.link)
    show(short)
    await pass(0)
    expect(fetchText).not.toHaveBeenCalled()
    expect(screen.queryByText(/teaser/)).toBeNull()
    expect(document.querySelector('article')!.textContent).toContain('It landed.')
    expect(document.querySelector('article')!.textContent).not.toContain('Read more of this story')
  })

  it('stays text after a restart, and its page is tried again some days later', () => {
    rememberSiteCheckBlock(short.link)
    expect(Object.keys(JSON.parse(localStorage.getItem('ltm-site-checks')!))).toEqual(['slashdot.org'])
    vi.setSystemTime(Date.now() + SITE_CHECK_KEPT_MS_BLOCK - 1000)
    expect(siteAsksForCheckBlock(short.link)).toBe(true)
    vi.setSystemTime(Date.now() + 2000)
    expect(siteAsksForCheckBlock(short.link)).toBe(false)
  })
})

describe("the page's own buttons", () => {
  it('stand in the bar over the story with its address, which stays when it turns to text', async () => {
    show(item('a'))
    expect(screen.getByTitle(`${SITE}/a`).textContent).toBe('news.check.example/a')
    expect(more()).toEqual(['Reload the page', 'Copy link', 'Open in the browser', 'Move to vault folder…'])
    fireEvent.click(screen.getByText('Open in the browser'))
    expect(openExternal).toHaveBeenCalledWith(`${SITE}/a`)
    expect(screen.queryByRole('button', { name: 'Back in the page' })).toBeNull() // nowhere to go back to
    expect(document.querySelector('.ts-doc-header')).toBeNull()
    fireEvent.keyDown(window, { key: 'r' })
    expect(more()).toEqual(['Copy link', 'Open in the browser', 'Move to vault folder…']) // no page to load again
    expect(screen.getByRole('button', { name: 'Close (Esc)' })).toBeTruthy()
    expect(screen.getByTitle(`${SITE}/a`)).toBeTruthy()
  })

  it('follow the page to where a click in it went, and offer the way back', async () => {
    show(item('a'))
    const webview = page()! as HTMLElement & { getURL?: () => string; canGoBack?: () => boolean }
    webview.getURL = () => 'https://www.elsewhere.example/b/'
    webview.canGoBack = () => true
    await act(async () => { webview.dispatchEvent(new Event('did-navigate')) })
    expect(screen.getByTitle('https://www.elsewhere.example/b/').textContent).toBe('elsewhere.example/b')
    more()
    fireEvent.click(screen.getByText('Open in the browser'))
    expect(openExternal).toHaveBeenCalledWith('https://www.elsewhere.example/b/')
    expect(screen.getByRole('button', { name: 'Back in the page' })).toBeTruthy()
  })
})

describe('R', () => {
  it('turns to the feed\'s text and back without fetching or marking anything', () => {
    show(item('a'))
    fireEvent.keyDown(window, { key: 'r' })
    expect(document.querySelector('article')!.textContent).toContain('sentence after sentence')
    expect(line()).toBeNull()
    fireEvent.keyDown(window, { key: 'r' })
    expect(page()).not.toBeNull()
    expect(fetchText).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })
})
