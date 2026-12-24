import { expect, it, vi } from 'vitest'
import { expectWalkedNotesBlock, keepWalkedNotesBlock, recentNotesBlock } from '@/services/lego_blocks/integrations/recentNotesBlock'

// A walk lists every note there is, so what shows the latest notes shares one.

const now = Date.now() / 1000
const walkVault = vi.fn(async () => [{ path: 'Garden/Beans.md', size: 3, mtime: now, ctime: now }])
const fs = { walkVault }

it('those asking together share one walk, and a failed one is tried again', async () => {
  await Promise.all([recentNotesBlock(fs as never), recentNotesBlock(fs as never), recentNotesBlock(fs as never)])
  expect(walkVault).toHaveBeenCalledTimes(1)
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 200_000 })
  walkVault.mockRejectedValueOnce(new Error('disk'))
  await expect(recentNotesBlock(fs as never)).rejects.toThrow('disk')
  await recentNotesBlock(fs as never)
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
