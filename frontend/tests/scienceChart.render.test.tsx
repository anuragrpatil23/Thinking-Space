// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ScienceChartBlock, type ScienceChartPropsBlock } from '@/kit/UIKit'

// jsdom measures every box as zero, and nothing is drawn before the width is known.
let wide = 900
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => wide })
  window.matchMedia ??= vi.fn().mockReturnValue({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })
})
afterEach(() => { cleanup(); localStorage.clear(); wide = 900 })

const show = async (props: ScienceChartPropsBlock) => {
  const { container } = render(<ScienceChartBlock {...props} />)
  await vi.waitFor(() => expect(container.querySelector('.ltm-science svg, .ltm-science > p')).toBeTruthy(), { timeout: 10_000 })
  return container
}
const steps = [1, 10, 100, 1000]
const LINES: ScienceChartPropsBlock = {
  kind: 'lines', title: 'New learns more', x: { name: 'Steps' }, y: { name: 'Loss' }, runWord: 'seeds',
  lines: [['Base', 0], ['New', -0.5]].map(([name, off]) => ({ name: name as string, isBaseline: name === 'Base', points: steps.map((x, at) => ({ x, runs: [3 - at * 0.4, 3.1 - at * 0.4, 2.9 - at * 0.4].map(value => value + (off as number)) })) })),
}

