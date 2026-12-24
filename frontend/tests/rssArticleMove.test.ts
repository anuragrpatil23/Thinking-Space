// @vitest-environment jsdom
// An article moved out of the feed into a folder (docs/contracts/DURABILITY.md). What must never
// happen: a note that is there is written over, or an article that cannot be read is deleted.

import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { NodeVaultFS } from '../scripts/agent/capabilityRunner'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { rssItemPathBlock } from '@/services/lego_blocks/integrations/rssItemStoreBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { moveRssArticleToVaultOrch } from '@/services/orchestrators/rssFeedOrch'

const item = { id: 'feed::abc123def', feedId: 'feed', title: 'On Rivers', link: 'https://example.com/a', description: 'From the feed', pubDate: null, read: false, viewedAt: null, dismissedAt: null, tags: [], keep: false, important: false } as unknown as RssFeedItemBlock
const STORED = '---\nid: feed::abc123def\nmine: yes\n---\nWith my own words\n'
let vault: string
let stored: string
const store = () => { mkdirSync(dirname(stored), { recursive: true }); writeFileSync(stored, STORED) }
const notes = () => readdirSync(join(vault, 'notes')).sort()
const move = () => moveRssArticleToVaultOrch(item, 'notes')

beforeEach(() => {
  vault = mkdtempSync(join(tmpdir(), 'article-move-'))
  stored = join(vault, rssItemPathBlock(item.id))
  mkdirSync(join(vault, 'notes'))
  resetVaultFSInstance()
  setVaultFSInstance(new NodeVaultFS(vault))
})
afterEach(() => {
  resetVaultFSInstance()
  rmSync(vault, { recursive: true, force: true })
})

it('takes the file as it is, and the feed’s words when none was kept', async () => {
  store()
  expect(readFileSync(join(vault, await move()), 'utf-8')).toBe(STORED)
  expect(readdirSync(dirname(stored))).toEqual([])
  expect(readFileSync(join(vault, await move()), 'utf-8')).toContain('From the feed')
})

it('never writes over an article moved there before', async () => {
  store()
  const first = await move()
  writeFileSync(join(vault, first), 'My notes on it\n')
  store()
  await move()
  expect(notes()).toHaveLength(2)
  expect(readFileSync(join(vault, first), 'utf-8')).toBe('My notes on it\n')
})

it('leaves an article that cannot be read where it is', async () => {
  store()
  chmodSync(stored, 0)
  await expect(move()).rejects.toThrow()
  chmodSync(stored, 0o600)
  expect(readFileSync(stored, 'utf-8')).toBe(STORED)
  expect(notes()).toEqual([])
})
