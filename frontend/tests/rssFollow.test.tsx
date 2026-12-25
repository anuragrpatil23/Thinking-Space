// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RssFeedPanelBlock from '@/components/lego_blocks/integrations/RssFeedPanelBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { feedAddressFromTypedBlock, feedLinkInPageBlock } from '@/services/lego_blocks/units/rssFeedLinkBlock'
import { followRssFeedOrch } from '@/services/orchestrators/rssFollowOrch'
import { readRssFeedConfigsOrch } from '@/services/orchestrators/rssFeedOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

vi.mock('@/components/lego_blocks/units/ui/InlineEditorBlock', () => ({
  preloadInlineEditorBlock: () => {},
  InlineEditorBlock: ({ value, onChange, onCommit, ariaLabel }: { value: string; onChange: (text: string) => void; onCommit: () => void; ariaLabel: string }) => (
    <input aria-label={ariaLabel} value={value} onChange={event => onChange(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') onCommit() }} />
  ),
}))

// Made-up sites.
const FEED = '<?xml version="1.0"?><rss version="2.0"><channel><title>Garden notes</title><link>https://garden.example</link><description>x</description><item><title>Beans</title><link>https://garden.example/beans</link></item></channel></rss>'
const SITE = '<html><head><link rel="alternate" type="application/rss+xml" title="Comments" href="/comments/feed"><link rel="alternate" type="application/rss+xml" title="Garden" href="/feed.xml"></head><body>Hello</body></html>'
const pages: Record<string, { status: number; body: string }> = {
  'https://garden.example/': { status: 200, body: SITE },
  'https://garden.example/feed.xml': { status: 200, body: FEED },
  'https://plain.example/': { status: 200, body: '<html><head></head><body>No feed</body></html>' },
}
const fetchText = vi.fn(async (url: string) => {
  if (url.startsWith('https://gone.example')) throw new Error('net::ERR_NAME_NOT_RESOLVED')
  return pages[url] ?? { status: 404, body: '' }
})
const online = (is: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(is)

beforeEach(() => {
  fetchText.mockClear()
  Element.prototype.scrollIntoView = () => {}
  setVaultFSInstance(createMemoryVaultFsBlock().fs)
  Object.assign(window, { electronAPI: { isElectron: true, fetchText } })
  online(true)
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); Reflect.deleteProperty(window, 'electronAPI') })

describe('what was typed, as an address', () => {
  it('takes one without https and one with feed:, and nothing that is not one', () => {
    expect(feedAddressFromTypedBlock(' garden.example/feed ')).toBe('https://garden.example/feed')
    expect(feedAddressFromTypedBlock('feed://garden.example/feed')).toBe('https://garden.example/feed')
    expect(feedAddressFromTypedBlock('feed:https://garden.example/feed')).toBe('https://garden.example/feed')
    for (const not of ['', 'not a feed', 'feed', 'file:///etc/hosts', 'mailto:me@garden.example', 'javascript:alert(1)']) expect(feedAddressFromTypedBlock(not)).toBeNull()
  })

  it('finds the feed a page names, not that of its comments, and no other kind of address', () => {
    expect(feedLinkInPageBlock(SITE, 'https://garden.example/blog/')).toBe('https://garden.example/feed.xml')
    expect(feedLinkInPageBlock('<link rel="alternate" type="application/atom+xml" href="file:///x">', 'https://garden.example')).toBeNull()
  })
})

describe('following', () => {
  it('adds a feed under its own name, once', async () => {
    expect(await followRssFeedOrch('garden.example/feed.xml')).toMatchObject({ outcome: 'followed', feed: { title: 'Garden notes', url: 'https://garden.example/feed.xml' } })
    expect((await followRssFeedOrch('https://garden.example/feed.xml')).outcome).toBe('already')
    expect(await readRssFeedConfigsOrch()).toHaveLength(1)
  })

  it('finds the feed of a site', async () => {
    expect((await followRssFeedOrch('garden.example')).feed.url).toBe('https://garden.example/feed.xml')
  })

  it('adds nothing where there is no feed, and says why', async () => {
    await expect(followRssFeedOrch('not a feed')).rejects.toThrow('“not a feed” is not a web address.')
    await expect(followRssFeedOrch('plain.example')).rejects.toThrow('no feed at plain.example')
    await expect(followRssFeedOrch('garden.example/old')).rejects.toThrow('404')
    await expect(followRssFeedOrch('gone.example')).rejects.toThrow('Nothing could be fetched from gone.example')
    expect(await readRssFeedConfigsOrch()).toEqual([])
  })

  it('keeps an address it cannot ask: offline, or in a browser', async () => {
    online(false)
    expect(await followRssFeedOrch('gone.example')).toMatchObject({ outcome: 'unchecked', feed: { title: 'gone.example' } })
  })
})

it('the empty Feed has the field itself: a wrong address is said there, a right one is followed', async () => {
  render(<MemoryRouter><RssFeedPanelBlock appearance="reading" onOpenArticle={() => {}} onClose={() => {}} /></MemoryRouter>)
  const field = await screen.findByLabelText('Feed address')
  fireEvent.change(field, { target: { value: 'not a feed' } })
  fireEvent.keyDown(field, { key: 'Enter' })
  expect((await screen.findByRole('alert')).textContent).toBe('“not a feed” is not a web address.')
  expect(await readRssFeedConfigsOrch()).toEqual([])
  fireEvent.change(field, { target: { value: 'garden.example' } })
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Follow' }))
  await waitFor(() => expect(screen.queryByLabelText('Feed address')).toBeNull())
  expect((await readRssFeedConfigsOrch()).map(feed => feed.title)).toEqual(['Garden notes'])
})
