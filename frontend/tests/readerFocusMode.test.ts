// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import { useReaderFocusModeBlock } from '@/components/lego_blocks/hooks/shared/useReaderFocusModeBlock'

const escape = () => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) })

it('Escape leaves full screen, but not while something nearer takes it, such as a note being written', () => {
  const { result, rerender } = renderHook(({ escapeIsTaken }) => useReaderFocusModeBlock({ escapeIsTaken }), { initialProps: { escapeIsTaken: true } })
  act(() => result.current.toggleFocusMode())
  escape()
  expect(result.current.focusMode).toBe(true)
  rerender({ escapeIsTaken: false })
  escape()
  expect(result.current.focusMode).toBe(false)
})
