// @vitest-environment jsdom
// Files that are written whole: one that cannot be read for a moment is never
// taken for an empty one and written over. docs/contracts/DURABILITY.md.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

vi.mock('@/services/orchestrators/feedFolderOrch', () => ({ feedFolderOrch: async () => 'feed' }))
vi.mock('@/services/lego_blocks/units/vaultWritePrefsBlock', async (original) => ({
  ...await original<object>(),
  getVaultWriteAiActivityAnyEnabled: async () => true,
}))

const { addFeedNoteOrch } = await import('@/services/orchestrators/feedNotesOrch')
const { addRssFeedGroupOrch } = await import('@/services/orchestrators/rssFeedOrch')
const { addWebSiteOrch } = await import('@/services/orchestrators/webSiteOrch')
const { appendManualSession } = await import('@/services/lego_blocks/integrations/manualSessionBlock')
const { appendReadingReviewEventBlock } = await import('@/services/lego_blocks/integrations/readingReviewStoreBlock')
const { appendReadingSpan } = await import('@/services/lego_blocks/integrations/thinkingspaceReadingBlock')
const { createTodo } = await import('@/services/lego_blocks/integrations/todoScannerBlock')
const { setCanvasProjectBindingBlock } = await import('@/services/lego_blocks/integrations/canvasProjectBindingBlock')

let vault: ReturnType<typeof createMemoryVaultFsBlock>
const at = Date.parse('2026-01-05T10:00:00Z')

/** Each adds something named by `word` to a file that already holds the last one. */
const stores: Record<string, (word: string) => Promise<unknown>> = {
  'notes on articles': word => addFeedNoteOrch({
    kind: 'comment', text: `note-${word}`, feedTitle: 'Example', item: { id: 'f::1', title: 'Story', link: 'https://example.com' } as never,
  }),
  'feeds and groups': word => addRssFeedGroupOrch(`note-${word}`),
  'web sites': word => addWebSiteOrch(`note-${word}`, 'https://example.com', null),
  'sessions entered by hand': word => appendManualSession(vault.fs, {
    key: `note-${word}`, project: 'p', topic: 't', startMs: at, endMs: at + 1000, recordedAt: at,
  } as never),
  'answers in review': word => appendReadingReviewEventBlock(vault.fs, 'aaaaaa', { key: `src/note-${word}`, at, grade: 'keep' } as never),
  'reading time': word => appendReadingSpan(vault.fs, {
    key: `note-${word}`, filePath: 'a.md', startMs: at, endMs: at + 60_000, activeMs: 60_000,
  } as never),
  'to-dos': word => createTodo(vault.fs, 'todos', '2026-01-05', [`note-${word}`]),
  'boards bound to a project': word => setCanvasProjectBindingBlock(`note-${word}`, 'p'),
}
const all = () => [...vault.files.values()].join('\n')

beforeEach(() => {
  localStorage.clear()
  resetVaultFSInstance()
  vault = createMemoryVaultFsBlock()
  setVaultFSInstance(vault.fs)
})

for (const [name, add] of Object.entries(stores)) {
  describe(name, () => {
    it('keep what they hold when the file cannot be read, and take the next one after', async () => {
      await add('one')
      expect(all()).toContain('note-one')
      const { read, exists } = vault.fs
      vault.fs.read = async () => { throw new Error('not downloaded yet') }
      await Promise.resolve(add('two')).catch(() => undefined)
      expect(all()).toContain('note-one')
      vault.fs.read = read
      vault.fs.exists = async () => false
      await Promise.resolve(add('three')).catch(() => undefined)
      expect(all()).toContain('note-one')
      vault.fs.exists = exists
      await add('four')
      expect(all()).toContain('note-one')
      expect(all()).toContain('note-four')
    })
  })
}
