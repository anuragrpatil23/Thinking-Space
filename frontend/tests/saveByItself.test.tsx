// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { useSaveByItselfBlock } from '@/components/lego_blocks/hooks/shared/useSaveByItselfBlock'
import { setVaultGoneBlock } from '@/services/lego_blocks/units/vaultGoneBlock'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); act(() => setVaultGoneBlock(null)); vi.useRealTimers() })
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

/** A page that shows "saving" while it saves, as a note's does. */
function open(save: () => Promise<boolean>) {
  renderHook(() => {
    const [isSaving, setSaving] = useState(false)
    useSaveByItselfBlock({ wants: !isSaving, afterMs: 900, save: async () => {
      setSaving(true)
      try { return await save() } finally { setSaving(false) }
    } })
  })
}

it('tries again after a save that failed at once, later each time and never later than 30 s', async () => {
  const save = vi.fn(async () => false)
  open(save)
  await pass(900)
  expect(save).toHaveBeenCalledTimes(1)
  await pass(2_000)
  expect(save).toHaveBeenCalledTimes(2)
  await pass(4_000)
  expect(save).toHaveBeenCalledTimes(3)
  await pass(10 * 60_000)
  const before = save.mock.calls.length
  await pass(30_000)
  expect(save.mock.calls.length).toBeGreaterThan(before)
})

it('tries at once when the folder is there again, and when the person is back', async () => {
  const save = vi.fn(async () => false)
  open(save)
  act(() => setVaultGoneBlock('/old'))
  await pass(20_000)
  let before = save.mock.calls.length
  await act(async () => { setVaultGoneBlock(null) })
  expect(save).toHaveBeenCalledTimes(before + 1)
  before += 1
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  expect(save).toHaveBeenCalledTimes(before + 1)
})
