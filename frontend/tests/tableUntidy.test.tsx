// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, type DataTableColumnBlock } from '@/kit/UIKit'
import { copiedTableBlock } from '@/services/lego_blocks/units/tableCopyBlock'

// Rows nobody tidied: gaps, words among the figures, a wrong year, and rows that change under the pointer.

vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: false, isDesktopApp: true }) }))
// jsdom measures every box as zero, and nothing is drawn before the width is known.
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 900 })
afterEach(() => { cleanup(); localStorage.clear() })

// Made-up plants, nothing of anyone's.
interface Plant { id: string; name: string; bed: string; sown: string; kg: number | null }
const PLANTS: Plant[] = [
  { id: 'a', name: 'Tomato', bed: 'North', sown: '2026-03-02', kg: 4 },
  { id: 'b', name: 'Basil', bed: 'South', sown: '2026-03-20', kg: 1 },
  { id: 'c', name: 'Leek', bed: 'North', sown: '2026-05-01', kg: 3 },
]
const NEW: Plant = { id: 'z', name: 'Kale', bed: 'South', sown: '2026-05-09', kg: 9 }
const COLUMNS: Array<DataTableColumnBlock<Plant>> = [
  { key: 'name', header: 'Plant' }, { key: 'bed', header: 'Bed' }, { key: 'sown', header: 'Sown' }, { key: 'kg', header: 'Harvest', align: 'right' },
]
const table = (rows: Plant[], extra = {}) => <DataTableBlock rows={rows} columns={COLUMNS} rowKey={plant => plant.id} {...extra} />
const cell = (line: number, column: number) => document.querySelector(`tr[data-line="${line}"] > td[data-col="${column}"]`)!
const box = () => screen.getByRole('group', { name: /^Table:/ })
const copied = () => {
  let text = ''
  fireEvent.copy(box(), { clipboardData: { setData: (kind: string, value: string) => { if (kind === 'text/plain') text = value } } })
  return text
}

describe('what a cell shows and gives', () => {
  it('says yes and no, sets a comma between figures, and shows no "NaN"', () => {
    const rows = [{ id: '1', name: 'Fern', dry: true, years: [2024, 2025], share: NaN }, { id: '2', name: 'Moss', dry: false, years: [], share: 2 }]
    render(<DataTableBlock rows={rows} rowKey={row => row.id} columns={[{ key: 'name', header: 'Plant' }, { key: 'dry', header: 'Dry' }, { key: 'years', header: 'Years' }, { key: 'share', header: 'Share', formatValue: value => `${value} kg` }]} />)
    expect([0, 1].map(line => [1, 2, 3].map(column => cell(line, column).textContent))).toEqual([['Yes', '2024, 2025', '—'], ['No', '—', '2 kg']])
  })

  it('one cell alone is copied as its words: no quotes doubled, and not set in', () => {
    expect(copiedTableBlock([['5" pot']]).text).toBe('5" pot')
    expect(copiedTableBlock([['two\nlines']]).text).toBe('"two\nlines"')
    render(table([PLANTS[0]], { childrenOf: (plant: Plant) => (plant.id === 'a' ? [PLANTS[1], PLANTS[2]] : []) }))
    const press = (line: number, extra = {}) => { fireEvent.pointerDown(cell(line, 0), { button: 0, metaKey: true, ...extra }); fireEvent.pointerUp(cell(line, 0)) }
    press(1)
    expect(copied()).toBe('Basil')
    press(2, { metaKey: false, shiftKey: true })
    expect(copied()).toBe('    Basil\n    Leek')
  })
})
