// @vitest-environment jsdom
import type { PointerEvent } from 'react'
import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

const felt = vi.hoisted(() => vi.fn())
vi.mock('@/services/lego_blocks/units/hapticBlock', () => ({ hapticBlock: felt }))
const { useExplorerMenuBlock } = await import('@/components/lego_blocks/hooks/shared/useExplorerMenuBlock')

afterEach(() => { vi.useRealTimers() })

it('a finger held on a file is felt when the menu opens, and one lifted sooner is not', () => {
  vi.useFakeTimers()
  const { result } = renderHook(() => useExplorerMenuBlock({ selectRow: vi.fn(), setPendingRename: vi.fn(), setExpandedPaths: vi.fn(), loadPath: vi.fn(), refreshRoot: vi.fn() }))
  const press = () => result.current.handleRowPointerDown({ pointerType: 'touch', clientX: 5, clientY: 5 } as PointerEvent, 'a.md', 'file')
  act(() => { press(); vi.advanceTimersByTime(300); result.current.cancelLongPress(); vi.advanceTimersByTime(600) })
  expect(felt).not.toHaveBeenCalled()
  act(() => { press(); vi.advanceTimersByTime(600) })
  expect(felt.mock.calls).toEqual([['hold']])
  expect(result.current.contextMenu?.path).toBe('a.md')
})
