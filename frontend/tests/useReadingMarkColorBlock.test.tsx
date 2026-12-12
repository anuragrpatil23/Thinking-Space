// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { READING_HIGHLIGHT_COLORS_BLOCK, useReadingMarkColorBlock } from '@/components/lego_blocks/hooks/shared/useReadingMarkColorBlock'

// The stored name must not change: it is the colour people already picked.
const KEY = 'thinkspc:reading-mark-color'
const [first, second] = READING_HIGHLIGHT_COLORS_BLOCK

beforeEach(() => localStorage.clear())

it('starts on the first colour and remembers the last one used', () => {
  const { result } = renderHook(() => useReadingMarkColorBlock())
  expect(result.current.colorKey).toBe(first.key)
  act(() => result.current.rememberColor(second.key))
  expect(result.current.colorKey).toBe(second.key)
  expect(localStorage.getItem(KEY)).toBe(second.key)
  expect(renderHook(() => useReadingMarkColorBlock()).result.current.colorKey).toBe(second.key)
})

it.each(['ink', 'no-such-colour'])('ignores a stored colour a highlight cannot have: %s', (stored) => {
  localStorage.setItem(KEY, stored)
  expect(renderHook(() => useReadingMarkColorBlock()).result.current.colorKey).toBe(first.key)
})
