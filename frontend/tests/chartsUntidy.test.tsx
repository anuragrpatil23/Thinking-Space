// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, NumberGridBlock, ScienceChartBlock, type DataTableColumnBlock, type ScienceChartPropsBlock } from '@/kit/UIKit'
import { numberGridChangeBlock, whyNotNumberGridChartBlock } from '@/services/lego_blocks/units/numberGridChartBlock'
import { tableChartSpreadBlock } from '@/services/lego_blocks/units/tableChartRowsBlock'
import '@/components/lego_blocks/units/ui/DataTableChartBlock'
import '@/components/lego_blocks/units/ui/ScienceChartDrawnBlock'

// Charts of rows nobody tidied: thousands, gaps, one value alone, names longer than the page. All made up.
vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: false, isDesktopApp: true }) }))
let wide = 900
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => wide })
  window.matchMedia ??= vi.fn().mockReturnValue({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })
  window.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
})
afterEach(() => { cleanup(); localStorage.clear(); wide = 900 })

const LONG = 'The very tall climbing bean from the far corner of the lower garden that nobody ever remembered to label'
const drawn = async (props: ScienceChartPropsBlock) => {
  const { container } = render(<ScienceChartBlock {...props} />)
  await waitFor(() => expect(container.querySelector('.ltm-science svg')).toBeTruthy(), { timeout: 10_000 })
  return container
}
const keys = (container: HTMLElement) => [...container.querySelectorAll('.science-key')].map(text => [...text.childNodes].filter(node => node.nodeType === 3).map(node => node.textContent).join(''))
const isWhole = (container: HTMLElement) => [...container.querySelectorAll('svg *')].every(part => [...part.attributes].every(({ value }) => !/NaN|Infinity/.test(value)))

