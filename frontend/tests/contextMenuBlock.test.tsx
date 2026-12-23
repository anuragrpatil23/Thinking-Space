// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import ContextMenuBlock from '@/components/lego_blocks/units/ui/ContextMenuBlock'

afterEach(cleanup)

it('stays open while its own list scrolls, and closes when the page does', () => {
  const onClose = vi.fn()
  const entries = Array.from({ length: 60 }, (_, i) => ({ key: String(i), label: `Chapter ${i}`, onClick: () => {} }))
  render(<ContextMenuBlock entries={entries} position={{ x: 10, y: 10 }} onClose={onClose} />)

  fireEvent.scroll(screen.getByRole('menu'))
  expect(onClose).not.toHaveBeenCalled()

  // The little scroll of the two-finger tap that opened it does not count.
  fireEvent.scroll(document.body)
  expect(onClose).not.toHaveBeenCalled()
  const later = performance.now() + 300
  const clock = vi.spyOn(performance, 'now').mockReturnValue(later)
  fireEvent.scroll(document.body)
  clock.mockRestore()
  expect(onClose).toHaveBeenCalledTimes(1)
})
