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
