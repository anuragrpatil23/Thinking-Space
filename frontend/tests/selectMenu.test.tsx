// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { SelectFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'

// The drop-down's own list: what a person does with it is what a system one would do, and the
// caller hears it as an ordinary change of a <select>.

const picked = vi.fn()
beforeEach(() => picked.mockClear())
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function Drop({ choices, start = choices[0] }: { choices: string[]; start?: string }) {
  const [value, setValue] = useState(start)
  return (
    <NativeSelectBlock aria-label="Plant" value={value} onChange={(event) => { picked(event.target.value); setValue(event.target.value) }}>
      {choices.map(choice => <option key={choice} disabled={choice === 'Weed'}>{choice}</option>)}
    </NativeSelectBlock>
  )
}
const field = () => screen.getByLabelText<HTMLSelectElement>('Plant', { selector: 'select' })
const list = () => document.querySelector('[role="listbox"]')
const marked = () => list()?.querySelector('[data-marked]')?.textContent?.replace('✓', '')
const key = (name: string, on: Element = field()) => fireEvent.keyDown(on, { key: name })
const row = (name: string) => [...list()!.querySelectorAll('button')].find(button => button.textContent?.endsWith(name))!
const few = ['Basil', 'Weed', 'Carrot', 'Chard']
const many = Array.from({ length: 14 }, (_, at) => `Bed ${at + 1}`)

it('keeps the system menu shut, and a pick is the select\'s own change', () => {
  render(<Drop choices={few} />)
  expect(fireEvent.mouseDown(field())).toBe(false)
  expect(row('Basil').getAttribute('aria-selected')).toBe('true')
  fireEvent.click(row('Carrot'))
  expect(picked.mock.calls).toEqual([['Carrot']])
  expect(field().value).toBe('Carrot')
  expect(list()).toBeNull()
  // The one already chosen changes nothing
  fireEvent.mouseDown(field())
  fireEvent.click(row('Carrot'))
  expect(picked).toHaveBeenCalledTimes(1)
})

it('is worked with the keys: arrows past what is off, Home and End, letters, Enter, Tab', () => {
  render(<Drop choices={few} />)
  key('ArrowDown')
  expect(marked()).toBe('Basil')
  key('ArrowDown')
  expect(marked()).toBe('Carrot')
  key('End')
  expect(marked()).toBe('Chard')
  key('Home')
  expect(marked()).toBe('Basil')
  key('c'); key('h')
  expect(marked()).toBe('Chard')
  expect(field().getAttribute('aria-activedescendant')).toBe(row('Chard').id)
  key('Enter')
  expect(picked.mock.calls).toEqual([['Chard']])
  key(' ')
  expect(list()).not.toBeNull()
  expect(key('Tab')).toBe(true)
  expect(list()).toBeNull()
})

it('has a line to find in when it is long', () => {
  render(<Drop choices={many} start="Bed 9" />)
  fireEvent.mouseDown(field())
  const find = screen.getByLabelText('Find in Plant')
  expect(document.activeElement).toBe(find)
  fireEvent.change(find, { target: { value: '12 bed' } })
  expect(list()!.querySelectorAll('button')).toHaveLength(1)
  key('Enter', find)
  expect(picked.mock.calls).toEqual([['Bed 12']])
  expect(document.activeElement).toBe(field())
})

it('in a dialog, Escape closes the list and not the dialog, and Enter does not send it', () => {
  const close = vi.fn(), send = vi.fn()
  render(<DialogBlock title="Move" onClose={close} onSubmit={send}><Drop choices={few} /></DialogBlock>)
  fireEvent.mouseDown(field())
  key('Escape')
  expect(list()).toBeNull()
  expect(close).not.toHaveBeenCalled()
  key('ArrowDown'); key('End'); key('Enter')
  expect(picked).toHaveBeenCalledWith('Chard')
  expect(send).not.toHaveBeenCalled()
})

it('a form\'s field is the same drop-down, and says when nothing is chosen instead of showing the first', () => {
  render(<SelectFieldBlock label="Plant" value={null} onChange={picked} placeholder="Pick a plant" options={['Basil', { value: 'c', label: 'Carrot' }]} />)
  expect(field().selectedOptions[0].text).toBe('Pick a plant')
  fireEvent.mouseDown(field())
  expect([...list()!.querySelectorAll('button')].map(button => button.textContent)).toEqual(['Basil', 'Carrot'])
  fireEvent.click(row('Carrot'))
  expect(picked.mock.calls).toEqual([['c']])
})

it('under a finger the system\'s own picker opens', () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('coarse'), addEventListener: () => {}, removeEventListener: () => {} }))
  render(<Drop choices={few} />)
  expect(fireEvent.mouseDown(field())).toBe(true)
  expect(list()).toBeNull()
})
