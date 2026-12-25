// @vitest-environment jsdom
import { fireEvent, render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { TabPageBlock } from '@/components/lego_blocks/units/ui/TabPageBlock'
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

it('the page of a row opens at its top, not as far down as the table it was opened from', () => {
  Element.prototype.scrollTo = vi.fn(function (this: Element, to: ScrollToOptions) { this.scrollTop = to.top ?? 0 }) as never
  const box = (id: string) => <div data-testid="box" style={{ overflowY: 'auto' }}><TabPageBlock key={id} title={id}>Words</TabPageBlock></div>
  const { rerender, getByTestId } = render(box('Requests'))
  getByTestId('box').scrollTop = 140
  rerender(box('Requests'))
  expect(getByTestId('box').scrollTop).toBe(140)
  rerender(box('One request'))
  expect(getByTestId('box').scrollTop).toBe(0)
})
