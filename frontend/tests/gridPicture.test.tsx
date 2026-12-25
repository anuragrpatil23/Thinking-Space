// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NumberGridBlock } from '@/kit/UIKit'

afterEach(cleanup)

describe('bars over a grid', () => {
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
