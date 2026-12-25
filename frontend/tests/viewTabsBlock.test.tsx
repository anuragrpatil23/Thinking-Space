// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TabbedCardBlock } from '@/components/lego_blocks/units/ui/TabbedCardBlock'
import { ViewTabsBlock } from '@/components/lego_blocks/units/ui/ViewTabsBlock'

afterEach(cleanup)

const TABS = [{ id: 'a', label: 'Beds' }, { id: 'b', label: 'Seeds', disabled: true }, { id: 'c', label: 'Tools' }]
const onPick = vi.fn()
function Strip({ add }: { add?: () => void }) {
  const [value, setValue] = useState('a')
  return <ViewTabsBlock tabs={TABS} value={value} onChange={id => { onPick(id); setValue(id) }} ariaLabel="Sheets" add={add && { label: 'Sheet', onAdd: add }} />
}
const tab = (name: string) => screen.getByRole('tab', { name: new RegExp(name) })
const picked = () => screen.getAllByRole('tab').filter(one => one.getAttribute('aria-selected') === 'true').map(one => one.dataset.tab)

describe('ViewTabsBlock', () => {
  it('says which tab is picked, and tells of a press only when it changes something', () => {
    onPick.mockClear()
    render(<Strip />)
    expect(screen.getByRole('tablist', { name: 'Sheets' })).toBeTruthy()
    fireEvent.click(tab('Beds'))
    expect(onPick).not.toHaveBeenCalled()
    fireEvent.click(tab('Tools'))
    expect(picked()).toEqual(['c'])
  })

  it('the arrows move and pick, past one that is disabled and round the ends', () => {
    render(<Strip />)
    tab('Beds').focus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    expect([picked(), document.activeElement]).toEqual([['c'], tab('Tools')])
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    expect(picked()).toEqual(['a'])
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' })
    expect(picked()).toEqual(['c'])
    fireEvent.keyDown(document.activeElement!, { key: 'Home' })
    expect([picked(), document.activeElement]).toEqual([['a'], tab('Beds')])
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight', metaKey: true })
    expect(picked()).toEqual(['a'])
  })

  it('the Tab key stops at the picked one only', () => {
    render(<Strip />)
    expect(screen.getAllByRole('tab').map(one => one.tabIndex)).toEqual([0, -1, -1])
  })

  it('ends with a button that adds one, which is not a tab', () => {
    const add = vi.fn()
    render(<Strip add={add} />)
    fireEvent.click(screen.getByRole('button', { name: 'Add sheet' }))
    expect(add).toHaveBeenCalledOnce()
    expect(screen.getAllByRole('tab')).toHaveLength(3)
  })

  it('stands on a card, which is the picked one\'s panel', () => {
    const onChange = vi.fn()
    render(<TabbedCardBlock tabs={[{ id: 'bed', label: 'The bed' }, { id: 'work', label: 'Work done' }]} value="work" onChange={onChange} ariaLabel="This bed">Weeded in May</TabbedCardBlock>)
    const panel = screen.getByRole('tabpanel', { name: 'Work done' })
    expect(panel.textContent).toBe('Weeded in May')
    expect(tab('Work done').getAttribute('aria-controls')).toBe(panel.id)
    fireEvent.keyDown(tab('Work done'), { key: 'ArrowLeft' })
    expect(onChange).toHaveBeenCalledWith('bed')
  })
})
