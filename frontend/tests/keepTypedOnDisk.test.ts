import { EventEmitter } from 'node:events'
import type { WebContents } from 'electron'
import { afterEach, expect, it, vi } from 'vitest'

import { keepTypedOnDiskBlock } from '../electron/src/lego_blocks/keepTypedOnDiskBlock'

afterEach(() => { vi.useRealTimers() })

it('puts what is typed on the disk within a second, and does nothing at rest', () => {
  vi.useFakeTimers()
  const flushStorageData = vi.fn()
  const page = Object.assign(new EventEmitter(), { isDestroyed: () => false, session: { flushStorageData } })
  keepTypedOnDiskBlock(page as unknown as WebContents)
  const key = () => page.emit('before-input-event', {}, { type: 'keyDown' })
  key()
  vi.advanceTimersByTime(400)
  expect(flushStorageData).toHaveBeenCalledTimes(1)
  for (let i = 0; i < 30; i++) { key(); vi.advanceTimersByTime(100) } // three seconds without a rest
  expect(flushStorageData.mock.calls.length).toBeGreaterThanOrEqual(3)
  vi.advanceTimersByTime(1_000)
  const atRest = flushStorageData.mock.calls.length
  vi.advanceTimersByTime(600_000)
  expect(flushStorageData).toHaveBeenCalledTimes(atRest)
})
