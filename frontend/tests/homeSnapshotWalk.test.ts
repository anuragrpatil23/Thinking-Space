import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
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
