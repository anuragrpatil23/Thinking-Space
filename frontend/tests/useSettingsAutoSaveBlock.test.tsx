// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSettingsAutoSaveBlock } from '@/components/lego_blocks/hooks/shared/useSettingsAutoSaveBlock'
import { dismissTabNoticeBlock, getTabNoticesBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

const base = { draft: ['b'], dirty: true, saved: ['a'], restore: () => {}, what: 'Things', delayMs: 500 }

describe('useSettingsAutoSaveBlock', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => {
    for (const notice of getTabNoticesBlock()) dismissTabNoticeBlock(notice.id)
    vi.useRealTimers()
  })

  it('saves once after the pause and says so', async () => {
    const save = vi.fn(async () => {})
    renderHook(() => useSettingsAutoSaveBlock({ ...base, save }))
    await act(async () => { await vi.advanceTimersByTimeAsync(500) })
    expect(save).toHaveBeenCalledTimes(1)
    expect(getTabNoticesBlock().map(notice => notice.text)).toEqual(['Things saved.'])
  })

  it('saves at once when the page is left inside the pause', () => {
    const save = vi.fn(async () => {})
    const { unmount } = renderHook(() => useSettingsAutoSaveBlock({ ...base, save }))
    unmount()
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('does not save again on leaving, nor save a half-filled list', async () => {
    const save = vi.fn(async () => {})
    const first = renderHook(() => useSettingsAutoSaveBlock({ ...base, save }))
    await act(async () => { await vi.advanceTimersByTimeAsync(500) })
    first.unmount()
    expect(save).toHaveBeenCalledTimes(1)
    renderHook(() => useSettingsAutoSaveBlock({ ...base, ready: false, save })).unmount()
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('never says saved when the save failed', async () => {
    renderHook(() => useSettingsAutoSaveBlock({ ...base, save: async () => { throw new Error('disk full') } }))
    await act(async () => { await vi.advanceTimersByTimeAsync(500) })
    expect(getTabNoticesBlock()).toEqual([])
  })
})
