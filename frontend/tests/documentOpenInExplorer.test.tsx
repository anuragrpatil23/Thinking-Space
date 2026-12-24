// @vitest-environment jsdom
// "Open in Thinking Space" in the sheet a document is opened in over another page. docs/contracts/DURABILITY.md.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { DocumentExplorerButtonBlock } from '@/components/lego_blocks/units/DocumentExplorerButtonBlock'
import { DocumentInSheetContext } from '@/components/lego_blocks/units/documentInSheetContextBlock'

afterEach(cleanup)
const Where = () => { const { pathname, search } = useLocation(); return <p>{`at ${pathname}${search}`}</p> }
const show = (path: string, { inSheet = true, saveFirst, onClose = () => {} }: { inSheet?: boolean; saveFirst?: () => Promise<boolean>; onClose?: () => void } = {}) => render(
  <MemoryRouter initialEntries={['/build']}>
    <DocumentInSheetContext.Provider value={inSheet}>
      <DocumentExplorerButtonBlock path={path} onClose={onClose} saveFirst={saveFirst} />
    </DocumentInSheetContext.Provider>
    <Where />
  </MemoryRouter>,
)
const button = () => screen.queryByRole('button', { name: 'Open in Thinking Space' })

it('saves, closes the sheet, and only then goes to the file', async () => {
  const steps: string[] = []
  show('notes/My plan.md', { saveFirst: async () => { steps.push('saved'); return true }, onClose: () => { steps.push('closed') } })
  fireEvent.click(button()!)
  await waitFor(() => screen.getByText('at /thinking-space?file=notes%2FMy%20plan.md'))
  expect(steps).toEqual(['saved', 'closed'])
})

it('stays when what was typed could not be saved', async () => {
  const onClose = vi.fn()
  const saveFirst = vi.fn(async () => false)
  show('notes/a.md', { saveFirst, onClose })
  fireEvent.click(button()!)
  await waitFor(() => expect(saveFirst).toHaveBeenCalled())
  await new Promise(resolve => setTimeout(resolve, 20))
  expect(onClose).not.toHaveBeenCalled()
  screen.getByText('at /build')
})

it('is not there in the Explorer itself, nor for a file outside the vault', () => {
  show('notes/a.md', { inSheet: false }); expect(button()).toBeNull(); cleanup()
  show('@linked-code/x/main.py'); expect(button()).toBeNull(); cleanup()
  show('/Users/someone/a.md'); expect(button()).toBeNull()
})
