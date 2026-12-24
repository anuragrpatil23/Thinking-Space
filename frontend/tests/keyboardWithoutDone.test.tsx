// @vitest-environment jsdom
// The blue ✓ over the keyboard is a word in the app, which outlives its page: every new page says how it is.
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useKeyboardWithoutDoneBlock } from '@/components/lego_blocks/hooks/shared/useKeyboardWithoutDoneBlock'

const said = vi.hoisted(() => [] as boolean[])
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ isCapacitorNative: () => true }))
vi.mock('@/services/lego_blocks/units/topChromeNativeBridgeBlock', () => ({ setKeyboardDoneShownBlock: async (shown: boolean) => { said.push(shown) } }))
afterEach(cleanup)

it('says it at the start, then with every change', () => {
  const { rerender } = renderHook(({ active }) => useKeyboardWithoutDoneBlock(active), { initialProps: { active: false } })
  expect(said).toEqual([true])
  rerender({ active: true })
  rerender({ active: false })
  expect(said).toEqual([true, false, true])
})
