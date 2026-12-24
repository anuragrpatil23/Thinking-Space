// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState, type ComponentProps } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import UniversalSearchBlock from '@/components/lego_blocks/integrations/UniversalSearchBlock'

// The search field with its list: what is found, moved through with the keys, chosen or left.

const given = { onSelect: vi.fn(), onEscapeKeyDown: vi.fn(), onSelectCustomValue: vi.fn() }
function Search(over: Partial<ComponentProps<typeof UniversalSearchBlock<string>>>) {
  const [query, setQuery] = useState('')
  return <UniversalSearchBlock<string> items={['garden', 'garage', 'piano']} query={query} onQueryChange={setQuery} getItemKey={item => item} getItemLabel={item => item} placeholder="Find" {...given} {...over} />
}
const field = () => screen.getByRole('combobox')
const type = (value: string) => fireEvent.change(field(), { target: { value } })
const options = () => screen.queryAllByRole('option').map(one => one.textContent)
beforeEach(() => vi.resetAllMocks())
afterEach(cleanup)

it('finds, says how many, and opens the one the keys stand on', () => {
  render(<Search />)
  expect(options()).toEqual([])
  type('gar')
  expect(options().sort()).toEqual(['garage', 'garden'])
  expect(screen.getByRole('status').textContent).toBe('2 results')
  fireEvent.keyDown(field(), { key: 'ArrowDown' })
  const on = screen.getByRole('option', { selected: true })
  expect(field().getAttribute('aria-activedescendant')).toBe(on.id)
  fireEvent.keyDown(field(), { key: 'Enter' })
  expect(given.onSelect).toHaveBeenCalledWith(on.textContent)
  expect([options(), field().getAttribute('aria-expanded')]).toEqual([[], 'false'])
})

it('says when nothing is found; Escape and a click beside it close the list', () => {
  const { container } = render(<Search emptyMessage="None" getItemDescription={item => `a ${item}`} />)
  type('zzz')
  expect(screen.getAllByText('None').length).toBe(2)
  fireEvent.keyDown(field(), { key: 'Escape' })
  expect([screen.queryByText('None'), given.onEscapeKeyDown.mock.calls.length]).toEqual([null, 1])
  type('piano')
  expect(options()).toEqual(['pianoa piano'])
  fireEvent.click(container.querySelector('.fixed')!)
  expect(options()).toEqual([])
})

it('draws rows its own way, marks the chosen one, and does nothing when it is off', () => {
  const { rerender } = render(<Search open selectedItemKey="piano" renderItem={(item, state) => `${item}${state.selected ? ' chosen' : ''}`} itemClassName={item => `is-${item}`} />)
  expect(options()).toEqual(['garden', 'garage', 'piano chosen'])
  expect(screen.getAllByRole('option')[2].className).toContain('is-piano')
  rerender(<Search open disabled />)
  expect(options()).toEqual([])
})

it('typing on goes back to the best one, and one the keys stand on keeps its mark when others come in above it', () => {
  render(<Search items={['gar', 'gara', 'garage', 'garden']} />)
  type('ga')
  fireEvent.keyDown(field(), { key: 'ArrowDown' })
  fireEvent.keyDown(field(), { key: 'ArrowDown' })
  type('gar')
  fireEvent.keyDown(field(), { key: 'Enter' })
  expect(given.onSelect).toHaveBeenLastCalledWith('gar')
  cleanup()
  const { rerender } = render(<Search preRanked open items={['page one', 'page two']} />)
  fireEvent.keyDown(field(), { key: 'ArrowDown' })
  rerender(<Search preRanked open items={['late file', 'page one', 'page two']} />)
  fireEvent.keyDown(field(), { key: 'Enter' })
  expect(given.onSelect).toHaveBeenLastCalledWith('page two')
})
