// @vitest-environment jsdom
// Loaded with the file, where no time limit applies; the imports inside the tests then return at once.
import '@/services/orchestrators/rssFeedOrch'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault = createMemoryVaultFsBlock({})
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), getVaultFS: () => vault.fs }))
const { markRssItemsReadOrch, markRssItemViewedOrch, updateRssItemMetaOrch } = await import('@/services/orchestrators/rssFeedOrch')
const { addDebugLogListenerBlock } = await import('@/services/lego_blocks/units/debugLogBlock')
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'

const story: RssFeedItemBlock = { id: 'moon::abc', feedId: 'moon', title: 'Tides', link: 'https://e.com/a', description: 'Why they come', pubDate: '2026-08-10T09:00:00Z', imageUrl: null, read: false, viewedAt: null, dismissedAt: null, tags: [], keep: false, important: false }

describe('a mark on a story the vault no longer has', () => {
  const told: string[] = []
  let stop = () => {}
  beforeEach(() => { vault = createMemoryVaultFsBlock({}); vi.spyOn(console, 'warn').mockImplementation(() => {}); stop = addDebugLogListenerBlock(entry => { if (entry.level === 'error') told.push(entry.message) }) })
  afterEach(() => { stop(); told.length = 0 })

  it('keeps the story again, with the mark', async () => {
    await updateRssItemMetaOrch(story, { tags: ['sea'], keep: true })
    const [text] = [...vault.files.values()]
    expect(text).toMatch(/Tides/)
    expect(text).toMatch(/keep: true/)
    expect(text).toMatch(/sea/)
    expect(text).toMatch(/Why they come/)
    expect(told).toEqual([])
  })

  it('says once that a read mark is lost, and nothing for a story only seen', async () => {
    await markRssItemViewedOrch(story.id)
    expect(told).toEqual([])
    await markRssItemsReadOrch([story.id])
    await markRssItemsReadOrch([story.id])
    expect(told).toHaveLength(1)
  })
})
