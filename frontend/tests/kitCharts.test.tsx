// @vitest-environment jsdom
import { cloneElement, type ReactElement } from 'react'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ChartLegendBlock, SparklineBlock } from '@/kit/UIKit'
import ChartCanvasBlock, { CHART_SERIES_COLORS_BLOCK, chartBarLabelYBlock, chartShownSeriesBlock } from '@/components/lego_blocks/units/ui/ChartCanvasBlock'
import DonutCanvasBlock, { donutLabelPlaceBlock, donutLabelsShownBlock } from '@/components/lego_blocks/units/ui/DonutCanvasBlock'

// jsdom measures every box as zero, and a chart in a box of no size draws nothing.
vi.mock('recharts', async (original) => ({
  ...(await original<typeof import('recharts')>()),
  ResponsiveContainer: ({ children }: { children: ReactElement }) => cloneElement(children as ReactElement<{ width: number; height: number }>, { width: 400, height: 200 }),
}))

afterEach(cleanup)

const DATA = [{ day: 1, a: 4, b: 2 }, { day: 2, a: -3, b: 3 }, { day: 3, a: 6, b: null }]
const x = { scale: 'number' as const }

describe('ChartCanvasBlock', () => {
  it('draws bars against a dashed line, and points of their own shape, on one scale', () => {
    const { container } = render(
      <ChartCanvasBlock kind="bar" data={DATA} xKey="day" series={[{ key: 'a', label: 'Today' }, { key: 'b', label: 'Usual', draw: 'line', shape: 'step', dash: 'dashed', color: '#123456' }]} />,
    )
    expect(container.querySelectorAll('.recharts-bar-rectangle')).toHaveLength(3)
    const line = container.querySelector('.recharts-line-curve')!
    expect(line.getAttribute('stroke')).toBe('#123456')
    expect(line.getAttribute('stroke-dasharray')).toBe('4 3')
    expect(container.textContent).toContain('Usual')
  })

  it('shows a line of small amounts as it moves, and writes them', () => {
    const { container } = render(<ChartCanvasBlock kind="line" data={[{ day: 1, a: 0.01 }, { day: 2, a: 0.03 }, { day: 3, a: 0.0105 }]} xKey="day" series={[{ key: 'a', label: 'Rate', shape: 'straight' }]} />)
    const heights = [...container.querySelector('.recharts-line-curve')!.getAttribute('d')!.matchAll(/,([\d.]+)/g)].map(([, y]) => Number(y))
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(100)
    expect(container.textContent).toContain('0.0150.02')
  })

  it('shows an amount that has none beside it, however many rows there are', () => {
    const days = (at: number[]) => Array.from({ length: 60 }, (_, day) => ({ day, a: at.includes(day) ? 5 + day : null }))
    const dots = (chart: ReactElement) => { const { container } = render(chart); const count = container.querySelectorAll('circle').length; cleanup(); return count }
    const series = [{ key: 'a', label: 'Weight' }]
    expect(dots(<ChartCanvasBlock kind="line" data={days([20])} xKey="day" series={series} />)).toBe(1)
    expect(dots(<ChartCanvasBlock kind="area" data={days([20])} xKey="day" series={series} />)).toBe(1)
    // With breaks: the lone day and not the stretches; without, one line goes through them all
    expect(dots(<ChartCanvasBlock kind="line" gaps data={days([1, 2, 3, 20, 58, 59])} xKey="day" series={series} />)).toBe(1)
    expect(dots(<ChartCanvasBlock kind="line" data={days([1, 2, 3, 20, 58, 59])} xKey="day" series={series} />)).toBe(0)
  })

  it('colours and labels each bar by its row', () => {
    const { container } = render(
      <ChartCanvasBlock kind="bar" bare data={DATA} xKey="day" y={{ domain: [-5, 8] }} series={[{ key: 'a', label: 'Net', round: 'all', colorOf: row => (Number(row.a) >= 0 ? 'green' : 'red'), opacityOf: row => (row.day === 1 ? 1 : 0.5), valueLabel: value => `$${value}` }]} />,
    )
    const bars = [...container.querySelectorAll('.recharts-bar-rectangle path')]
    expect(bars.map(bar => bar.getAttribute('fill'))).toEqual(['green', 'red', 'green'])
    expect(bars.map(bar => bar.getAttribute('fill-opacity'))).toEqual(['1', '0.5', '0.5'])
    expect(container.textContent).toContain('$-3')
  })

  it('draws lines, stretches and dots that are not data', () => {
    const { container } = render(
      <ChartCanvasBlock
        kind="line" bare grid data={DATA} xKey="day" x={x} series={[{ key: 'a', label: 'Price', dots: false }, { key: 'b', label: 'Guess', draw: 'points', mark: 'diamond' }]}
        marks={[{ kind: 'line', x: 2, label: 'today', dash: 'dotted' }, { kind: 'area', y: [1, 3], color: 'green', label: 'Your value', edge: true }, { kind: 'dot', x: 1, y: 4 }]}
      />,
    )
    expect(container.querySelector('.recharts-reference-line-line')!.getAttribute('stroke-dasharray')).toBe('2 3')
    expect(container.querySelector('.recharts-reference-area-rect')!.getAttribute('fill')).toBe('green')
    expect(container.querySelector('.recharts-reference-dot')).toBeTruthy()
    expect(container.textContent).toContain('Your value')
    expect(container.querySelectorAll('.recharts-scatter-symbol').length).toBeGreaterThan(0)
  })

  it('keeps the six kit colours by place, and shows more only with a colour of their own', () => {
    const series = Array.from({ length: 8 }, (_, at) => ({ key: String(at), color: at === 7 ? { light: 'pink', dark: 'red' } : undefined }))
    const shown = chartShownSeriesBlock(series, true)
    expect(shown.map(entry => entry.color)).toEqual([...CHART_SERIES_COLORS_BLOCK.dark, 'red'])
  })

  it('says what it shows, and opens with Enter what the arrow keys are on', async () => {
    const onPick = vi.fn()
    const { container } = render(<ChartCanvasBlock kind="bar" data={DATA} xKey="day" formatX={day => `Day ${day}`} series={[{ key: 'a', label: 'Harvest' }]} onPick={onPick} />)
    const chart = container.querySelector<SVGElement>('svg[role="application"]')!
    expect(chart.getAttribute('aria-label')).toBe('Bar chart: Harvest. Day 1 to Day 3. The arrow keys move along it, Enter opens.')
    chart.focus()
    fireEvent.keyDown(chart, { key: 'ArrowRight' })
    await waitFor(() => expect(container.querySelector('[role="status"]')?.textContent).toContain('Day'))
    fireEvent.keyDown(chart, { key: 'Enter' })
    expect(onPick).toHaveBeenCalledTimes(1)
    expect(DATA).toContain(onPick.mock.calls[0][0])
  })

  it('writes a bar\'s amount past its end, whichever way its height is given', () => {
    expect(chartBarLabelYBlock(5, 40, 60)).toBe(35)
    expect(chartBarLabelYBlock(-5, 100, 30)).toBe(142)
    expect(chartBarLabelYBlock(-5, 130, -30)).toBe(142)
  })
})

