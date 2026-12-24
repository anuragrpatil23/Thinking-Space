// @vitest-environment jsdom
// The Feed's reading notes, when their file cannot be read for a moment (iCloud, a disk that sleeps).
import { beforeEach, expect, it, vi } from 'vitest'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { appendFeedNoteBlock, feedNotesPathBlock, type FeedNoteBlock } from '@/services/lego_blocks/units/feedNoteBlock'
import { loadFeedNotesOrch, readFeedNotesOrch } from '@/services/orchestrators/feedNotesOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

vi.mock('@/services/orchestrators/feedFolderOrch', () => ({ feedFolderOrch: async () => 'Feed' }))

const note: FeedNoteBlock = { id: 'n1', kind: 'question', text: 'Why is it round?', done: false, itemId: 'moon::1', title: 'A crater', link: 'https://example.com/1', source: 'Moon', ticker: null, at: '2026-12-20T10:00:00.000Z' } as FeedNoteBlock
let vault: ReturnType<typeof createMemoryVaultFsBlock>
beforeEach(() => {
  vault = createMemoryVaultFsBlock({ [feedNotesPathBlock('Feed')]: appendFeedNoteBlock(null, note) })
  setVaultFSInstance(vault.fs)
})

it('are read again when next asked for, and what is shown stays', async () => {
  const { read } = vault.fs
  const down = async () => { throw new Error('EIO: i/o error') }
  vault.fs.read = down
  await loadFeedNotesOrch()
  vault.fs.read = read
  await loadFeedNotesOrch()
  expect(readFeedNotesOrch().map(({ text }) => text)).toEqual(['Why is it round?'])
  vault.fs.read = down
  await loadFeedNotesOrch(true)
  expect(readFeedNotesOrch()).toHaveLength(1)
})
