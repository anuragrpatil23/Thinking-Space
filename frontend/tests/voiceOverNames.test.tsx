// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import MoodPickerBlock from '@/components/lego_blocks/integrations/MoodPickerBlock'
import { PhoneListSectionHeaderBlock, PhoneLargeTitleBlock } from '@/components/lego_blocks/units/PhoneListBlock'
import { DataTableBlock } from '@/components/lego_blocks/units/ui/DataTableBlock'
import { openMenuByKeysBlock, PRESS_BY_KEYS_BLOCK } from '@/services/lego_blocks/units/keyPressBlock'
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
    rerender(<EmptyStateBlock compact title="Nothing here" />)
    expect(screen.queryByRole('heading')).toBeNull()
  })

  it('the name that opens a row of the shared table is a button, inside its cell', () => {
    render(<DataTableBlock rows={[{ id: 'a', name: 'Dune', pages: 412 }]} rowKey={row => row.id} onRowClick={vi.fn()} columns={[{ key: 'name', header: 'Name' }, { key: 'pages', header: 'Pages' }]} />)
    const cell = screen.getByRole('cell', { name: 'Dune' })
    expect(within(cell).getByRole('button', { name: 'Dune' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '412' })).toBeNull()
  })
})

describe('by the keyboard alone', () => {
  it('words that open their row are a stop, and Enter or Space is the click', () => {
    const onRow = vi.fn()
    render(<div onClick={onRow}><span {...PRESS_BY_KEYS_BLOCK}>Tide tables</span></div>)
    const words = screen.getByRole('button', { name: 'Tide tables' })
    expect(words.tabIndex).toBe(0)
    fireEvent.keyDown(words, { key: 'Enter' })
    fireEvent.keyDown(words, { key: ' ' })
    fireEvent.keyDown(words, { key: 'a' })
    expect(onRow).toHaveBeenCalledTimes(2)
  })

  const keys = { key: 'F10', shiftKey: true, metaKey: false, ctrlKey: false, altKey: false, defaultPrevented: false }
  it('Shift+F10 opens the menu of what has the focus, and leaves a field its own', () => {
    const onMenu = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())
    render(<div onContextMenu={onMenu}><button type="button">Row</button><input aria-label="Name" /></div>)
    screen.getByRole('button', { name: 'Row' }).focus()
    expect(openMenuByKeysBlock(keys)).toBe(true)
    expect(openMenuByKeysBlock({ ...keys, shiftKey: false })).toBe(false)
    screen.getByRole('textbox', { name: 'Name' }).focus()
    expect(openMenuByKeysBlock(keys)).toBe(false)
    expect(onMenu).toHaveBeenCalledTimes(1)
  })

  it('in the shared table it is the menu of the cell one is on', () => {
    const onMenu = vi.fn()
    const rows = [{ id: 'a', name: 'Dune' }, { id: 'b', name: 'Emma' }]
    render(<DataTableBlock rows={rows} rowKey={one => one.id} onRowClick={vi.fn()} rowMenu={one => [{ key: 'mine', label: 'Mine', onClick: () => onMenu(one) }]} columns={[{ key: 'name', header: 'Name' }]} />)
    const box = screen.getByRole('group', { name: /^Table: Name/ })
    act(() => box.focus())
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    act(() => { openMenuByKeysBlock(keys) })
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mine' }))
    expect(onMenu.mock.calls.map(([one]) => one)).toEqual([rows[1]])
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
    render(<DataTableBlock rows={[row]} rowKey={one => one.id} onRowClick={onOpen} rowMenu={one => [{ key: 'mine', label: 'Mine', onClick: () => onMenu(one) }]} columns={[{ key: 'name', header: 'Name' }]} />)
    expect(screen.queryByRole('button', { name: 'Actions: Dune' })).toBeNull()
    say(true)
    fireEvent.click(screen.getByRole('button', { name: 'Actions: Dune' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mine' }))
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
