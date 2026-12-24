import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { clearDashboardActivityCache, getDashboardActivity } from '@/services/lego_blocks/integrations/dashboardActivityBlock'
import { getDayActivity } from '@/services/lego_blocks/integrations/fileActivityBlock'
import { HOME_SNAPSHOT_PATH, loadStartHomeSnapshot, regenerateHomeSnapshot, type HomeSnapshot } from '@/services/lego_blocks/integrations/homeSnapshotBlock'
import { expectWalkedNotesBlock, keepWalkedNotesBlock, recentNotesBlock } from '@/services/lego_blocks/integrations/recentNotesBlock'

// Made after a sync, for the phone to open Home from. A walk lists every note there is, so it is made once.

const now = Date.now() / 1000
const walkVault = vi.fn(async () => [{ path: 'Garden/Beans.md', size: 3, mtime: now, ctime: now }])
const written = new Map<string, string>()
const fs = { walkVault, exists: async () => false, read: async () => { throw new Error('Missing') }, mkdir: async () => undefined, write: async (path: string, text: string) => { written.set(path, text) } }
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), getVaultFS: () => fs, getPlatformName: () => 'electron' }))

it('walks the vault once for the year and for today, and anew each time it is made', async () => {
  await regenerateHomeSnapshot()
  expect(walkVault).toHaveBeenCalledTimes(1)
  const { dashboard_365d, today } = JSON.parse(written.get(HOME_SNAPSHOT_PATH)!) as HomeSnapshot
  expect([dashboard_365d.totals.files_modified, today.created_count]).toEqual([1, 1])
  await regenerateHomeSnapshot()
  expect(walkVault).toHaveBeenCalledTimes(2)
})

it('takes the list a sync has just made, without a walk of its own', async () => {
  walkVault.mockClear()
  await regenerateHomeSnapshot([{ path: 'a.md', size: 1, mtime: now, ctime: now }, { path: 'b.md', size: 1, mtime: now, ctime: now }])
  expect(walkVault).not.toHaveBeenCalled()
  expect((JSON.parse(written.get(HOME_SNAPSHOT_PATH)!) as HomeSnapshot).today.created_count).toBe(2)
})

it('Home’s cards, asking together, share one walk, and a failed one is tried again', async () => {
  walkVault.mockClear()
  clearDashboardActivityCache()
  const day = (back: number) => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10)
  await Promise.all([getDashboardActivity(fs as never, day(7), day(0)), getDashboardActivity(fs as never, day(30), day(0)), getDayActivity(fs as never, day(0))])
  expect(walkVault).toHaveBeenCalledTimes(1)
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 200_000 })
  walkVault.mockRejectedValueOnce(new Error('disk'))
  await expect(getDayActivity(fs as never, day(0))).rejects.toThrow('disk')
  await getDayActivity(fs as never, day(0))
  expect(walkVault).toHaveBeenCalledTimes(3)
  vi.useRealTimers()
})

it('waits for the list of a sync on its way, and walks by itself when that sync ends without one', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 400_000 })
  walkVault.mockClear()
  let end = () => undefined as void
  expectWalkedNotesBlock(new Promise<void>(resolve => { end = resolve }))
  const asked = recentNotesBlock(fs as never)
  await Promise.resolve()
  expect(walkVault).not.toHaveBeenCalled()
  keepWalkedNotesBlock([{ path: 'from the sync.md', size: 1, mtime: now, ctime: now }])
  expect((await asked).map(note => note.path)).toEqual(['from the sync.md'])
  end()

  vi.setSystemTime(Date.now() + 400_000)
  expectWalkedNotesBlock(Promise.reject(new Error('no vault')))
  await recentNotesBlock(fs as never)
  expect(walkVault).toHaveBeenCalledTimes(1)
  vi.useRealTimers()
})

it('gives Home the saved snapshot only while there is no list yet, and only one of today', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 1_200_000 })
  const saved = JSON.parse(written.get(HOME_SNAPSHOT_PATH)!) as HomeSnapshot
  const files = { exists: async () => true, read: vi.fn(async () => written.get(HOME_SNAPSHOT_PATH)!) }
  const shown = await Promise.all([loadStartHomeSnapshot(files as never, saved.generated_for_date), loadStartHomeSnapshot(files as never, saved.generated_for_date)])
  expect(shown.map(each => each?.today.created_count)).toEqual([2, 2])
  expect(files.read).toHaveBeenCalledTimes(1)
  expect(await loadStartHomeSnapshot(files as never, '2001-01-01')).toBeNull()
  keepWalkedNotesBlock([])
  expect(await loadStartHomeSnapshot(files as never, saved.generated_for_date)).toBeNull()
  vi.useRealTimers()
})
