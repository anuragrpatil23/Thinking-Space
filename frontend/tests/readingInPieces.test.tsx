// @vitest-environment jsdom
// A long note opens with what fits on the screen, and the rest follows while nothing else is asked for.
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { useDocumentReadingTextBlock } from '@/components/lego_blocks/hooks/shared/useDocumentReadingTextBlock'

const note = (words: string) => Array.from({ length: 300 }, (_, i) => `## Part ${i}\n\n${`${words} `.repeat(30)}\n\n`).join('')
const long = note('tide')
const base = { path: 'a.md', content: long as string | null, active: true, returnsToPlace: () => false, isProse: true, isEditing: false, isHtmlDoc: false, preserveNewlines: false, contentScrollRef: { current: null } }
const open = (props: Partial<typeof base> = {}) => renderHook((next: typeof base) => useDocumentReadingTextBlock(next), { initialProps: { ...base, ...props } })
const idle = () => act(() => { vi.advanceTimersToNextTimer() })

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

it('draws the first piece at once and one more at each idle moment, until all of it is there', () => {
  const { result } = open()
  expect(result.current.shownPieces).toHaveLength(1)
  expect(result.current.shownPieces[0].length).toBeLessThan(long.length / 3)
  expect(result.current.pendingFullRender).toBe(true)
  const first = result.current.shownPieces[0]
  idle()
  expect(result.current.shownPieces).toHaveLength(2)
  expect(result.current.shownPieces[0]).toBe(first)
  while (vi.getTimerCount() > 0) idle()
  expect(result.current.pendingFullRender).toBe(false)
  expect(result.current.shownPieces.join('')).toBe(long)
})

it('keeps all of a note that is being read when its text changes, so that its place stays', () => {
  const { result, rerender } = open()
  while (vi.getTimerCount() > 0) idle()
  rerender({ ...base, content: null })
  rerender({ ...base, content: long + long })
  expect(result.current.pendingFullRender).toBe(false)
  expect(result.current.shownPieces.join('')).toBe(long + long)
})

it('has all of the text at once after editing, and the first piece again for another note', () => {
  const { result, rerender } = open({ isEditing: true })
  rerender(base)
  expect(result.current.shownPieces.join('')).toBe(long)
  rerender({ ...base, path: 'b.md', content: note('sand') })
  expect(result.current.shownPieces).toHaveLength(1)
})

it('never cuts code, which has a view of its own', () => {
  const { result } = open({ path: 'a.py', isProse: false })
  expect(result.current.shownPieces).toEqual([long])
  expect(result.current.pendingFullRender).toBe(false)
})

it('is drawn whole at once when the reader is brought back to a place in it, and from the first piece the next time', () => {
  const { result, rerender } = open({ active: false })
  rerender({ ...base, returnsToPlace: () => true })
  expect(result.current.shownPieces.join('')).toBe(long)
  rerender(base)
  expect(result.current.pendingFullRender).toBe(false)
  rerender({ ...base, active: false })
  rerender(base)
  expect(result.current.shownPieces).toHaveLength(1)
})
