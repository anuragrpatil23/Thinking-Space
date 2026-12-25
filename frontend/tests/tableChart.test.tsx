// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, type DataTableColumnBlock } from '@/kit/UIKit'
import { firstTableChartBlock, isInTableChartBarBlock, settledTableChartBlock, tableChartBarNamesBlock, TABLE_CHART_COUNT_BLOCK, tableChartDataBlock, whyNotTableChartBlock, type TableChartChoiceBlock, type TableChartFieldBlock, type TableChartMeasureBlock } from '@/services/lego_blocks/units/tableChartBlock'
import { tableChartDotsBlock, tableChartSpreadBlock } from '@/services/lego_blocks/units/tableChartRowsBlock'
import { untilDrawnBlock } from './helpers/untilDrawnBlock'
// The chart's code is loaded when a chart is first opened. Here it is loaded with the test, whose waits are then for the chart alone.
import '@/components/lego_blocks/units/ui/DataTableChartBlock'
import '@/components/lego_blocks/units/ui/ScienceChartDrawnBlock'

vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: false, isDesktopApp: true }) }))
// jsdom measures every box as zero, and nothing is drawn before the width is known.
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 900 })
afterEach(() => { cleanup(); localStorage.clear() })

// Made-up plants, nothing of anyone's.
interface Plant { id: string; name: string; bed: string; state: string; sown: string; kg: number | null }
const PLANTS: Plant[] = [
  { id: 'a', name: 'Tomato', bed: 'North', state: 'Growing', sown: '2026-03-02', kg: 4 },
  { id: 'b', name: 'Basil', bed: 'South', state: 'Picked', sown: '2026-03-20', kg: 1 },
  { id: 'c', name: 'Leek', bed: 'North', state: 'Picked', sown: '2026-05-01', kg: 3 },
  { id: 'd', name: 'Kale', bed: 'South', state: 'Picked', sown: '2026-05-09', kg: null },
]
const field = (key: 'name' | 'bed' | 'state' | 'sown'): TableChartFieldBlock<Plant> => ({ key, name: key, isDate: key === 'sown', isName: key === 'name', of: plant => (key === 'sown' ? plant.sown.slice(0, 7) : plant[key]), say: value => value })
const kg: TableChartMeasureBlock<Plant> = { key: 'kg', name: 'Harvest', of: plant => plant.kg, say: String }
const count: TableChartMeasureBlock<Plant> = { key: TABLE_CHART_COUNT_BLOCK, name: 'Number of rows', say: String }
const choice: TableChartChoiceBlock = { x: ['bed'], y: ['kg'], split: null, how: 'sum', kind: 'stack' }

