import type { WebContents } from 'electron'
import { expect, it, vi } from 'vitest'

import { revivePageBlock } from '../electron/src/lego_blocks/revivePageBlock'

it('loads a dead page again, but not one that dies again at once', async () => {
  const reload = vi.fn()
  const page = { isDestroyed: () => false, reload } as unknown as WebContents
  for (const at of [1_000, 2_000, 59_000]) revivePageBlock(page, at)
  await new Promise(done => setImmediate(done))
  expect(reload).toHaveBeenCalledTimes(1)
  revivePageBlock(page, 62_000)
  await new Promise(done => setImmediate(done))
  expect(reload).toHaveBeenCalledTimes(2)
})
