// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useReadSeldomBlock } from '@/components/lego_blocks/hooks/units/useReadSeldomBlock'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

const start = () => {
  const read = vi.fn()
  let front = true
  const hook = renderHook(({ at }) => useReadSeldomBlock(at, 1000, read), {
    initialProps: { at: 1 },
    wrapper: ({ children }: { children: ReactNode }) => <RouteActivityProviderBlock active={front}>{children}</RouteActivityProviderBlock>,
  })
  return { read, change: (at: number, inFront = true) => { front = inFront; hook.rerender({ at }) } }
}

it('reads at once, then the changes of a while in one go, the last one too', () => {
  const { read, change } = start()
  expect(read).toHaveBeenCalledTimes(1)
  change(1); change(2); change(3)
  vi.advanceTimersByTime(999)
  expect(read).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(1)
  expect(read).toHaveBeenCalledTimes(2)
  vi.advanceTimersByTime(60_000)
  expect(read).toHaveBeenCalledTimes(2)
  change(4)
  expect(read).toHaveBeenCalledTimes(3)
})

it('a page behind another reads nothing, and catches up in front', () => {
  const { read, change } = start()
  change(2, false)
  vi.advanceTimersByTime(60_000)
  expect(read).toHaveBeenCalledTimes(1)
  change(2, true)
  expect(read).toHaveBeenCalledTimes(2)
})