describe('the sums behind the chart', () => {
  it('adds up by one column and a colour, largest first; hiding a colour changes the totals and no order', () => {
    const given = { rows: PLANTS, x: [field('bed')], y: [kg, count], split: field('state'), how: 'sum' as const }
    const all = tableChartDataBlock(given)
    expect(all.series.map(one => one.key)).toEqual(['Picked', 'Growing'])
    expect(all.bars.map(bar => [bar.id, bar.values, bar.totals])).toEqual([['North', [[3, 4], [1, 1]], [7, 2]], ['South', [[1, 0], [2, 0]], [1, 2]]])
    const some = tableChartDataBlock({ ...given, off: new Set(['Growing']) })
    expect(some.bars.map(bar => [bar.id, bar.totals[0]])).toEqual([['North', 3], ['South', 1]])
  })

  it('leaves an empty amount out of an average, and puts one column within the other', () => {
    const { bars } = tableChartDataBlock({ rows: PLANTS, x: [field('bed'), field('state')], y: [kg], split: null, how: 'average' })
    expect(bars.map(bar => [bar.parts, bar.totals[0]])).toEqual([[['North', 'Growing'], 4], [['North', 'Picked'], 3], [['South', 'Picked'], 1]])
  })

  it('has no average for a month without amounts: a line must not fall to 0 there', () => {
    const { bars } = tableChartDataBlock({ rows: PLANTS, x: [field('sown')], y: [kg, count], split: null, how: 'average' })
    expect(bars.map(bar => [bar.id, bar.values, bar.totals])).toEqual([
      ['2026-03', [[2.5], [2]], [2.5, 2]], ['2026-04', [[null], [0]], [null, 0]], ['2026-05', [[3], [2]], [3, 2]],
    ])
  })

  it('keeps months in the order of time, with an empty one in its place', () => {
    const { bars } = tableChartDataBlock({ rows: PLANTS, x: [field('sown')], y: [kg], split: null, how: 'sum' })
    expect(bars.map(bar => [bar.id, bar.totals[0]])).toEqual([['2026-03', 5], ['2026-04', 0], ['2026-05', 3]])
  })

  it('draws the 25 largest of many and puts the others in one bar, all of them when asked; past seven colours the smallest are one', () => {
    const many = Array.from({ length: 100 }, (_, at): Plant => ({ ...PLANTS[0], name: `Plant ${at}`, state: `State ${at % 9}`, kg: at }))
    const given = { rows: many, x: [field('name')], y: [kg], split: field('state'), how: 'sum' as const }
    const { bars, left, series, rest } = tableChartDataBlock(given)
    expect([bars.length, left, bars[0].id, rest?.totals[0], rest?.count]).toEqual([25, 75, 'Plant 99', (74 * 75) / 2, 75])
    expect(series.map(one => one.label)).toEqual(['State 0', 'State 3', 'State 4', 'State 5', 'State 6', 'State 7', 'State 8', '2 others'])
    const all = tableChartDataBlock({ ...given, hasAll: true })
    expect([all.bars.length, all.left, all.rest]).toEqual([100, 0, null])
    // Thirty are still read at once: no bar of others for five.
    expect(tableChartDataBlock({ ...given, rows: many.slice(0, 30) }).bars).toHaveLength(30)
  })

  it('keeps a column\'s own order, and says in words what would look the same', () => {
    const ranked = { ...field('state'), rank: (plant: Plant) => (plant.state === 'Growing' ? 0 : 1) }
    expect(tableChartDataBlock({ rows: PLANTS, x: [ranked], y: [count], split: null, how: 'sum' }).bars.map(bar => bar.id)).toEqual(['Growing', 'Picked'])
    const rows = [{ ...PLANTS[0], name: 'a1' }, { ...PLANTS[0], name: 'a2' }, { ...PLANTS[0], name: 'b' }, { ...PLANTS[0], name: 'b' }]
    const x = [{ ...field('name'), say: (value: string) => (value.startsWith('a') ? 'Tomato' : 'Bean') }]
    const names = tableChartBarNamesBlock(tableChartDataBlock({ rows, x, y: [count], split: null, how: 'sum' }).bars, x, 'plants')
    expect([...names.values()]).toEqual([{ name: 'Bean', more: '2 plants' }, { name: 'Tomato', more: 'a1' }, { name: 'Tomato', more: 'a2' }])
  })

  it('gives a bar its rows back, without those of a hidden colour', () => {
    const x = [field('bed')]
    const { bars, series } = tableChartDataBlock({ rows: PLANTS, x, y: [kg], split: field('state'), how: 'sum' })
    const rowsOf = (off: string[]) => PLANTS.filter(row => isInTableChartBarBlock(row, bars[0], x, field('state'), series, new Set(off))).map(row => row.id)
    expect(rowsOf([])).toEqual(['a', 'c'])
    expect(rowsOf(['Growing'])).toEqual(['c'])
  })

  it('says why a way of drawing makes no sense, and takes the nearest that does', () => {
    const why = (kind: TableChartChoiceBlock['kind'], patch: Partial<TableChartChoiceBlock>, isTime = false, hasNegative = false) => whyNotTableChartBlock(kind, { choice: { ...choice, ...patch }, isTime, hasNegative })
    expect(why('line', {})).toBe('Choose only a date for the X axis')
    expect(why('share', {})).toBe('Choose a colour split first')
    expect(why('stack', { split: 'state', how: 'average' })).toBe('Averages do not add up')
    expect(why('area', {}, true, true)).toBe('Some amounts are below zero')
    expect(why('side', {})).toBe('Choose a colour split first')
    expect(why('stack', { how: 'average' })).toBeNull()
    expect(settledTableChartBlock({ ...choice, kind: 'line' }, false, false).kind).toBe('stack')
    expect(settledTableChartBlock({ ...choice, kind: 'area', split: 'state', how: 'average' }, true, false).kind).toBe('line')
  })

  it('opens with a column of a few values and another as colours', () => {
    expect(firstTableChartBlock(PLANTS, ['name', 'bed', 'state', 'sown'].map(key => field(key as 'bed')), [kg, count])).toEqual({ x: ['bed'], y: ['kg'], split: 'state', how: 'sum', kind: 'stack' })
  })

  it('never opens with free text or a column where nearly every row differs, when another repeats', () => {
    const text = (key: string, of: (at: number) => string, isDate = false): TableChartFieldBlock<number> => ({ key, name: key, isDate, isName: key === 'name', of, say: value => value })
    const rows = Array.from({ length: 17 }, (_, at) => at)
    const counts = [{ key: TABLE_CHART_COUNT_BLOCK, name: 'Number of rows', say: String }]
    const name = text('name', at => `n${at}`)
    const story = text('story', at => `The same long sentence told in ${at % 4} different ways`)
    const code = text('code', at => `c${at % 12}`)
    const state = text('state', at => ['Open', ''][at % 2])
    const month = text('month', at => `2026-0${1 + at % 5}`, true)
    expect(firstTableChartBlock(rows, [name, story, code, state, month], counts)).toMatchObject({ x: ['state'], split: null })
    expect(firstTableChartBlock(rows, [name, story, month, state], counts)).toMatchObject({ x: ['month'], split: 'state' })
    expect(firstTableChartBlock(rows, [name, story, code], counts).x).toEqual(['code'])
    expect(firstTableChartBlock(rows, [name, story], counts).x).toEqual(['story'])
  })
})

