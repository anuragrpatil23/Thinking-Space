import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { clearDashboardActivityCache, getDashboardActivity } from '@/services/lego_blocks/integrations/dashboardActivityBlock'
import { getDayActivity } from '@/services/lego_blocks/integrations/fileActivityBlock'
import { HOME_SNAPSHOT_PATH, regenerateHomeSnapshot, type HomeSnapshot } from '@/services/lego_blocks/integrations/homeSnapshotBlock'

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
