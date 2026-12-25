// @vitest-environment jsdom
import { fireEvent, render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { WorkspaceShellBlock } from '@/components/lego_blocks/integrations/WorkspaceShellBlock'

// On the iPhone a tab's list came back at its top after Back, and the next page opened as far down as the last was left.
const at = (phoneDetailMode: boolean) => (
  <WorkspaceShellBlock
    shell={{ phoneListMode: !phoneDetailMode, phoneDetailMode, collapsed: false, toggleCollapsed: () => {}, select: () => {} }}
    sidebar={<p>The list</p>}
  >
    <p>The page</p>
  </WorkspaceShellBlock>
)

it('Back gives the list its place, and a page opens at its top', () => {
  const { rerender, getByText } = render(at(false))
  const list = () => getByText('The list').parentElement as HTMLElement
  const page = () => getByText('The page').parentElement as HTMLElement
  list().scrollTop = 418
  fireEvent.scroll(list())
  rerender(at(true))
  page().scrollTop = 416
  rerender(at(false))
  expect(list().scrollTop).toBe(418)
  rerender(at(true))
  expect(page().scrollTop).toBe(0)
})
