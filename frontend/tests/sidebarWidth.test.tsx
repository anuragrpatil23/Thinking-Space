// @vitest-environment jsdom
// The sidebar of every tab is one width, the person's to change, also in the tabs kept behind the one in front.
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { startWidthBlock } from '@/components/lego_blocks/hooks/useResizableSheetBlock'
import { WorkspaceShellBlock } from '@/components/lego_blocks/integrations/WorkspaceShellBlock'

const shell = (more: object = {}) => ({ phoneListMode: false, phoneDetailMode: false, collapsed: false, ...more }) as never
const tab = (name: string, more: object = {}, isSidebarWide = false) => <WorkspaceShellBlock shell={shell(more)} sidebar={name} isSidebarWide={isSidebarWide}>page</WorkspaceShellBlock>
const widthOf = (name: string) => screen.getByText(name).closest<HTMLElement>('[data-resizable-pane]')!.style.width
afterEach(() => localStorage.clear())

it('changes in every tab at once, stays, and goes back with a double-click', () => {
  const { unmount } = render(<>{tab('garden')}{tab('kitchen')}{tab('reading', {}, true)}</>)
  expect(widthOf('garden')).toBe('')
  const [edge] = screen.getAllByRole('separator')
  fireEvent.keyDown(edge, { key: 'ArrowRight' })
  expect([widthOf('garden'), widthOf('kitchen'), widthOf('reading')]).toEqual(['244px', '244px', ''])
  unmount()
  render(tab('garden'))
  expect(widthOf('garden')).toBe('244px')
  fireEvent.doubleClick(screen.getByRole('separator'))
  expect(widthOf('garden')).toBe('')
})
it('never gets too narrow to read', () => {
  render(tab('garden'))
  for (let press = 0; press < 5; press += 1) fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowLeft' })
  expect(widthOf('garden')).toBe('180px')
})
it('has no edge to drag when it is put away or is the iPhone\'s list', () => {
  render(<>{tab('garden', { collapsed: true })}{tab('phone', { phoneListMode: true })}</>)
  expect(screen.queryByRole('separator')).toBeNull()
})
it('a panel with a table starts wider in a large window, a form does not', () => {
  expect([startWidthBlock(860, 1728), startWidthBlock(860, 2560), startWidthBlock(460, 2560), startWidthBlock(1180, 2560)]).toEqual([860, 1152, 460, 1180])
})
it('starts wider in a large window, and follows it until it is dragged', () => {
  const was = window.innerWidth
  window.innerWidth = 2560
  try {
    render(tab('garden'))
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowLeft' })
    expect(widthOf('garden')).toBe('276px')
    fireEvent.doubleClick(screen.getByRole('separator'))
    expect(localStorage).toHaveLength(0)
  } finally { window.innerWidth = was }
})
