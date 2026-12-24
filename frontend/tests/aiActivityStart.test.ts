import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'
import { loadAiActivity } from '@/services/lego_blocks/integrations/aiActivityCacheBlock'
import { expectWalkedNotesBlock, keepWalkedNotesBlock } from '@/services/lego_blocks/integrations/recentNotesBlock'

// At a start the card shows what the last visit left, and its own reading of the vault takes its files
// from the list the start's sync makes, instead of walking the session folders beside it.

vi.mock('@/services/lego_blocks/integrations/aiActivitySnapshotStoreBlock', async original => ({ ...await original<object>(), readPersistedAiActivitySnapshotBlock: vi.fn(async () => []), writePersistedAiActivitySnapshotBlock: vi.fn(async () => undefined), clearPersistedAiActivitySnapshotBlock: vi.fn(async () => undefined) }))

const walkFolder = vi.fn(async () => [])
const read = vi.fn(async (_path: string): Promise<string> => { throw new Error('Missing') })
const fs = { walkFolder, walkVault: vi.fn(async () => []), exists: async () => false, list: async () => ({ folders: [], files: [] }), stat: async () => { throw new Error('Missing') }, read, mkdir: async () => undefined, write: async () => undefined } as never
const session = { path: 'ai-activity/raw-sessions/codex/one.md', size: 1, mtime: 1, ctime: 1 }

beforeEach(() => { walkFolder.mockClear(); read.mockClear() })

it('waits for the sync’s list, and walks no folder', async () => {
  expectWalkedNotesBlock(new Promise(() => undefined))
  expect((await loadAiActivity(fs)).sessions).toEqual([])
  const real = loadAiActivity(fs)
  await new Promise(resolve => setTimeout(resolve, 400))
  expect(read).not.toHaveBeenCalledWith(session.path)
  keepWalkedNotesBlock([session, { path: 'Garden/Beans.md', size: 1, mtime: 1, ctime: 1 }])
  await real
  expect(read).toHaveBeenCalledWith(session.path)
  expect(read).not.toHaveBeenCalledWith('Garden/Beans.md')
  expect(walkFolder).not.toHaveBeenCalled()
})

it('takes the sync’s list also when nothing was left from last time', async () => {
  vi.resetModules()
  const anew = await import('@/services/lego_blocks/integrations/aiActivityCacheBlock')
  const notes = await import('@/services/lego_blocks/integrations/recentNotesBlock')
  vi.mocked((await import('@/services/lego_blocks/integrations/aiActivitySnapshotStoreBlock')).readPersistedAiActivitySnapshotBlock).mockResolvedValueOnce(null)
  notes.expectWalkedNotesBlock(new Promise(() => undefined))
  const real = anew.loadAiActivity(fs)
  await new Promise(resolve => setTimeout(resolve, 20))
  notes.keepWalkedNotesBlock([session])
  await real
  expect(read).toHaveBeenCalledWith(session.path)
  expect(walkFolder).not.toHaveBeenCalled()
})

it('reads the folders itself when it is asked to look again, or nobody makes that list', async () => {
  await loadAiActivity(fs, { force: true })
  expect(walkFolder).toHaveBeenCalled()
  walkFolder.mockClear()
  vi.resetModules()
  const anew = await import('@/services/lego_blocks/integrations/aiActivityCacheBlock')
  vi.mocked((await import('@/services/lego_blocks/integrations/aiActivitySnapshotStoreBlock')).readPersistedAiActivitySnapshotBlock).mockResolvedValue(null)
  await anew.loadAiActivity(fs)
  expect(walkFolder).toHaveBeenCalled()
})
