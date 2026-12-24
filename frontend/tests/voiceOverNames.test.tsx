// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import MoodPickerBlock from '@/components/lego_blocks/integrations/MoodPickerBlock'
import { PhoneListSectionHeaderBlock, PhoneLargeTitleBlock } from '@/components/lego_blocks/units/PhoneListBlock'
import { DataTableBlock } from '@/components/lego_blocks/units/ui/DataTableBlock'
import { HoldActionsBlock } from '@/components/lego_blocks/units/ui/HoldActionsBlock'
import { EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'

// What VoiceOver is told in the shared pieces (docs/contracts/APPLE-HIG.md).
afterEach(cleanup)

describe('names, states and headings', () => {
  it("a phone list's parts are headings", () => {
    render(<PhoneListSectionHeaderBlock>Folders</PhoneListSectionHeaderBlock>)
    expect(screen.getByRole('heading', { name: 'Folders' })).toBeTruthy()
  })

  it('the small title is not there until the large one has gone', () => {
    const { container } = render(<PhoneLargeTitleBlock title="Settings" />)
    expect(container.querySelector('span')!.className).toContain('invisible')
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy()
  })

  it('a picked feeling says that it is picked', () => {
    render(<MoodPickerBlock selected={['Calm']} onChange={vi.fn()} onClose={vi.fn()} autoFocusSearch={false} />)
    expect(screen.getAllByRole('button', { name: /^Calm/, pressed: true })).toHaveLength(1)
  })

  it('an empty page has a heading; an empty panel does not add one', () => {
    const { rerender } = render(<EmptyStateBlock fill title="Nothing here" />)
    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeTruthy()
    rerender(<EmptyStateBlock title="Nothing here" />)
    expect(screen.queryByRole('heading')).toBeNull()
  })

  it('the name that opens a row of the shared table is a button, inside its cell', () => {
    render(<DataTableBlock rows={[{ id: 'a', name: 'Dune', pages: 412 }]} rowKey={row => row.id} onRowClick={vi.fn()} columns={[{ key: 'name', header: 'Name' }, { key: 'pages', header: 'Pages' }]} />)
    const cell = screen.getByRole('cell', { name: 'Dune' })
    expect(within(cell).getByRole('button', { name: 'Dune' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '412' })).toBeNull()
  })
})

describe('what a hold opens, for VoiceOver', () => {
  const say = (on: boolean) => act(() => {
    if (on) document.documentElement.dataset.ltmVoiceover = 'true'
    else delete document.documentElement.dataset.ltmVoiceover
    window.dispatchEvent(new Event('ltm-safe-area'))
  })
  afterEach(() => say(false))

  it('is a button in the row only while VoiceOver is on, and opens what a hold opens', () => {
    const onMenu = vi.fn()
    const onOpen = vi.fn()
    const row = { id: 'a', name: 'Dune' }
    render(<DataTableBlock rows={[row]} rowKey={one => one.id} onRowClick={onOpen} onRowContextMenu={onMenu} columns={[{ key: 'name', header: 'Name' }]} />)
    expect(screen.queryByRole('button', { name: 'Actions: Dune' })).toBeNull()
    say(true)
    fireEvent.click(screen.getByRole('button', { name: 'Actions: Dune' }))
    expect(onMenu.mock.calls.map(([one]) => one)).toEqual([row])
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('reaches what it stands beside', () => {
    const onMenu = vi.fn()
    render(<><button type="button" onContextMenu={onMenu}>Kept</button><HoldActionsBlock of="Kept" on={me => me.previousElementSibling} /></>)
    say(true)
    fireEvent.click(screen.getByRole('button', { name: 'Actions: Kept' }))
    expect(onMenu).toHaveBeenCalledTimes(1)
  })
})
