// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import ReadingMarkSelectionBarBlock, {
  shownHighlightColorsBlock,
} from '@/components/lego_blocks/units/ReadingMarkSelectionBarBlock'
import { READING_HIGHLIGHT_COLORS_BLOCK as COLORS } from '@/components/lego_blocks/hooks/shared/useReadingMarkColorBlock'

afterEach(cleanup)

const keys = (current: string) => shownHighlightColorsBlock(COLORS, current).map((color) => color.key)
const names = () => screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))

it('shows three colours, with the last one used always among them', () => {
  expect(keys('yellow')).toEqual(['yellow', 'green', 'blue'])
  expect(keys('blue')).toEqual(['yellow', 'green', 'blue'])
  expect(keys('pink')).toEqual(['yellow', 'green', 'pink'])
})

it('opens the rest below, keeps the selection for the second tap, and lets go on a tap elsewhere', () => {
  const onHighlight = vi.fn()
  const onInteract = vi.fn()
  render(
    <ReadingMarkSelectionBarBlock
      rect={new DOMRect(0, 300, 100, 20)}
      boundsTop={0}
      colors={COLORS}
      colorKey="pink"
      onHighlight={onHighlight}
      onCopy={() => {}}
      onInteract={onInteract}
    />,
  )
  expect(names()).toEqual(['Highlight yellow', 'Highlight green', 'Highlight pink', 'More colours', 'Copy'])

  fireEvent.click(screen.getByLabelText('More colours'))
  expect(onInteract.mock.lastCall![0]).toBeGreaterThan(900)
  expect(names()).toEqual([
    'Highlight yellow', 'Highlight green', 'Highlight pink', 'Highlight blue', 'Highlight red', 'Copy',
  ])

  fireEvent.click(screen.getByLabelText('Highlight red'))
  expect(onHighlight).toHaveBeenCalledWith('red')

  fireEvent.pointerDown(document.body)
  expect(onInteract).toHaveBeenLastCalledWith(0)
})
