// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { WorkspaceSidebarBlock, type WorkspaceNavSectionBlock } from '@/components/lego_blocks/units/ui/WorkspaceSidebarBlock'
import { useConfirmDialogBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'

afterEach(cleanup)

const item = (id: string, onSelect = () => {}) => ({ id, label: id, active: false, onSelect })

describe('the workspace sidebar', () => {
  const sections: WorkspaceNavSectionBlock[] = [
    { id: 'a', label: 'Workspace', items: [item('Profile')] },
    { id: 'b', label: 'Appearance', items: [item('Theme')] },
  ]

  it.each([false, true])('heads every section of views (phone: %s)', (phoneListMode) => {
    render(<WorkspaceSidebarBlock title="Settings" sections={sections} phoneListMode={phoneListMode} />)
    expect(screen.getByText('Workspace')).toBeTruthy()
    expect(screen.getByText('Appearance')).toBeTruthy()
  })

  it('does not repeat the large title as a heading on the phone, and phoneLabel can leave one out', () => {
    render(<WorkspaceSidebarBlock title="Books" phoneListMode sections={[
      { id: 'a', label: 'Books', items: [item('Library')] },
      { id: 'b', label: 'Shelves', phoneLabel: '', items: [item('Top')] },
    ]} />)
    // The bar and the large title, and no third.
    expect(screen.getAllByText('Books')).toHaveLength(2)
    expect(screen.queryByText('Shelves')).toBeNull()
  })

  it.each([false, true])('says when a section has nothing, and shows a second line (phone: %s)', (phoneListMode) => {
    const onSelect = vi.fn()
    render(<WorkspaceSidebarBlock title="Schedules" phoneListMode={phoneListMode} sections={[
      { id: 'a', items: [], empty: 'No projects yet.' },
      { id: 'b', items: [{ ...item('Backup', onSelect), detail: 'Every 2h' }] },
    ]} />)
    expect(screen.getByText('No projects yet.')).toBeTruthy()
    fireEvent.click(screen.getByText('Every 2h'))
    expect(onSelect).toHaveBeenCalledTimes(1)
  })
})

describe('a section with nothing in it yet', () => {
  const nothing = { id: 'things', label: 'Dates', trailing: '0', groups: [{ id: 'g', label: 'Coming up', items: [] }] }

  it.each([false, true])('leaves no heading over nothing, or says what is missing (phone: %s)', (phoneListMode) => {
    const views = { id: 'views', label: 'Views', items: [item('Songs')] }
    const { rerender } = render(<WorkspaceSidebarBlock title="Band" phoneListMode={phoneListMode} sections={[views, nothing]} />)
    expect(screen.getByText('Songs')).toBeTruthy()
    expect(screen.queryByText('Dates')).toBeNull()
    rerender(<WorkspaceSidebarBlock title="Band" phoneListMode={phoneListMode} sections={[views, { ...nothing, empty: 'No dates yet.' }]} />)
    expect(screen.getByText('No dates yet.')).toBeTruthy()
  })
})

describe('folding groups and dragged rows', () => {
  const row = (id: string, more: object = {}) => ({ ...item(id), ...more })
  const show = (group: object, more: object = {}) => render(
    <WorkspaceSidebarBlock title="T" sections={[{ id: 's', groups: [{ id: 'g', label: 'Project', items: [row('one'), row('two')], ...group }] }]} {...more} />,
  )

  it('opens a group\'s own page from its heading on the phone, and only where it has one', () => {
    const onSelect = vi.fn()
    show({ heading: { current: false, onSelect } }, { phoneListMode: true })
    fireEvent.click(screen.getByRole('button', { name: 'Project' }))
    expect(onSelect).toHaveBeenCalledTimes(1)
    cleanup()
    show({}, { phoneListMode: true })
    expect(screen.queryByRole('button', { name: 'Project' })).toBeNull()
  })

  it('starts open when asked, remembers being folded, and shows its mark only while folded', () => {
    localStorage.clear()
    show({ startsOpen: true, foldedTrailing: <i>new inside</i> }, { openGroupsStorageKey: 'k' })
    expect(screen.getByText('one')).toBeTruthy()
    expect(screen.queryByText('new inside')).toBeNull()
    fireEvent.click(screen.getByText('Project'))
    expect(screen.queryByText('one')).toBeNull()
    expect(screen.getByText('new inside')).toBeTruthy()
    cleanup()
    show({ startsOpen: true }, { openGroupsStorageKey: 'k' })
    expect(screen.queryByText('one')).toBeNull()
  })

  it('folds every group on the event, those that start open too', () => {
    show({ startsOpen: true }, { foldGroupsEvent: 'fold-all' })
    act(() => { window.dispatchEvent(new Event('fold-all')) })
    expect(screen.queryByText('one')).toBeNull()
    act(() => { window.dispatchEvent(new Event('fold-all')) })
    expect(screen.queryByText('one')).toBeNull()
  })

  it('with a heading, the name opens the page and the arrow folds', () => {
    const onSelect = vi.fn()
    show({ startsOpen: true, heading: { current: false, onSelect } })
    fireEvent.click(screen.getByText('Project'))
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(screen.getByText('one')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Fold Project'))
    expect(screen.queryByText('one')).toBeNull()
  })

  it('drops a row only where it is taken', () => {
    const dropped = vi.fn()
    const dataTransfer = { setData: () => {}, effectAllowed: '' }
    show({ startsOpen: true, items: [
      row('topic', { draggable: true }), row('yes', { takes: (id: string) => () => dropped(id) }), row('no', { takes: () => null }),
    ] })
    const button = (name: string) => screen.getByText(name).closest('button')!
    fireEvent.drop(button('yes'), { dataTransfer })
    expect(dropped).not.toHaveBeenCalled()
    fireEvent.dragStart(button('topic'), { dataTransfer })
    // A prevented dragover is what tells the browser a drop is allowed.
    expect(fireEvent.dragOver(button('no'), { dataTransfer })).toBe(true)
    expect(fireEvent.dragOver(button('yes'), { dataTransfer })).toBe(false)
    fireEvent.drop(button('no'), { dataTransfer })
    expect(dropped).not.toHaveBeenCalled()
    fireEvent.drop(button('yes'), { dataTransfer })
    expect(dropped).toHaveBeenCalledWith('topic')
  })

  it('unfolds a folded group that a dragged row rests on', () => {
    vi.useFakeTimers()
    const dataTransfer = { setData: () => {}, effectAllowed: '' }
    render(<WorkspaceSidebarBlock title="T" sections={[
      { id: 'v', items: [row('topic', { draggable: true })] }, { id: 's', groups: [{ id: 'g', label: 'Project', items: [row('one')] }] },
    ]} />)
    fireEvent.dragStart(screen.getByText('topic').closest('button')!, { dataTransfer })
    fireEvent.dragOver(screen.getByText('Project').closest('button')!, { dataTransfer })
    expect(screen.queryByText('one')).toBeNull()
    act(() => { vi.advanceTimersByTime(600) })
    expect(screen.getByText('one')).toBeTruthy()
    vi.useRealTimers()
  })
})

describe('a section whose things are still being read', () => {
  it.each([false, true])('says so under its heading, and not that there are none (phone list: %s)', (phoneListMode) => {
    const section = { id: 'projects', label: 'Projects', empty: 'No projects yet', items: [] }
    const { rerender } = render(<WorkspaceSidebarBlock title="So Far" phoneListMode={phoneListMode} sections={[{ ...section, waiting: 'Reading your projects' }]} />)
    expect(screen.getByText('Reading your projects')).toBeTruthy()
    expect(screen.queryByText('No projects yet')).toBeNull()
    rerender(<WorkspaceSidebarBlock title="So Far" phoneListMode={phoneListMode} sections={[section]} />)
    expect(screen.getByText('No projects yet')).toBeTruthy()
  })
})

describe('useConfirmDialogBlock', () => {
  it('answers yes from the button, no from Cancel, and no to a question that is replaced', async () => {
    const { result } = renderHook(() => useConfirmDialogBlock())
    const ask = (title: string) => {
      let answer!: Promise<boolean>
      act(() => { answer = result.current.confirm({ title, confirmLabel: 'Delete' }) })
      return answer
    }
    const replaced = ask('First?')
    const yes = ask('Second?')
    expect(await replaced).toBe(false)
    const first = render(<>{result.current.confirmDialog}</>)
    fireEvent.click(screen.getByText('Delete'))
    expect(await yes).toBe(true)
    first.unmount()

    const no = ask('Third?')
    render(<>{result.current.confirmDialog}</>)
    fireEvent.click(screen.getByText('Cancel'))
    expect(await no).toBe(false)
  })
})
