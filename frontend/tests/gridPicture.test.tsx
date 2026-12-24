// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NumberGridBlock } from '@/kit/UIKit'
import { gridPictureScaleBlock } from '@/services/lego_blocks/units/gridPictureScaleBlock'

afterEach(cleanup)

describe('bars over a grid', () => {
  it('has one scale in round steps with zero on it, also under a loss', () => {
    expect(gridPictureScaleBlock([9.4, 11.2, 15.9])!.ticks).toEqual([0, 5, 10, 15])
    const scale = gridPictureScaleBlock([-3, 8])!
    expect(scale.ticks).toEqual([-2, 0, 2, 4, 6, 8])
    expect(scale.at(0)).toBeGreaterThan(20)
    expect(gridPictureScaleBlock([])).toBeNull()
    expect(gridPictureScaleBlock([0])).toBeNull()
  })
  it('draws each column\'s bars in its own column of the table, and none is no row', () => {
    const grid = (groups: Record<string, Array<{ key: string; bars: Array<{ key: string; value: number; color: string; hatched?: boolean }> }>>) => render(
      <NumberGridBlock columns={[{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]} rows={[{ key: 'r', label: 'R', cells: [1, 2] }]} picture={{ format: String, groups }} />,
    ).container
    const cells = grid({ b: [{ key: 'one', bars: [{ key: 'x', value: 4, color: '#123456' }, { key: 'y', value: 2, color: '#654321', hatched: true }] }] }).querySelectorAll('thead tr[aria-hidden] > td')
    expect([...cells].map(cell => cell.querySelectorAll('[style*="--bar-light"]').length)).toEqual([0, 0, 2])
    cleanup()
    expect(grid({}).querySelector('tr[aria-hidden]')).toBeNull()
  })
  it('opens at its last columns, the one asked for still whole beside the labels', () => {
    const box = (left: number, width: number) => ({ left, width, right: left + width } as DOMRect)
    const places: Record<string, DOMRect> = { A: box(100, 100), B: box(200, 100), C: box(300, 100), Wide: box(200, 250) }
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { return places[this.textContent ?? ''] ?? box(0, 200) })
    const label = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100)
    const opened = (newestColumn?: string) => {
      const { container } = render(<NumberGridBlock pinLabels newestColumn={newestColumn} columns={['A', 'B', 'C', 'Wide'].map(key => ({ key, label: key }))} rows={[{ key: 'r', label: 'R', cells: [1, 2, 3, 4] }]} />)
      return container.querySelector('.overflow-x-auto')!.scrollLeft
    }
    expect([opened(), opened('B'), opened('gone')]).toEqual([0, 100, 0])
    // Wider than the room: its right side, where the figures are
    expect(opened('Wide')).toBe(250)
    for (const spy of [rect, label]) spy.mockRestore()
  })
})
