// @vitest-environment jsdom
// Excalidraw moves a shape by changing it where it is, in the list it handed over before. That is a change
// of the drawing: unheard, it was neither saved nor kept as a draft.
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { useExcalidrawSceneChangesBlock } from '@/components/lego_blocks/hooks/shared/useExcalidrawSceneChangesBlock'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

it('hears a shape that was moved in place, and not a pointer that only passes over', async () => {
  const onSceneChange = vi.fn()
  const { result } = renderHook(() => useExcalidrawSceneChangesBlock({ api: null, content: 'file', onSceneChange, large: false, isIos: false }))
  const shape = { id: 'a', x: 0, version: 1 }
  const change = { elements: [shape], appState: {}, files: {} }
  const report = async () => { act(() => result.current(change)); await act(async () => { await vi.advanceTimersByTimeAsync(400) }) }
  await report()
  expect(onSceneChange).toHaveBeenCalledTimes(1)
  await report()
  expect(onSceneChange).toHaveBeenCalledTimes(1)
  Object.assign(shape, { x: 5, version: 2 })
  await report()
  expect(onSceneChange).toHaveBeenCalledTimes(2)
})