interface Plant { id: string; name: string; bed: string; sown: string | null; kg: number | null; cost: number | null }
const plants = (count: number, over: (at: number) => Partial<Plant> = () => ({})) => Array.from({ length: count }, (_, at): Plant => ({ id: `p${at}`, name: `Plant ${at}`, bed: ['North', 'South'][at % 2], sown: `2026-0${1 + (at % 6)}-02`, kg: at, cost: at % 7, ...over(at) }))
const COLUMNS: Array<DataTableColumnBlock<Plant>> = [{ key: 'name', header: 'Plant' }, { key: 'bed', header: 'Bed' }, { key: 'sown', header: 'Sown' }, { key: 'kg', header: 'Harvest' }, { key: 'cost', header: 'Cost' }]
const chartOf = async (rows: Plant[], ...presses: Array<[string, string]>) => {
  const { container } = render(<DataTableBlock rows={rows} columns={COLUMNS} rowKey={row => row.id} tools />)
  fireEvent.click(screen.getByRole('button', { name: /^Bed: sort/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Chart this column' }))
  await screen.findByRole('group', { name: 'Drawn as' }, { timeout: 10_000 })
  for (const [group, words] of presses) fireEvent.click(within(screen.getByRole('group', { name: group })).getByText(words))
  return container
}

describe('a table and its chart', () => {
  it('a long table draws no more of its rows behind the chart than it did before it', async () => {
    const container = await chartOf(plants(1500))
    expect(container.querySelectorAll('tr[data-line]').length).toBeLessThan(100)
    fireEvent.click(screen.getAllByRole('button', { name: 'Table' })[0])
    await waitFor(() => expect(container.querySelectorAll('tr[data-line]').length).toBeGreaterThan(20))
  })

  it('says how many rows a spread leaves out, and speaks of a line only where there is one', async () => {
    await chartOf(plants(20, at => (at < 3 ? { kg: null } : {})), ['Drawn as', 'Spread'])
    expect(await screen.findByText(/Without an amount, not drawn: 3\./)).toBeTruthy()
    cleanup()
    localStorage.clear()
    await chartOf(plants(20, at => (at < 2 ? {} : { kg: null })), ['Y axis', 'Cost'], ['Drawn as', 'Dots'])
    expect((await screen.findByText(/^A dot for each row\./)).textContent).toBe('A dot for each row. Left out, without both amounts: 18.')
  })

  it('many small says what has no date', async () => {
    await chartOf(plants(30, at => (at === 4 ? { sown: null, kg: 4 } : {})), ['X axis', 'Sown (month)'], ['X axis', 'Bed'], ['Split by colour', 'Bed'], ['Drawn as', 'Many small'])
    expect(await screen.findByText('Without a date, not drawn: 4')).toBeTruthy()
  })

  it('a spread by months has what has no month at its end', () => {
    const measure = { key: 'kg', name: 'Harvest', of: (row: Plant) => row.kg, say: String }
    const month = { key: 'sown', name: 'Sown', isDate: true, isName: false, of: (row: Plant) => row.sown?.slice(0, 7) ?? '', say: (value: string) => value }
    expect(tableChartSpreadBlock(plants(4, at => (at === 0 ? { sown: null } : {})), measure, month, 'plants').groups.map(group => group.name)).toEqual(['2026-02', '2026-03', '2026-04', '(Blanks)'])
  })
})

describe('the scientific charts with long names and lone values', () => {
  const values = Array.from({ length: 20 }, (_, at) => at)
  it('a spread shortens a long name and keeps the whole of it for the pointer; one value alone has an axis', async () => {
    const container = await drawn({ kind: 'spread', measure: { name: 'Harvest' }, groups: [{ name: LONG, values }, { name: 'North', values }] })
    expect(keys(container)[0]).toMatch(/^The very.*….*label$/)
    expect([...container.querySelectorAll('title')].map(one => one.textContent)).toContain(LONG)
    cleanup()
    const lone = await drawn({ kind: 'spread', measure: { name: 'Harvest' }, groups: [{ name: 'North', values: [5] }] })
    expect(isWhole(lone)).toBe(true)
    expect(lone.querySelectorAll('.science-number').length).toBeGreaterThan(1)
  })

  it('small charts keep a long name to their own width, and draw a point that is alone', async () => {
    const one = (name: string) => ({ name, lines: [{ name, points: [{ x: 1, value: 3 }] }] })
    const container = await drawn({ kind: 'many', x: { name: 'Month', isWhole: true, range: [1, 1] }, y: { name: 'Harvest' }, charts: [one(LONG), one('North')] })
    expect(keys(container)[0]).toContain('…')
    expect(isWhole(container)).toBe(true)
    // For each: the mark beside its amount, and the point
    expect(container.querySelectorAll('.science-press circle').length).toBeGreaterThan(2)
  })

  it('a long name beside or under the lines leaves its amount in sight', async () => {
    for (const width of [900, 340]) {
      wide = width
      const container = await drawn({ kind: 'lines', x: { name: 'Year', isWhole: true }, y: { name: 'Harvest' }, lines: [LONG, 'North'].map((name, at) => ({ name, points: [1, 2, 3].map(x => ({ x, value: x * (at + 1) })) })) })
      expect(keys(container).some(name => name.includes('…'))).toBe(true)
      for (const amount of container.querySelectorAll('text.science-value')) expect(Number(amount.getAttribute('x'))).toBeLessThan(width - 30)
      cleanup()
    }
  })
})

describe('a grid of figures as a chart', () => {
  const columns = ['2026', '2025', '2024'].map(year => ({ key: year, label: year, name: year }))
  it('what was only left out in the year before is not new', async () => {
    const { container } = render(<NumberGridBlock columns={columns} rows={[{ key: 'a', label: 'Lamps', cells: [4, null, 3] }, { key: 'b', label: 'Wicks', cells: [4, null, null] }]} chart={{ id: 'made-up', format: value => `$${value}B`, isNewestFirst: true }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Comparison' }))
    await waitFor(() => expect(container.textContent).toContain('none in 2025'), { timeout: 10_000 })
    expect(container.textContent).toContain('new')
  })
  it('a change of next to nothing has no sign, and says when the year it is held against is not there', () => {
    expect(numberGridChangeBlock(1000, 999, String)).toBe('0% from 1000')
    const places = [{ key: 'a', name: 'Q1' }, { key: 'b', name: 'Q2', before: 'gone' }]
    expect(whyNotNumberGridChartBlock('compare', { key: '', name: '', isParts: false, rows: [] }, places)).toBe('The column it is compared with is not shown')
  })
})
