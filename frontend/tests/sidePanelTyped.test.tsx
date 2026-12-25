// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FormActionsBlock, NumberFieldBlock, SidePanelBlock } from '@/kit/UIKit'

vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: false, isDesktopApp: true }) }))
afterEach(cleanup)

const closed = vi.fn()
function Panel({ isForm = true }: { isForm?: boolean }) {
  const [pages, setPages] = useState<number | null>(null)
  return (
    <SidePanelBlock panelKey="t" title="Add a book" onClose={closed} onSubmit={isForm ? () => {} : undefined} footer={<FormActionsBlock submitLabel="Add book" onCancel={closed} />}>
      <NumberFieldBlock label="Pages" value={pages} onChange={setPages} />
    </SidePanelBlock>
  )
}
const beside = () => fireEvent.click(document.querySelector('.ltm-scrim')!)
const write = () => fireEvent.input(screen.getByLabelText('Pages'), { target: { value: '612' } })

describe('a side panel with a form', () => {
  it('closes at once while nothing was typed, and so does a panel that is no form', () => {
    closed.mockClear()
    render(<Panel />)
    beside()
    expect(closed).toHaveBeenCalledTimes(1)
    cleanup()
    render(<Panel isForm={false} />)
    write()
    beside()
    expect(closed).toHaveBeenCalledTimes(2)
  })

  it('asks before a click beside it or Escape throws away what was typed; Cancel does not ask', () => {
    closed.mockClear()
    render(<Panel />)
    write()
    beside()
    expect(closed).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Keep writing' }))
    expect((screen.getByLabelText('Pages') as HTMLInputElement).value).toBe('612')
    fireEvent.keyDown(screen.getByLabelText('Pages'), { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
    expect(closed).toHaveBeenCalledTimes(1)
    cleanup()
    render(<Panel />)
    write()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(closed).toHaveBeenCalledTimes(2)
  })
})
