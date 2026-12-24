import { describe, expect, it } from 'vitest'
import type { RssFeedItemBlock } from '../src/services/lego_blocks/units/rssFeedBlock'
import { fillRssItemFileBlock, parseRssItemFileBlock, patchRssItemFileBlock, readRssItemHeaderBlock, rssItemFilenameBlock, serializeRssItemFileBlock } from '../src/services/lego_blocks/units/rssItemFileBlock'

const item: RssFeedItemBlock = {
  id: 'moon::abc', feedId: 'moon', title: 'Tides: "why"', link: 'https://e.com/a', description: 'Two\n\nparagraphs', pubDate: '2026-08-10T09:00:00Z', imageUrl: null,
  read: true, viewedAt: '2026-08-11T09:00:00Z', dismissedAt: null, tags: ['sea'], keep: true, important: false,
  aiSummary: { text: 'It is the moon', model: 'm', version: 2, at: '2026-08-12', storyKey: 'moon; tides' },
}
const file = serializeRssItemFileBlock(item, 'Moon', '2026-08-10T10:00:00Z')

describe('an article as a file', () => {
  it('reads back what it wrote', () => {
    expect(rssItemFilenameBlock(item.id)).toBe('abc.md')
    expect(parseRssItemFileBlock(file)).toEqual(item)
  })

  it('changes the fields it is given and keeps the rest, also those it does not know', () => {
    const patched = patchRssItemFileBlock(file.replace('---\n', '---\nmine: 5\n'), { keep: false })
    expect('content' in patched && readRssItemHeaderBlock(patched.content)).toMatchObject({ mine: 5, keep: false, title: item.title, tags: ['sea'] })
    expect('content' in patched && patched.content.endsWith('\n\nTwo\n\nparagraphs')).toBe(true)
  })

  it('says what is wrong with a file it cannot change', () => {
    expect(patchRssItemFileBlock('no header', {})).toEqual({ problem: 'no-header' })
    expect(patchRssItemFileBlock('---\nid: [\n---\n\nbody', {})).toMatchObject({ problem: 'unreadable' })
    expect(patchRssItemFileBlock('---\nwords\n---\n\nbody', {})).toEqual({ problem: 'unreadable' })
  })

  it('puts the whole text in place of the excerpt', () => {
    const read = parseRssItemFileBlock(fillRssItemFileBlock(file, '\nAll of it \n')!)
    expect(read).toMatchObject({ description: 'All of it\n', textInCache: true, keep: true })
    expect(fillRssItemFileBlock('no header', 'text')).toBeNull()
  })
})
