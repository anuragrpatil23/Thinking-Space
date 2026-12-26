// @vitest-environment jsdom
// The sidebar of every tab is one width, the person's to change, also in the tabs kept behind the one in front.
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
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
