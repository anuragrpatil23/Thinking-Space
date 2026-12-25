// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { DataTableBlock } from '@/kit/UIKit'

afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks() })

const PLANTS = [{ id: 'a', name: 'Tomato', note: 'sown in March, moved in May, picked in August' }]
const table = (extra = {}) => (
  <DataTableBlock rows={PLANTS} rowKey={plant => plant.id} columns={[{ key: 'name', header: 'Plant', width: '100px' }, { key: 'note', header: 'Note', width: '100px' }, { key: 'own', header: 'Own', width: '100px', value: plant => plant.note, cellTitle: () => 'Its own title' }]} {...extra} />
)
const cell = (column: number) => document.querySelector<HTMLElement>(`td[data-col="${column}"]`)!

it('a table that holds its widths cuts what does not fit, and the pointer reads the whole of it', () => {
  const wide = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(300)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100)
  render(table({ tableWidth: '300px' }))
  expect(document.querySelector('table.ltm-table-held')).toBeTruthy()
  fireEvent.pointerOver(cell(1))
  expect(cell(1).title).toBe(PLANTS[0].note)
  fireEvent.pointerOver(cell(2))
  expect(cell(2).title).toBe('Its own title')
  // Widened until it fits: nothing left to say
  wide.mockReturnValue(100)
  fireEvent.pointerOver(cell(1))
  expect(cell(1).title).toBe('')
})

it('a table as wide as its words cuts nothing', () => {
  render(table({ naturalWidth: true }))
  expect(document.querySelector('.ltm-table-held')).toBeNull()
})
