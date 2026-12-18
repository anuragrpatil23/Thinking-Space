// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { WindowedRowsBlock, WINDOWED_ROWS_MIN } from '@/components/lego_blocks/units/WindowedRowsBlock'

afterEach(cleanup)

const makeRows = (count: number) =>
  Array.from({ length: count }, (_, i) => <div key={`row-${i}`} className="row" data-path={`p-${i}`}>{`Row ${i}`}</div>)

it('draws every row, with nothing added, under the threshold', () => {
  const { container } = render(<div><WindowedRowsBlock rows={makeRows(WINDOWED_ROWS_MIN - 1)} keepPaths={[]} /></div>)
  const box = container.firstElementChild!
  expect(box.children).toHaveLength(WINDOWED_ROWS_MIN - 1)
  expect(box.querySelector('[data-windowed-gap]')).toBeNull()
})

it('draws the first block, keeps the rest as spacers as tall as their rows, and the rows stay siblings', () => {
  const { container } = render(<div><WindowedRowsBlock rows={makeRows(1000)} keepPaths={[]} /></div>)
  const box = container.firstElementChild!
  expect(box.querySelectorAll('.row')).toHaveLength(100)
  const gaps = box.querySelectorAll<HTMLElement>(':scope > [data-windowed-gap]')
  expect(gaps).toHaveLength(1)
  expect(gaps[0].style.height).toBe(`${900 * 30}px`)
  expect(box.querySelector(':scope > .row[data-path="p-0"]')).not.toBeNull()
})

it('always draws the block holding a kept row, so focus and rename keep their row', () => {
  const { container } = render(<div><WindowedRowsBlock rows={makeRows(1000)} keepPaths={[null, 'p-750']} /></div>)
  const box = container.firstElementChild!
  expect(box.querySelector('[data-path="p-750"]')).not.toBeNull()
  expect(box.querySelector('[data-path="p-700"]')).not.toBeNull()
  expect(box.querySelector('[data-path="p-699"]')).toBeNull()
  expect(box.querySelectorAll('.row')).toHaveLength(200)
  expect(box.querySelectorAll(':scope > [data-windowed-gap]')).toHaveLength(2)
})
