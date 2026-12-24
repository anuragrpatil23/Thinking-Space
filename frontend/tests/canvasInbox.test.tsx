// @vitest-environment jsdom
// Notes jotted on the phone join the board, and leave their own file only once the board that
// holds them is written (docs/contracts/DURABILITY.md).
import { act, cleanup, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { useCanvasInboxBlock } from '@/components/lego_blocks/hooks/shared/useCanvasInboxBlock'
import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const viewCenter = () => ({ x: 500, y: 400 })

function open(save: () => Promise<void>) {
  let waiting = [{ id: 'n1', text: 'from the phone', createdAt: 1 }]
  const inbox = { read: async () => waiting, remove: vi.fn(async (ids: string[]) => { waiting = waiting.filter(note => !ids.includes(note.id)) }) }
  const storage = { read: async () => [], look: async () => [], write: vi.fn(save), catchUp: async () => null, changeOnDisk: async () => {} }
  const page = renderHook(() => {
    const [tiles, setAllTiles] = useState<CanvasTile[]>([])
    useCanvasInboxBlock({ storage, inbox, tiles, setAllTiles, viewCenter })
    return tiles
  })
  return { inbox, storage, page }
}

it('a note joins the board in the middle of the screen, and its file goes after the write', async () => {
  let finish = () => {}
  const { inbox, storage, page } = open(() => new Promise<void>(done => { finish = done }))
  await pass(0)
  expect(page.result.current).toMatchObject([{ id: 'n1', type: 'post-it', text: 'from the phone', x: 360, y: 260 }])
  await pass(5000)
  expect(storage.write).toHaveBeenCalled()
  expect(inbox.remove).not.toHaveBeenCalled()
  finish()
  await pass(0)
  expect(inbox.remove).toHaveBeenCalledWith(['n1'])
})

it('its file stays while the board cannot be written, and the note does not come twice', async () => {
  const { inbox, page } = open(async () => { throw new Error('disk full') })
  await pass(3000)
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  await pass(100)
  expect(page.result.current).toHaveLength(1)
  expect(inbox.remove).not.toHaveBeenCalled()
})
