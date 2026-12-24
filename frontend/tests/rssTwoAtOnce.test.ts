import { beforeEach, expect, it, vi } from 'vitest'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { rssItemPathBlock, writeStoredRssItemBlock } from '@/services/lego_blocks/integrations/rssItemStoreBlock'
import * as debugLog from '@/services/lego_blocks/units/debugLogBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { addRssFeedOrch, ensureExternalRssFeedOrch, loadRssItemByIdOrch, markRssItemViewedOrch, moveRssArticleToVaultOrch, readRssFeedConfigsOrch, updateRssItemMetaOrch } from '@/services/orchestrators/rssFeedOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const story = { id: 'moon::abc123', feedId: 'moon', title: 'A new crater', link: 'https://example.com/crater', description: 'Text.', pubDate: '2026-12-20T10:00:00Z', read: false, viewedAt: null, dismissedAt: null, tags: [], keep: false, important: false } as unknown as RssFeedItemBlock

let vault: ReturnType<typeof createMemoryVaultFsBlock>
beforeEach(() => { vault = createMemoryVaultFsBlock(); setVaultFSInstance(vault.fs) })

it('a story saved while it is being marked as seen is both, and nothing is said to have failed', async () => {
  const failed = vi.spyOn(debugLog, 'tellFailureBlock')
  await writeStoredRssItemBlock('moon', 'Moon news', story)
  expect(vault.files.has(rssItemPathBlock(story.id))).toBe(true)
  await Promise.all([markRssItemViewedOrch(story.id), updateRssItemMetaOrch(story, { keep: true }), updateRssItemMetaOrch(story, { tags: ['moon'] })])
  const kept = await loadRssItemByIdOrch(story.id)
  expect([Boolean(kept?.viewedAt), kept?.keep, kept?.tags]).toEqual([true, true, ['moon']])
  expect(failed).not.toHaveBeenCalled()
})

it('a source added while a tool adds its own is there with it', async () => {
  await Promise.all([ensureExternalRssFeedOrch('tool', 'https://example.com/tool', 'Tool'), addRssFeedOrch('https://example.com/feed.xml', 'Mine')])
  expect((await readRssFeedConfigsOrch()).map(feed => feed.title).sort()).toEqual(['Mine', 'Tool'])
})

it('a story moved to a folder while its tag is being saved takes the tag along, and is not left behind', async () => {
  await writeStoredRssItemBlock('moon', 'Moon news', story)
  const [, path] = await Promise.all([updateRssItemMetaOrch(story, { tags: ['moon'] }), moveRssArticleToVaultOrch(story, 'Reading')])
  expect(vault.files.get(path)).toMatch(/moon/)
  expect(vault.files.get(path)).toMatch(/tags:\s*(\n\s*- |\[)"?moon/)
  expect(vault.files.has(rssItemPathBlock(story.id))).toBe(false)
})