describe('ScienceChartBlock', () => {
  it('names itself, its lines with their last amounts, and what the marks mean', async () => {
    const container = await show(LINES)
    expect(container.querySelector('svg[aria-label^="New learns more"]')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Base, 1.80' })).toBeTruthy()
    expect(container.textContent).toContain('Line: mean of 3 seeds. Band: 95% interval of the mean.')
  })

  it('has its two buttons on a page\'s own card: what it is drawn on, and copying, which says why there is no picture', async () => {
    const table = { table: <p>Ours</p>, isTable: true, onTurn: () => {} }
    const day = Date.UTC(2026, 0, 1)
    const time: ScienceChartPropsBlock = { kind: 'time', bare: 'titled', title: 'Price', y: { name: 'Price' }, lines: [{ key: 'price', name: 'Price', points: [{ at: day, value: 1 }, { at: day + 864e5, value: 2 }] }] }
    const container = await show(time)
    fireEvent.click(screen.getByRole('button', { name: 'Drawn on' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Night' }))
    expect(container.querySelector('.ltm-science')?.classList.contains('dark')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
    expect(screen.getByRole<HTMLButtonElement>('menuitem', { name: 'Copy the picture' }).disabled).toBe(false)
    cleanup()
    render(<ScienceChartBlock {...time} turn={table} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Copy' }))
    expect(screen.getByRole<HTMLButtonElement>('menuitem', { name: 'Copy the picture' }).disabled).toBe(true)
    expect(screen.getByText('The table is shown, not the chart')).toBeTruthy()
    expect(screen.getByRole<HTMLButtonElement>('menuitem', { name: 'Copy the numbers' }).disabled).toBe(false)
  })

  it('stands bars before the row that is picked, marked days and weeks, and stripes a series', async () => {
    const grey = { light: '#888888', dark: '#999999' }
    const container = await show({
      kind: 'bars', layout: 'stack', isTime: true, bare: true, title: 'Hours', measure: { name: 'Hours' },
      series: [{ key: 'own', name: 'Own' }, { key: 'agents', name: 'Agents', isHatched: true }],
      rows: ['Mon', 'Tue', 'Wed'].map(day => ({ key: day, name: day, values: [2, 1] })),
      picked: 'Tue', guides: [{ row: 'Wed', color: grey, isDashed: true }], spans: [{ from: 'Mon', to: 'Tue', label: 'Week 1', isShaded: true }],
    })
    expect(screen.getByText('Week 1')).toBeTruthy()
    expect(container.querySelectorAll('path[stroke-dasharray], path[style*="dasharray"]')).toHaveLength(1)
    expect(container.querySelectorAll('.science-bar[style*="-series-1"]')).toHaveLength(3)
    expect(container.querySelectorAll('rect[style*="--info"]')).toHaveLength(1)
    expect([...container.querySelectorAll('.science-value')].map(one => one.textContent)).toEqual(['3', '3', '3'])
  })

  it('leaves a hair between the pieces of a pile, but not where the bars are thin', async () => {
    // Where the first piece ends, and the second begins.
    const meet = async (days: number) => {
      const container = await show({
        kind: 'bars', layout: 'stack', isTime: true, bare: true, title: 'Hours', measure: { name: 'Hours' },
        series: [{ key: 'a', name: 'A' }, { key: 'b', name: 'B' }],
        rows: Array.from({ length: days }, (_, at) => ({ key: `${at}`, name: `${at}`, values: [2, 2] })),
      })
      const [first, second] = [...container.querySelectorAll('path.science-bar')].map(one => one.getAttribute('d')!)
      const out = Number(/V([\d.]+)/.exec(first)![1]) - Number(/^M[\d.]+ ([\d.]+)/.exec(second)![1])
      cleanup()
      return out
    }
    expect(await meet(10)).toBeCloseTo(1)
    expect(await meet(180)).toBeCloseTo(0)
  })

  it('writes no total over a bar that stands at another amount', async () => {
    const container = await show({
      kind: 'bars', layout: 'stack', isTime: true, bare: true, title: 'Hours', measure: { name: 'Hours' },
      series: [{ key: 'a', name: 'A' }, { key: 'b', name: 'B' }],
      rows: [{ key: 'Mon', name: 'Mon', values: [2, 2], total: 2 }, { key: 'Tue', name: 'Tue', values: [1, 1] }],
    })
    expect(container.querySelectorAll('.science-value')).toHaveLength(0)
  })

  it('leaves the title to a card whose tab says it', async () => {
    const container = await show({ ...LINES, bare: 'tabbed', choices: <button type="button">1Y</button> })
    expect(container.querySelector('h3')).toBeNull()
    expect(screen.getByRole('button', { name: '1Y' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy()
  })

  it('changes to a log scale by pressing the axis, and to differences', async () => {
    const container = await show(LINES)
    fireEvent.click(screen.getByRole('button', { name: /^Steps: linear scale/ }))
    expect(screen.getByRole('button', { name: /^Steps: log scale/ })).toBeTruthy()
    fireEvent.click(screen.getByText('Difference from Base'))
    expect(container.textContent).toContain('Loss minus Base')
    expect(screen.getByRole('button', { name: 'New, −0.500' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Base,/ })).toBeNull()
  })

  it('is read with the arrow keys', async () => {
    const container = await show(LINES)
    const chart = container.querySelector<SVGSVGElement>('.ltm-science > svg')!
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    expect(container.querySelector('.bg-popover')?.textContent).toContain('100 steps')
    fireEvent.keyDown(chart, { key: 'Escape' })
    expect(container.querySelector('.bg-popover')).toBeNull()
  })

  it('compares with the baseline, and with another row that is pressed', async () => {
    const rows = [['Base', 9], ['New', 31], ['Same', 10]].map(([name, value]) => ({ key: name as string, name: name as string, value: value as number, of: 60, isBaseline: name === 'Base' }))
    const container = await show({ kind: 'compare', measure: { name: 'Right' }, rows: [...rows, { key: 'none', name: 'Later', value: null, none: 'not run' }] })
    expect(container.textContent).toContain('+37')
    expect(container.textContent).toContain('not run')
    expect(container.textContent).toContain('10 of 60')
    fireEvent.click(screen.getByRole('button', { name: /^New:/ }))
    expect(container.textContent).toContain('Compared with New')
    expect(container.textContent).toContain('−37')
  })

  it('stands parts inside their whole, is read with the arrow keys and pressed, and has a share view only where wholes differ', async () => {
    const onPick = vi.fn()
    const wholes = [['Old', 100], ['New', 50]].map(([name, whole]) => ({ key: name as string, name: name as string, whole: whole as number, parts: { right: 20, wrong: 25 } }))
    const parts = [{ key: 'right', name: 'Right' }, { key: 'wrong', name: 'Wrong' }]
    const container = await show({ kind: 'parts', measure: { name: 'Questions' }, parts, rest: 'not asked', wholes, onPick })
    const chart = container.querySelector<SVGSVGElement>('.ltm-science > svg')!
    expect(container.textContent).toContain('40%')
    fireEvent.keyDown(chart, { key: 'ArrowRight' })
    fireEvent.keyDown(chart, { key: 'ArrowRight' })
    expect(container.querySelector('.bg-popover')?.textContent).toMatch(/New.*Right.*40%.*20 of 50.*Wrong.*25.*not asked.*5/)
    fireEvent.keyDown(chart, { key: 'Enter' })
    expect(onPick).toHaveBeenCalledWith(wholes[1])
    fireEvent.click(screen.getByText('Share'))
    expect(container.textContent).toContain('100%')
    cleanup()
    await show({ kind: 'parts', measure: { name: 'Questions' }, parts, wholes: wholes.slice(0, 1) })
    expect(screen.queryByText('Share')).toBeNull()
  })

  it('turns to its numbers and back', async () => {
    const container = await show(LINES)
    fireEvent.click(screen.getByRole('button', { name: 'Numbers' }))
    expect(within(container).getAllByRole('row')).toHaveLength(steps.length + 1)
    fireEvent.click(screen.getByRole('button', { name: 'Chart' }))
    expect(container.querySelector('.ltm-science > svg')).toBeTruthy()
  })

  it('opens one of many small charts large, and goes back', async () => {
    await show({ kind: 'many', x: { name: 'Steps' }, y: { name: 'Loss' }, charts: ['Recall', 'Sorting'].map(name => ({ name, lines: LINES.lines })) })
    fireEvent.click(screen.getByRole('button', { name: 'Sorting: open it large' }))
    fireEvent.click(await screen.findByText(/All 2/))
    expect(await screen.findByRole('button', { name: 'Recall: open it large' })).toBeTruthy()
  })

  it('draws every kind on a phone, with nothing in it, with one value and with amounts a log scale cannot have', async () => {
    const x = { name: 'Size', log: true }
    const y = { name: 'Score', log: true }
    const kinds: ScienceChartPropsBlock[] = [
      { ...LINES, x, y, lines: [] }, { ...LINES, x, y, lines: [{ name: 'One', points: [{ x: 0, value: 0 }] }] }, { ...LINES, lines: [{ name: 'Gone', points: [{ x: 1, value: null }] }] },
      { kind: 'compare', measure: y, rows: [] }, { kind: 'compare', measure: y, rows: [{ key: 'a', name: 'A', value: 3 }] },
      { kind: 'relation', x, y, dots: [] }, { kind: 'relation', x, y, dots: [{ key: 'a', name: 'A', x: 0, y: 1 }, { key: 'b', name: 'B', x: 5, y: 1 }] },
      { kind: 'spread', measure: y, groups: [] }, { kind: 'spread', measure: y, groups: [{ name: 'A', values: [0] }, { name: 'B', values: [] }] },
      { kind: 'parts', measure: y, parts: [], wholes: [] }, { kind: 'parts', measure: y, parts: [{ key: 'a', name: 'A' }], wholes: [{ key: 'z', name: 'Z', whole: 0, parts: {} }] },
      { kind: 'many', x, y, charts: [] }, { kind: 'many', x, y, charts: [{ name: 'A', lines: [{ name: 'One', points: [{ x: 0, value: 1 }] }] }] },
    ]
    wide = 340
    for (const props of kinds) {
      const container = await show(props)
      expect(container.innerHTML, JSON.stringify(props)).not.toMatch(/NaN|Infinity/)
      cleanup()
    }
  })

  const DAYS = Array.from({ length: 60 }, (_, at) => ({ at: Date.UTC(2026, 0, 1 + at, 12), value: 100 + at }))
  const TIME: ScienceChartPropsBlock = { kind: 'time', bare: true, title: 'Price', y: { name: 'Price', format: value => `$${Math.round(value)}` }, say: value => `$${value.toFixed(2)}`, lines: [{ key: 'price', name: 'Price', points: DAYS }] }
  it('along whole things writes each once, and nothing between two', async () => {
    for (const last of [2, 3, 5, 200]) {
      const points = Array.from({ length: last }, (_, at) => ({ at: at + 1, value: at }))
      const container = await show({ ...TIME, x: { name: 'Step', isWhole: true, format: value => String(Math.round(value)) }, lines: [{ key: 'a', name: 'A', points }] })
      const axis = [...container.querySelectorAll('.science-axis')].find(one => one.querySelector('.science-name')?.textContent?.startsWith('Step'))!
      const words = [...axis.querySelectorAll('.science-number')].map(one => one.textContent)
      expect(words.length).toBeGreaterThan(1)
      expect(new Set(words).size).toBe(words.length)
      if (last <= 5) expect(words).toEqual(points.map(point => String(point.at)))
      cleanup()
    }
  })

  it('over days both axes answer: the exact amount and the day as pills, the marks near them raised; one line needs no box', async () => {
    const container = await show(TIME)
    const svg = container.querySelector('svg')!
    const before = svg.querySelectorAll('path').length
    fireEvent.keyDown(svg, { key: 'ArrowRight' })
    expect([...svg.querySelectorAll('.science-pill')].map(one => one.textContent)).toEqual(['$100.00', 'Jan 1, 2026'])
    expect(svg.querySelectorAll('path').length).toBeGreaterThan(before + 5)
    expect(container.querySelector('.bg-popover')).toBeNull()
    fireEvent.keyDown(svg, { key: 'Escape' })
    expect(svg.querySelector('.science-pill')).toBeNull()
  })

  it('over days several lines have their box; the page can add its words to one day', async () => {
    const two = await show({ ...TIME, lines: [...TIME.lines, { key: 'low', name: 'Low', points: DAYS.map(({ at, value }) => ({ at, value: value - 80 })) }] } as ScienceChartPropsBlock)
    fireEvent.keyDown(two.querySelector('svg')!, { key: 'ArrowRight' })
    expect(two.querySelector('.bg-popover')?.textContent).toContain('Low$20.00')
    cleanup()
    const own = await show({ ...TIME, tip: (at: number) => (at === DAYS[1].at ? 'reported' : null) } as ScienceChartPropsBlock)
    fireEvent.keyDown(own.querySelector('svg')!, { key: 'ArrowRight' })
    expect(own.querySelector('.bg-popover')).toBeNull()
    fireEvent.keyDown(own.querySelector('svg')!, { key: 'ArrowRight' })
    expect(own.querySelector('.bg-popover')?.textContent).toBe('reported')
  })

  const drag = (svg: SVGSVGElement, from: number, to: number) => {
    fireEvent.pointerDown(svg, { clientX: from, clientY: 150, pointerId: 1 })
    fireEvent.pointerMove(svg, { clientX: (from + to) / 2, clientY: 150, pointerId: 1 })
    fireEvent.pointerMove(svg, { clientX: to, clientY: 150, pointerId: 1 })
    fireEvent.pointerUp(svg, { clientX: to, clientY: 150, pointerId: 1 })
  }

  it('over days a drag says the change and zooms in, a double-click goes back, and a drag is no press', async () => {
    const onPick = vi.fn()
    const container = await show({ ...TIME, onPick } as ScienceChartPropsBlock)
    const svg = container.querySelector('svg')!
    drag(svg, 300, 600)
    expect(onPick).not.toHaveBeenCalled()
    expect(container.textContent).toMatch(/Jan \d+ to Feb \d+, 2026/)
    expect(container.textContent).toMatch(/\+\d+% \+\$\d+\.00/)
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(svg.getAttribute('aria-label')).not.toContain('Jan 1, 2026')
    fireEvent.doubleClick(svg)
    expect(svg.getAttribute('aria-label')).toContain('Jan 1, 2026')
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull()
    fireEvent.pointerDown(svg, { clientX: 400, clientY: 150 })
    fireEvent.pointerUp(svg, { clientX: 400, clientY: 150 })
    expect(onPick).toHaveBeenCalledTimes(1)
  })

  it('over days a press on the amounts makes them a log scale, where every one is above zero and they differ enough', async () => {
    const container = await show({ ...TIME, lines: [{ key: 'price', name: 'Price', points: DAYS.map(({ at }, day) => ({ at, value: 10 + day * 3 })) }] } as ScienceChartPropsBlock)
    fireEvent.click(screen.getByRole('button', { name: /^Price: linear scale/ }))
    expect(screen.getByRole('button', { name: /^Price: log scale/ })).toBeTruthy()
    expect(container.querySelector('path')).toBeTruthy()
    cleanup()
    await show({ ...TIME, lines: [{ key: 'price', name: 'Price', points: DAYS.map(({ at }, day) => ({ at, value: day - 5 })) }] } as ScienceChartPropsBlock)
    expect(screen.queryByRole('button', { name: /scale/ })).toBeNull()
  })

  it('says on the axis how much a bar comes to, and needs no box where its name stands beside it', async () => {
    const container = await show({ kind: 'bars', title: 'Sold', measure: { name: 'Sold' }, layout: 'stack', series: [{ key: 'a', name: 'Sold' }], rows: [{ key: 'n', name: 'North', values: [41] }, { key: 's', name: 'South', values: [23] }] })
    fireEvent.keyDown(container.querySelector('.ltm-science svg[role=group]')!, { key: 'ArrowRight' })
    expect(container.querySelector('.science-pill')?.textContent).toBe('41')
    expect(container.querySelector('.bg-popover')).toBeNull()
  })

  it('keeps the line of a group clear of the years over it', async () => {
    const rows = [2023, 2024, 2025, 2026].map(year => ({ key: `${year}`, name: `${year}`, group: year < 2025 ? 'Before' : 'After', values: [year - 2020] }))
    const container = await show({ kind: 'bars', isTime: true, measure: { name: 'Sold' }, layout: 'stack', series: [{ key: 'a', name: 'Sold' }], rows })
    const year = [...container.querySelectorAll('text')].find(text => text.textContent === '2023')!
    const line = container.querySelector('path.science-hair[d*="H"][style*="science-mark"]')!
    expect(Number(line.getAttribute('d')!.match(/ ([\d.]+)H/)![1])).toBeGreaterThan(Number(year.getAttribute('y')) + 6)
  })

  it('does not join a point that stands apart in small charts either', async () => {
    const chart = (name: string, apart?: string) => ({ name, lines: [{ name: 'Sold', points: [1, 2, 3].map(x => ({ x, runs: [x], ...(x === 3 && apart ? { apart } : {}) })) }] })
    const container = await show({ kind: 'many', x: { name: 'Year' }, y: { name: 'Sold' }, charts: [chart('Whole'), chart('Short', 'three months only')] })
    const ends = [...container.querySelectorAll('path.science-line')].map(path => path.getAttribute('d')!.match(/[\d.]+/g)!.slice(-2)[0])
    const starts = [...container.querySelectorAll('path.science-line')].map(path => path.getAttribute('d')!.match(/[\d.]+/g)![0])
    expect(Number(ends[1]) - Number(starts[1])).toBeCloseTo((Number(ends[0]) - Number(starts[0])) / 2, 0)
  })

  it('small charts that begin and end elsewhere are read at the same year', async () => {
    const chart = (name: string, years: number[], note?: string) => ({ name, note, lines: [{ name, points: years.map(x => ({ x, value: x })) }] })
    const container = await show({ kind: 'many', x: { name: 'Year', isWhole: true, range: [2018, 2026], format: String }, y: { name: 'Sold', range: [0, 3000], format: value => `$${value}` }, charts: [chart('Late', [2023, 2024, 2026]), chart('Ended', [2018, 2022], 'to 2022')] })
    const words = () => [...container.querySelectorAll('.ltm-science svg[role=group] text')].map(one => one.textContent)
    expect(words()).toEqual(expect.arrayContaining(['$2026', '$2022', 'to 2022', '2018', '2026']))
    const picture = container.querySelector('.ltm-science svg[role=group]')!
    const wide = Number(picture.getAttribute('width'))
    // Over the second chart, at its right end: the last year it has is 2022
    fireEvent.pointerMove(picture, { clientX: wide - 10, clientY: 100, pointerType: 'mouse' })
    expect(words()).toEqual(expect.arrayContaining(['–', '$2022']))
    expect(words()).not.toContain('$2023')
  })

  it('says the share of each group in a stretch that is dragged over', async () => {
    const container = await show({ kind: 'spread', measure: { name: 'Time', range: [0, 100] }, groups: [{ name: 'Fast', values: [10, 20, 30, 40] }, { name: 'Slow', values: [60, 70, 80, 90] }] })
    const chart = container.querySelector('.ltm-science svg[role=group]')!
    const [from, to] = [200, 330]
    fireEvent.pointerDown(chart, { clientX: from, clientY: 40, pointerType: 'mouse' })
    fireEvent.pointerMove(chart, { clientX: to, clientY: 40, pointerType: 'mouse' })
    fireEvent.pointerUp(chart, { clientX: to, clientY: 40, pointerType: 'mouse' })
    expect(container.querySelectorAll('.science-pill').length).toBeGreaterThan(0)
    expect([...container.querySelectorAll('.science-key')].map(one => one.textContent)).toContain('0%')
    fireEvent.pointerDown(chart, { clientX: from, clientY: 40, pointerType: 'mouse' })
    fireEvent.pointerUp(chart, { clientX: from, clientY: 40, pointerType: 'mouse' })
    expect([...container.querySelectorAll('.science-key')].map(one => one.textContent)).not.toContain('0%')
  })
})
