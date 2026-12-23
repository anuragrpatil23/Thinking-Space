// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { APP_ICONS, ListAndReadingBlock, PageHeaderBlock } from '@/components/kit/UIKit'

afterEach(() => { cleanup(); vi.restoreAllMocks() })
const TABS = [{ id: 'talk', label: 'Conversation' }, { id: 'record', label: 'Record' }, { id: 'files', label: 'Files', count: 2 }]

describe('PageHeaderBlock', () => {
  it('names the thing once, with its views as tabs the arrow keys go through', () => {
    const Page = () => { const [view, setView] = useState('talk'); return <PageHeaderBlock title="A new bench" path="Garden" label="Settled" tabs={{ ariaLabel: 'Views', items: TABS, value: view, onChange: setView }} /> }
    render(<Page />)
    expect(screen.getByRole('heading', { name: 'A new bench' }).title).toBe('A new bench')
    const picked = () => screen.getByRole('tab', { selected: true }).textContent
    expect(picked()).toContain('Conversation')
    screen.getByRole('tab', { selected: true }).focus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' })
    expect(picked()).toContain('Files')
  })

  it('keeps the words of the primary action, draws the others as icons, and the rest behind the dots', () => {
    const [start, settle, move] = [vi.fn(), vi.fn(), vi.fn()]
    render(<PageHeaderBlock title="A new bench" maxButtons={2} actions={[{ key: 'm', label: 'Settle', icon: APP_ICONS.done, onClick: settle }, { key: 's', label: 'Start', icon: APP_ICONS.add, primary: true, onClick: start }, { key: 'x', label: 'Move to…', onClick: move }]} />)
    expect(screen.getByRole('button', { name: 'Start' }).textContent).toBe('Start')
    expect(screen.getByRole('button', { name: 'Settle' }).textContent).toBe('')
    expect(screen.queryByRole('button', { name: 'Move to…' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Settle' }))
    expect(settle).toHaveBeenCalledOnce()
  })
})

it('a list gives the way back to the header of what is read, in place of a line of its own', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(500)
  const onBack = vi.fn()
  render(<ListAndReadingBlock title="Beds" list={null} isReading onBack={onBack}>{back => <PageHeaderBlock title="South bed" back={back} />}</ListAndReadingBlock>)
  const buttons = within(screen.getByRole('region', { name: 'Reading' })).getAllByRole('button')
  expect(buttons).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Back to Beds' }))
  expect(onBack).toHaveBeenCalledOnce()
  vi.unstubAllGlobals()
})
