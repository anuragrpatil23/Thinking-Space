// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAiPlanUsageBlock } from '@/components/lego_blocks/hooks/shared/useAiPlanUsageBlock'

// Someone waits, with the card in front of them, for their limit to come back.

const T = Date.parse('2026-01-02T10:00:00Z')
const minutes = async (n: number) => { for (let i = 0; i < n; i++) await act(async () => { await vi.advanceTimersByTimeAsync(60_000) }) }
const reading = (session: unknown) => ({ providers: [{ id: 'claude', session, weekly: null }], statusLineScriptPath: '', statusLineMode: 'ours' })
const full = { usedPercent: 94, resetsAt: T / 1000 + 300, windowMinutes: 300 }
const read = vi.fn()

beforeEach(() => {
  vi.useFakeTimers({ now: T })
  read.mockReset()
  window.electronAPI = { aiPlanUsageRead: read } as unknown as typeof window.electronAPI
})
afterEach(() => { vi.useRealTimers(); delete (window as { electronAPI?: unknown }).electronAPI })

it('asks again when a limit has come back, and only then', async () => {
  read.mockResolvedValueOnce(reading(full)).mockResolvedValue(reading(null))
  const { result, unmount } = renderHook(() => useAiPlanUsageBlock())
  await minutes(4)
  expect(read).toHaveBeenCalledTimes(1)
  expect(result.current.providers[0].session?.usedPercent).toBe(94)
  await minutes(2)
  expect(read).toHaveBeenCalledTimes(2)
  expect(result.current.providers[0].session).toBeNull()
  await minutes(30)
  expect(read).toHaveBeenCalledTimes(2)
  unmount()
})

it('does not go on asking a provider that still gives the old one', async () => {
  read.mockResolvedValue(reading(full))
  const { unmount } = renderHook(() => useAiPlanUsageBlock())
  await minutes(40)
  expect(read).toHaveBeenCalledTimes(2)
  unmount()
})
