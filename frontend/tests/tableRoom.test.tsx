// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, TableBarBlock, type DataTableColumnBlock } from '@/kit/UIKit'

const layoutOf = vi.hoisted(() => ({ isPhone: false }))
vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: layoutOf.isPhone, isDesktopApp: true }) }))

// jsdom lays nothing out: the frame's room and a row's height are said here.
const size = { width: 0, height: 0 }
const real = {
  width: Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')!,
  height: Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')!,
  offset: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!,
}
beforeEach(() => {
  Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get: () => size.width })
  Object.defineProperty(Element.prototype, 'clientHeight', { configurable: true, get: () => size.height })
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return this.tagName === 'TR' ? 28 : this.tagName === 'THEAD' ? 38 : 0 } })
})
afterEach(() => {
  cleanup(); localStorage.clear(); layoutOf.isPhone = false
  Object.defineProperty(Element.prototype, 'clientWidth', real.width)
  Object.defineProperty(Element.prototype, 'clientHeight', real.height)
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', real.offset)
})

interface Bed { id: string; kg: number; share: string }
const BEDS: Bed[] = Array.from({ length: 14 }, (_, at) => ({ id: `bed ${at}`, kg: at, share: `${at}%` }))
const COLUMNS: Array<DataTableColumnBlock<Bed>> = [
  { key: 'id', header: 'Bed', width: '80px' },
  { key: 'share', header: 'Share', needs: 380 },
  { key: 'kg', header: 'Harvest', align: 'right', needs: 230 },
]
const table = (extra = {}) => <DataTableBlock rows={BEDS} columns={COLUMNS} rowKey={bed => bed.id} {...extra} />
const headings = () => [...document.querySelectorAll('th')].map(cell => cell.textContent)
const box = () => document.querySelector<HTMLElement>('.ltm-table-scroll')!
const lineOf = (words: string) => screen.getByText(words).closest('tr')!

describe('a table in the room it is given', () => {
  it('leaves out the columns that need more, the most demanding first', () => {
    Object.assign(size, { width: 500 })
    render(table())
    expect(headings()).toEqual(['Bed', 'Share', 'Harvest'])
    cleanup(); size.width = 300
    render(table())
    expect(headings()).toEqual(['Bed', 'Harvest'])
    cleanup(); size.width = 200
    render(table())
    expect(headings()).toEqual(['Bed'])
  })

  it('leaves them all while it is not laid out', () => {
    size.width = 0
    render(table())
    expect(headings()).toHaveLength(3)
  })

  it('fills its place and ends on a whole row, the headings counted', () => {
    Object.assign(size, { width: 500, height: 200 })
    render(table({ maxHeight: 'fill' }))
    expect(box().style.maxHeight).toBe(`${38 + 5 * 28}px`)
    cleanup()
    render(table({ maxHeight: 'fill', compact: true }))
    expect(box().style.maxHeight).toBe(`${7 * 28}px`)
  })
})

describe('a compact table', () => {
  it('is pressed whole, has no tools, and its headings are only heard', () => {
    size.width = 500
    const open = vi.fn()
    render(table({ compact: true, onRowClick: open }))
    expect(document.querySelector('thead')!.className).toBe('sr-only')
    expect(headings()).toEqual(['Bed', 'Share', 'Harvest'])
    expect(document.querySelectorAll('button, input')).toHaveLength(0)
    expect(document.querySelectorAll('col')[0].getAttribute('style')).toContain('80px')
    fireEvent.click(screen.getByText('3%'))
    expect(open).toHaveBeenCalledWith(BEDS[3])
  })

  it('stays rows on a phone, high enough for a finger', () => {
    layoutOf.isPhone = true
    render(table({ compact: true, onRowClick: () => undefined }))
    expect(document.querySelector('[data-table-card]')).toBeNull()
    expect(document.querySelector('tbody td')!.className).toContain('h-11')
  })
})

describe('a line under a row', () => {
  it('is only there where it says something', () => {
    const Note = ({ bed }: { bed: Bed }) => (bed.kg === 1 ? <>Water it</> : null)
    render(table({ rowNote: (bed: Bed) => <Note bed={bed} /> }))
    const notes = [...document.querySelectorAll('.ltm-table-note')]
    expect(notes.filter(note => note.matches(':empty'))).toHaveLength(BEDS.length - 1)
    // What is empty is taken away by its row's own class: jsdom reads no stylesheet.
    expect(notes[0].closest('tr')!.className).toContain(':empty)]:hidden')
    expect(notes[1].textContent).toBe('Water it')
  })
})

