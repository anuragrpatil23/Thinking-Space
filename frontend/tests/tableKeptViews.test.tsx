// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, type DataTableColumnBlock } from '@/kit/UIKit'
import { readTableLayoutBlock } from '@/services/lego_blocks/units/tableLayoutBlock'

vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: false, isDesktopApp: true }) }))
afterEach(() => { cleanup(); localStorage.clear() })

// Made-up plants, nothing of anyone's.
const PLANTS = [
  { id: 'Leek', bed: 'North', state: 'growing' }, { id: 'Pea', bed: 'South', state: 'growing' },
  { id: 'Kale', bed: 'North', state: 'picked' }, { id: 'Rue', bed: 'South', state: 'picked' },
]
type Plant = typeof PLANTS[number]
const COLUMNS: Array<DataTableColumnBlock<Plant>> = [{ key: 'id', header: 'Plant' }, { key: 'bed', header: 'Bed' }]
const inState = (state: string) => PLANTS.filter(plant => state === 'all' || plant.state === state)
function Garden({ hasViews = true, knowsRows = false, layoutId = 'garden' }: { hasViews?: boolean; knowsRows?: boolean; layoutId?: string | false }) {
  const [state, setState] = useState('all')
  return (
    <DataTableBlock
      rows={inState(state)}
      columns={COLUMNS}
      rowKey={plant => plant.id}
      layoutId={layoutId}
      tools
      views={hasViews ? { label: 'Which plants', value: state, onChange: setState, rowsOf: knowsRows ? inState : undefined, options: [{ value: 'all', label: 'All' }, { value: 'picked', label: 'Picked' }] } : undefined}
    />
  )
}
const rows = () => [...document.querySelectorAll('tbody tr[data-line]')].map(row => row.querySelector('td')?.textContent)
/** A button by its words, with or without its count. */
const called = (name: string | RegExp) => (typeof name === 'string' ? new RegExp(`^${name}( \\d+)?$`) : name)
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: called(name) }))
const filterBy = (bed: string) => { press('Filter'); fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Bed' })); fireEvent.click(screen.getByRole('checkbox', { name: bed })); fireEvent.pointerDown(document.body) }
const keepAs = (name: string) => {
  press('Keep as a view')
  fireEvent.change(screen.getByRole('textbox', { name: 'Name of the view' }), { target: { value: name } })
  press('Keep')
}
const isOn = (name: string) => screen.getByRole('button', { name: called(name) }).getAttribute('aria-pressed')
const onView = (name: string, entry: string) => { fireEvent.contextMenu(screen.getByRole('button', { name: called(name) })); fireEvent.click(screen.getByRole('menuitem', { name: entry })) }

describe('a view the person keeps', () => {
  it('stands after the page\'s own, with its filters, groups, order and the page\'s view it was on', () => {
    render(<Garden />)
    press('Picked')
    filterBy('North')
    expect(rows()).toEqual(['Kale'])
    keepAs('Ripe north')
    expect(isOn('Ripe north')).toBe('true')
    expect(isOn('Picked')).toBe('false')
    expect(screen.queryByRole('button', { name: 'Keep as a view' })).toBeNull()
    press('All')
    expect(rows()).toEqual(['Leek', 'Pea', 'Kale', 'Rue'])
    press('Ripe north')
    expect(rows()).toEqual(['Kale'])
    cleanup()
    render(<Garden />)
    press('Ripe north')
    expect(rows()).toEqual(['Kale'])
  })

  it('gives back the order and the groups of before when it is left', () => {
    render(<Garden />)
    press(/^Group/)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Bed' }))
    press(/^Group/)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Keep as a view…' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name of the view' }), { target: { value: 'By bed' } })
    press('Keep')
    expect(isOn('By bed')).toBe('true')
    press('All')
    expect(screen.getByRole('button', { name: 'Group' })).toBeTruthy()
    press('Plant')
    press('By bed')
    expect(screen.getByRole('button', { name: 'Group: Bed' })).toBeTruthy()
    press('All')
    expect(rows()).toEqual(['Kale', 'Leek', 'Pea', 'Rue'])
  })

  it('is off once more is filtered, and can take what shows now, be renamed and be removed', () => {
    render(<Garden />)
    filterBy('North')
    keepAs('Mine')
    press('Clear the filter on Bed')
    expect(isOn('Mine')).toBe('false')
    filterBy('South')
    onView('Mine', 'Change to what shows now')
    expect(isOn('Mine')).toBe('true')
    onView('Mine', 'Rename…')
    fireEvent.change(screen.getByRole('textbox', { name: 'Name of the view' }), { target: { value: 'South beds' } })
    press('Rename')
    press('All')
    press('South beds')
    expect(rows()).toEqual(['Pea', 'Rue'])
    onView('South beds', 'Remove view')
    expect(screen.queryByRole('button', { name: called('South beds') })).toBeNull()
  })

  it('brings its own way back where the page has no views, and is not offered where nothing is remembered', () => {
    render(<Garden hasViews={false} />)
    expect(screen.queryByRole('group', { name: 'Views' })).toBeNull()
    filterBy('North')
    keepAs('North')
    const views = within(screen.getByRole('group', { name: 'Views' }))
    fireEvent.click(views.getByRole('button', { name: 'All 4' }))
    expect(rows()).toHaveLength(4)
    cleanup()
    render(<Garden layoutId={false} />)
    filterBy('North')
    expect(screen.queryByRole('button', { name: 'Keep as a view' })).toBeNull()
  })

  it('says how many rows it has now, and none where the page cannot say its rows', () => {
    const { rerender } = render(<Garden />)
    press('Picked')
    filterBy('North')
    keepAs('Ripe north')
    expect(screen.getByRole('button', { name: 'Ripe north 1' })).toBeTruthy()
    press('All')
    expect(screen.getByRole('button', { name: 'Ripe north' })).toBeTruthy()
    rerender(<Garden knowsRows />)
    expect(screen.getByRole('button', { name: 'Ripe north 1' })).toBeTruthy()
  })

  it('can be every row: all values ticked stay ticked, and are said', () => {
    render(<Garden hasViews={false} />)
    const boxes = () => within(screen.getByRole('dialog')).getAllByRole('checkbox').map(box => box.getAttribute('aria-checked'))
    press('Filter')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Bed' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'All' }))
    expect(boxes()).toEqual(['true', 'true', 'true'])
    fireEvent.click(screen.getByRole('checkbox', { name: 'North' }))
    expect(boxes()).toEqual(['false', 'false', 'true'])
    fireEvent.click(screen.getByRole('checkbox', { name: 'North' }))
    expect(boxes()).toEqual(['true', 'true', 'true'])
    fireEvent.pointerDown(document.body)
    expect(rows()).toHaveLength(4)
    keepAs('Every bed')
    expect(screen.getByRole('button', { name: 'Every bed 4' })).toBeTruthy()
  })

  it('counts the values of a column when asked, each a filter to press', () => {
    render(<Garden hasViews={false} />)
    fireEvent.click(document.querySelector('[aria-label*="Bed"][aria-haspopup]')!)
    press('Show counts')
    expect(isOn('North')).toBe('false')
    press('North 2')
    expect(rows()).toEqual(['Leek', 'Kale'])
    expect(isOn('North')).toBe('true')
    expect(screen.getByRole('button', { name: 'South 2' })).toBeTruthy()
    press('North 2')
    expect(rows()).toHaveLength(4)
    fireEvent.contextMenu(screen.getByRole('button', { name: 'North 2' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Hide counts' }))
    expect(screen.queryByRole('button', { name: 'North 2' })).toBeNull()
  })

  it('is left out when what was stored cannot be read, and is never let go for other tables', () => {
    const good = { id: 'a', name: 'Good', filters: { bed: ['North'] }, ranges: {}, sort: null }
    expect(readTableLayoutBlock({ kept: [good, { id: 'b' }, { ...good, filters: { bed: 'North' } }] }).kept?.map(one => one.name)).toEqual(['Good'])
    localStorage.setItem('ltm-table-layouts', JSON.stringify({ old: { kept: [good] }, ...Object.fromEntries(Array.from({ length: 230 }, (_, at) => [`t${at}`, { size: 110 }])) }))
    render(<Garden />)
    press('Plant')
    const stored = JSON.parse(localStorage.getItem('ltm-table-layouts')!)
    expect(Object.keys(stored)).toContain('old')
    expect(Object.keys(stored)).not.toContain('t0')
    expect(Object.keys(stored)).toHaveLength(201)
  })
})
