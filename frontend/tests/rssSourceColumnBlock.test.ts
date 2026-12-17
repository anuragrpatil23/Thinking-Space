import { describe, expect, it } from 'vitest'
import type { RssFeedItemBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { rssChosenSourcesBlock, rssColumnSourcesBlock } from '@/services/lego_blocks/units/rssSourceColumnBlock'

const item = (id: string, read = false, day = '2026-12-17', link = 'https://example.org/a'): RssFeedItemBlock => ({
  id, feedId: 'f', title: id, link, description: '', pubDate: `${day}T12:00:00`, imageUrl: null,
  read, viewedAt: null, dismissedAt: null, tags: [], keep: false, important: false,
})
const feed = (feedId: string, feedTitle: string, items: RssFeedItemBlock[], error: string | null = null): RssFeedResultBlock => ({ feedId, feedTitle, items, error })
const today = { readable: true, day: '2026-12-17' }

describe('the column of sources', () => {
  it('keeps the order and every place as stories are read', () => {
    const before = rssColumnSourcesBlock([feed('b', 'Beta', [item('1')]), feed('a', 'Alpha', [item('2'), item('3')])], null, today)
    const after = rssColumnSourcesBlock([feed('b', 'Beta', [item('1', true)]), feed('a', 'Alpha', [item('2', true), item('3')])], null, today)
    expect(before.map(s => [s.feedId, s.unread])).toEqual([['b', 1], ['a', 2]])
    expect(after.map(s => [s.feedId, s.unread])).toEqual([['b', 0], ['a', 1]])
  })

  it('leaves out a source with nothing that day, but not one that did not load', () => {
    const sources = rssColumnSourcesBlock([feed('a', 'Alpha', [item('1', false, '2026-12-16')]), feed('b', 'Beta', [], 'HTTP 503')], null, today)
    expect(sources).toEqual([{ feedId: 'b', name: 'Beta', title: 'Beta', unread: 0, error: 'HTTP 503' }])
  })

  it('counts Readable and Other apart', () => {
    const feeds = [feed('a', 'Alpha', [item('1'), item('2', false, '2026-12-17', 'https://www.wsj.com/x')])]
    expect(rssColumnSourcesBlock(feeds, null, today)[0].unread).toBe(1)
    expect(rssColumnSourcesBlock(feeds, null, { ...today, readable: false })[0].unread).toBe(1)
  })

  it('shortens a name, unless two sources would then read the same', () => {
    const names = (titles: string[]) => rssColumnSourcesBlock(titles.map((t, i) => feed(String(i), t, [item(String(i))])), null, today).map(s => s.name)
    expect(names(['Ars Technica - All content', 'The Register (hardware)', 'Semi-Analysis'])).toEqual(['Ars Technica', 'The Register', 'Semi-Analysis'])
    expect(names(['Webull - TSLA', 'Webull - NVDA'])).toEqual(['Webull - TSLA', 'Webull - NVDA'])
  })

  it('treats a choice that is not in the column as all', () => {
    const sources = rssColumnSourcesBlock([feed('a', 'Alpha', [item('1')])], null, today)
    expect(rssChosenSourcesBlock(['gone'], sources)).toEqual([])
    expect(rssChosenSourcesBlock(['gone', 'a'], sources)).toEqual(['a'])
  })
})