describe('a table without headings', () => {
  it('keeps its card and lines, with nothing to press where the headings would be', () => {
    render(table({ headings: false, cells: false }))
    expect(document.querySelector('thead')!.className).toBe('sr-only')
    expect(document.querySelectorAll('thead button')).toHaveLength(0)
    expect(lineOf('bed 1').className).toContain('border-t')
  })

  it('can be cards on a phone though its rows are pressed whole', () => {
    layoutOf.isPhone = true
    const open = vi.fn()
    render(table({ cells: false, phone: 'cards', onRowClick: open }))
    fireEvent.click(document.querySelector('[data-table-card]')!)
    expect(open).toHaveBeenCalledWith(BEDS[0])
  })
})

describe('a card\'s corner on a phone', () => {
  it('says what a figure is, unless the tab chose the column for it', () => {
    layoutOf.isPhone = true
    render(table())
    const card = () => document.querySelectorAll('[data-table-card]')[3].textContent
    expect(card()).toContain('Harvest3')
    cleanup()
    render(table({ columns: COLUMNS.map(column => (column.key === 'kg' ? { ...column, phoneCorner: true } : column)) }))
    expect(card()).not.toContain('Harvest')
  })

  it('adds nothing to a cell the tab drew itself', () => {
    layoutOf.isPhone = true
    render(table({ columns: COLUMNS.map(column => (column.key === 'kg' ? { ...column, cell: (bed: Bed) => <b>{bed.kg} kg</b> } : column)) }))
    expect(document.querySelectorAll('[data-table-card]')[3].textContent).not.toContain('Harvest')
  })
})

describe('rows that open nothing', () => {
  const some = { rowOpens: (bed: Bed) => bed.kg > 0 }
  it.each([['whole rows', { cells: false }, false], ['cells', {}, false], ['cards', {}, true]])('do not open, among others that do: %s', (_, extra, isPhone) => {
    layoutOf.isPhone = isPhone
    const open = vi.fn()
    render(table({ ...some, ...extra, onRowClick: open }))
    fireEvent.click(isPhone ? lineOf('bed 0') : screen.getByText('bed 0'))
    expect(open).not.toHaveBeenCalled()
    fireEvent.click(isPhone ? lineOf('bed 1') : screen.getByText('bed 1'))
    expect(open).toHaveBeenCalledWith(BEDS[1])
  })

  it('are not stopped at by the Tab key and do not light up', () => {
    render(table({ ...some, cells: false, onRowClick: () => undefined }))
    expect(lineOf('bed 0').tabIndex).toBe(-1)
    expect(lineOf('bed 0').className).not.toContain('hover:')
    expect(lineOf('bed 1').tabIndex).toBe(0)
  })
})

describe('a bar in a cell', () => {
  it('is as long as its row is large, and a part can be pressed without opening the row', () => {
    const open = vi.fn()
    const pick = vi.fn()
    const parts = [{ key: 'a', size: 30, color: 'red', title: 'Basil · 30 kg', onClick: pick }, { key: 'b', size: 10, color: 'blue' }]
    render(table({ cells: false, onRowClick: open, columns: [{ key: 'bar', header: 'Bar', cell: (bed: Bed) => bed.kg === 1 && <TableBarBlock parts={parts} most={80} /> }] }))
    const part = screen.getByRole('button', { name: 'Basil · 30 kg' })
    expect(part.style.width).toBe('75%')
    expect(part.parentElement!.style.width).toBe('50%')
    fireEvent.click(part)
    expect(pick).toHaveBeenCalledOnce()
    expect(open).not.toHaveBeenCalled()
  })

  it('draws nothing for a largest row of nothing', () => {
    const { container } = render(<TableBarBlock parts={[{ key: 'a', size: 0, color: 'red' }]} most={0} track />)
    expect(container.querySelector<HTMLElement>('.flex')!.style.width).toBe('0%')
  })
})
