import { expect, it } from 'vitest'
import { epubPagesBlock } from '@/services/lego_blocks/units/epubPagesBlock'

it('numbers a book without printed pages by its length, and ends on the last page', () => {
  const pages = epubPagesBlock(undefined)
  const at = (current: number, fraction: number) => pages.at({ fraction, location: { current, next: current + 1, total: 240 } })
  expect(at(0, 0.01)).toEqual({ label: '1', number: 1, total: 240 })
  expect(at(119, 0.5).number).toBe(120)
  expect(at(238, 1).number).toBe(240)
  expect(pages.at({}).total).toBe(0)
})

it('finds a page of such a book inside that page', () => {
  const pages = epubPagesBlock([])
  for (const page of [1, 120, 240]) {
    const { target } = pages.find(page, 240)
    expect('fraction' in target && Math.floor(target.fraction * 240) + 1).toBe(page)
  }
})

it('uses the printed pages where the book lists them, roman ones too', () => {
  const pages = epubPagesBlock([{ label: 'xii', href: 'p12' }, { label: '1', href: 'a' }, { label: '2', href: 'b' }, { label: '5', href: 'c' }])
  expect(pages.at({ pageItem: { label: 'xii' } })).toEqual({ label: 'xii', number: 0, total: 5 })
  expect(pages.at({ pageItem: { label: ' 2 ' } })).toEqual({ label: '2', number: 2, total: 5 })
  expect(pages.at({ pageItem: null }).label).toBe('xii')
  expect(pages.find(4, 5)).toEqual({ label: '2', target: { href: 'b' } })
  expect(pages.find(5, 5)).toEqual({ label: '5', target: { href: 'c' } })
})
