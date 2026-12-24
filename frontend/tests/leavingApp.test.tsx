// @vitest-environment jsdom
// What was typed is on the device before the app goes to the back: iOS may end it there, and says nothing.
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { useExcalidrawDraftJournalBlock } from '@/components/lego_blocks/hooks/shared/useExcalidrawDraftJournalBlock'
import { useNoteDraftJournalBlock } from '@/components/lego_blocks/hooks/shared/useNoteDraftJournalBlock'
import { readHotDraftsBlock } from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const vault = createMemoryVaultFsBlock()
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), getVaultFS: () => vault.fs }))

const goHidden = () => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  document.dispatchEvent(new Event('visibilitychange'))
}
const goInactive = () => { window.dispatchEvent(new Event('ltm-app-inactive')) }

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); vault.files.clear() })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

it.each([['hidden', goHidden], ['no longer the active app', goInactive]])('the last key too, when the app is %s', async (_, leave) => {
  const { result } = renderHook(() => useNoteDraftJournalBlock())
  act(() => result.current.record({ content: 'to the last key', targetPath: 'a.md', createdTarget: false }))
  expect(readHotDraftsBlock()).toEqual([])
  leave()
  expect(readHotDraftsBlock().map(({ content }) => content)).toEqual(['to the last key'])
  await vi.advanceTimersByTimeAsync(0)
  const write = vi.spyOn(vault.fs, 'write')
  leave(); leave()
  await vi.advanceTimersByTimeAsync(0)
  expect([...vault.files.values()].join()).toContain('to the last key')
  expect(write).not.toHaveBeenCalled()
})

it('the last stroke of a drawing too', () => {
  const stroke = { id: 's', version: 1, versionNonce: 1, isDeleted: false, type: 'freedraw', x: 0, y: 0 }
  let scene: (typeof stroke)[] = []
  const { result } = renderHook(() => useExcalidrawDraftJournalBlock(() => scene as never))
  act(() => { result.current.setBaseline('d.excalidraw.md', []); scene = [stroke]; result.current.noteSceneChanged() })
  expect(readHotDraftsBlock()).toEqual([])
  goInactive()
  expect(readHotDraftsBlock()).toMatchObject([{ kind: 'excalidraw-delta', targetPath: 'd.excalidraw.md' }])
})

it('handwriting that never pauses is in a draft two seconds after its first stroke', () => {
  const stroke = (id: number) => ({ id: `s${id}`, version: 1 })
  const scene: ReturnType<typeof stroke>[] = []
  const { result } = renderHook(() => useExcalidrawDraftJournalBlock(() => scene as never))
  act(() => result.current.setBaseline('d.excalidraw.md', []))
  for (let at = 0; at < 2100; at += 300) act(() => { scene.push(stroke(at)); result.current.noteSceneChanged(); vi.advanceTimersByTime(300) })
  expect(JSON.parse(readHotDraftsBlock()[0].content).changed).toHaveLength(7)
})