const COLUMNS: Array<DataTableColumnBlock<Plant>> = [
  { key: 'name', header: 'Plant' }, { key: 'bed', header: 'Bed' }, { key: 'state', header: 'State' }, { key: 'sown', header: 'Sown' },
  { key: 'kg', header: 'Harvest', align: 'right', formatValue: value => `${value} kg` },
]
const names = () => [...document.querySelectorAll('tbody tr[data-line]')].map(row => row.querySelector('td')?.textContent)

describe('DataTableBlock: the chart on its other side', () => {
  it('opens from a heading, and a bar goes back to the table with its rows', async () => {
    render(<DataTableBlock rows={PLANTS} columns={COLUMNS} rowKey={plant => plant.id} />)
    fireEvent.click(screen.getByRole('button', { name: /^Bed: sort/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Chart this column' }))
    await untilDrawnBlock(() => expect(screen.getByRole('heading', { name: 'Harvest by bed' })).toBeTruthy())
    const why = within(screen.getByRole('group', { name: 'Drawn as' })).getByRole('button', { name: /^Line/ })
    expect(why.getAttribute('aria-disabled')).toBe('true')
    expect(why.title).toBe('Choose only a date for the X axis')
    fireEvent.click(screen.getByRole('button', { name: 'North: 7 kg' }))
    await waitFor(() => expect(names()).toEqual(['Tomato', 'Leek']))
    fireEvent.click(screen.getByRole('button', { name: 'Clear the filter on From the chart' }))
    expect(names()).toHaveLength(4)
  })

  it('writes each bar\'s own total over it, in the middle of its bar as its name is under it', async () => {
    const { container } = render(<DataTableBlock rows={PLANTS} columns={COLUMNS} rowKey={plant => plant.id} />)
    fireEvent.click(screen.getByRole('button', { name: /^Bed: sort/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Chart this column' }))
    const labels = await untilDrawnBlock(() => {
      const found = [...container.querySelectorAll<SVGTextElement>('.ltm-science text.science-value')]
      expect(found).toHaveLength(2)
      return found
    })
    expect(labels.map(label => label.textContent)).toEqual(['7 kg', '1 kg'])
    const at = (words: string) => [...container.querySelectorAll('.ltm-science text')].find(text => text.textContent === words)?.getAttribute('x')
    expect(labels.map(label => label.getAttribute('transform')!.match(/[\d.]+/)![0])).toEqual([at('North'), at('South')])
  })

  it('has no chart inside something of the page\'s own, or where the page says so', () => {
    for (const extra of [{ bare: true }, { chart: false }]) {
      render(<DataTableBlock rows={PLANTS} columns={COLUMNS} rowKey={plant => plant.id} {...extra} />)
      fireEvent.click(screen.getByRole('button', { name: /^Bed: sort/ }))
      expect(screen.queryByRole('button', { name: 'Chart this column' })).toBeNull()
      cleanup()
    }
  })
})

describe('the rows themselves, drawn', () => {
  const height: TableChartMeasureBlock<Plant> = { key: 'height', name: 'Height', of: plant => plant.name.length * 10, say: String }

  it('has a dot for each row with both amounts, among the colours that are shown', () => {
    const series = [{ key: 'Picked', label: 'Picked' }, { key: 'Growing', label: 'Growing' }]
    const given = { rows: PLANTS, x: kg, y: height, name: field('name'), split: field('state'), series }
    expect(tableChartDotsBlock({ ...given, off: new Set() }).map(dot => [dot.name, dot.group, dot.x, dot.y])).toEqual([['Tomato', 'Growing', 4, 60], ['Basil', 'Picked', 1, 50], ['Leek', 'Picked', 3, 40]])
    expect(tableChartDotsBlock({ ...given, off: new Set(['Picked']) }).map(dot => dot.name)).toEqual(['Tomato'])
  })

  it('spreads an amount by a column, all together by the one that names the rows, and says how many are left out', () => {
    expect(tableChartSpreadBlock(PLANTS, kg, field('bed'), 'plants')).toEqual({ groups: [{ name: 'North', values: [4, 3] }, { name: 'South', values: [1] }], left: 0, without: 1 })
    expect(tableChartSpreadBlock(PLANTS, kg, field('name'), 'plants').groups).toEqual([{ name: 'All plants', values: [4, 1, 3] }])
    const many = Array.from({ length: 30 }, (_, at): Plant => ({ ...PLANTS[0], bed: `Bed ${at % 10}`, kg: at }))
    expect(tableChartSpreadBlock(many, kg, field('bed'), 'plants')).toMatchObject({ left: 2 })
  })

  it('says why they make no sense, and falls back when the choices change', () => {
    const why = (kind: TableChartChoiceBlock['kind'], patch: Partial<TableChartChoiceBlock>, isTime = false, rows = 50) => whyNotTableChartBlock(kind, { choice: { ...choice, ...patch }, isTime, hasNegative: false, rows })
    expect(why('dots', {})).toContain('two amounts')
    expect(why('dots', { y: ['kg', TABLE_CHART_COUNT_BLOCK] })).toContain('two amounts')
    expect(why('dots', { y: ['kg', 'height'] })).toBeNull()
    expect(why('dots', { y: ['kg', 'height'] }, false, 3000)).toContain('2,000')
    expect(why('spread', {})).toBeNull()
    expect(why('spread', {}, false, 4)).toContain('12 rows')
    expect(why('many', { split: 'state' })).toContain('date')
    expect(why('many', { split: 'state', how: 'average' }, true)).toBeNull()
    expect(settledTableChartBlock({ ...choice, kind: 'dots' }, false, false, 50).kind).toBe('stack')
    expect(settledTableChartBlock({ ...choice, kind: 'many' }, true, false, 50).kind).toBe('line')
  })

  it('draws dots in the table, and a pressed kind stays while it fits', async () => {
    const rows = PLANTS.map((plant, at) => ({ ...plant, kg: at + 1, height: at * 10 }))
    const columns: Array<DataTableColumnBlock<(typeof rows)[number]>> = [{ key: 'name', header: 'Plant' }, { key: 'bed', header: 'Bed' }, { key: 'kg', header: 'Harvest' }, { key: 'height', header: 'Height' }]
    const { container } = render(<DataTableBlock rows={rows} columns={columns} rowKey={row => row.id} />)
    fireEvent.click(screen.getByRole('button', { name: /^Bed: sort/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Chart this column' }))
    const drawnAs = await screen.findByRole('group', { name: 'Drawn as' })
    fireEvent.click(within(screen.getByRole('group', { name: 'Y axis' })).getByText('Height'))
    fireEvent.click(within(drawnAs).getByText('Dots'))
    await waitFor(() => expect(container.querySelectorAll('.ltm-science svg circle').length).toBeGreaterThanOrEqual(4))
    expect(screen.getByText('Height against harvest')).toBeTruthy()
    fireEvent.click(within(screen.getByRole('group', { name: 'Y axis' })).getByText('Height'))
    expect(within(drawnAs).getByText('Bars').closest('button')!.getAttribute('aria-pressed')).toBe('true')
  })
})