describe('DonutCanvasBlock and the legend', () => {
  it('draws a slice each, names only those told to, and reads away from the ring', () => {
    const { container } = render(<DonutCanvasBlock slices={[{ key: 'a', label: 'NVDA', value: 90, color: 'teal' }, { key: 'b', label: 'MU', value: 10, color: 'tan', opacity: 0.5 }]} labelOf={slice => (slice.value > 50 ? { primary: slice.label, secondary: '90%' } : null)} />)
    expect([...container.querySelectorAll('.recharts-pie-sector path')].map(path => path.getAttribute('fill'))).toEqual(['teal', 'tan'])
    expect(container.textContent).toContain('NVDA')
    expect(container.textContent).not.toContain('MU')
    // One picture, named whole, and no stop for Tab
    expect(container.querySelector('svg[role="img"]')!.getAttribute('aria-label')).toBe('Ring chart: NVDA 90, MU 10')
    expect(container.querySelectorAll('[tabindex="0"]')).toHaveLength(0)
    expect(donutLabelPlaceBlock(0, 0, 0, 86)).toMatchObject({ x: 100, anchor: 'start' })
    expect(donutLabelPlaceBlock(0, 0, 180, 86).anchor).toBe('end')
  })

  it('leaves out the words of a slice that would print over a larger one', () => {
    const slices = [60, 2, 3, 35].map((value, index) => ({ key: String(index), label: '', value, color: 'teal' }))
    expect([...donutLabelsShownBlock(slices, slice => ({ primary: 'ABCD', secondary: `${slice.value}.0%` }), 100).keys()].sort()).toEqual(['0', '2', '3'])
  })

  it('draws the key as the chart draws the thing', () => {
    const { container } = render(<ChartLegendBlock items={[{ label: 'Path', color: 'green', mark: 'dotted' }, { label: 'Quarter', color: 'grey', mark: 'square' }]} />)
    expect(container.querySelector('.border-dotted')).toBeTruthy()
    expect(container.textContent).toBe('PathQuarter')
  })
})

describe('SparklineBlock', () => {
  it('says which figure the pointer is nearest to, never a gap, and null when it leaves', () => {
    const onPoint = vi.fn()
    const { container } = render(<SparklineBlock values={[5, null, 7, 6, null, null]} width={104} height={24} onPoint={onPoint} />)
    const svg = container.querySelector('svg')!
    const mark = () => Number(svg.querySelector('circle')!.getAttribute('cx'))
    expect(mark()).toBe(62) // at rest: the last figure
    // MouseEvent, as jsdom's PointerEvent has no place on the page
    const move = (clientX: number) => fireEvent(svg, new MouseEvent('pointermove', { bubbles: true, clientX }))
    move(24)
    expect(onPoint).toHaveBeenLastCalledWith(2)
    expect(mark()).toBe(42)
    move(100) // past the last figure
    expect(onPoint).toHaveBeenLastCalledWith(3)
    fireEvent.pointerOut(svg)
    expect(onPoint).toHaveBeenLastCalledWith(null)
    expect(mark()).toBe(62)
  })
})
