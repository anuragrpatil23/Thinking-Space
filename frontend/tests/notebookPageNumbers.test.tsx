// @vitest-environment jsdom
// A page's number is its place in the notebook, however often React draws the list (StrictMode draws it twice).
import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import NotebookTocBlock from '@/components/lego_blocks/integrations/NotebookTocBlock'
import { notebookPageNumbersBlock, type NotebookEntry } from '@/components/lego_blocks/hooks/shared/useNotebookEntriesBlock'

vi.mock('@/services/orchestrators/markdownDocumentsOrch', () => ({ readMarkdownDocument: async () => ({ content: '' }) }))
globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof IntersectionObserver
afterEach(cleanup)

const page = (path: string) => ({ kind: 'file', path, name: path.split('/').pop()!, depth: 0 }) as NotebookEntry
const entries = [page('a.md'), { kind: 'folder', path: 'f', name: 'f', depth: 0, children: [page('f/b.md'), page('f/c.md')] } as NotebookEntry, page('d.md')]
const numberOf = (name: string) => within(screen.getByText(name).closest('button')!).getByText(/^\d+$/).textContent
const none = () => {}

it.each(['list', 'grid'] as const)('counts 1, 2, 3, 4 in the %s, drawn twice', (viewMode) => {
  render(<StrictMode>
    <NotebookTocBlock entries={entries} activeEntryPath={null} activePagePath="f/b.md" onScrollToPage={none} onSelectPage={none} onOpenFile={none}
      viewMode={viewMode} onViewModeChange={none} totalPages={4} />
  </StrictMode>)
  expect(['a.md', 'b.md', 'c.md', 'd.md'].map(numberOf)).toEqual(['1', '2', '3', '4'])
})

it('gives every page of a folder its number, open or closed', () => {
  expect([...notebookPageNumbersBlock(entries)]).toEqual([['a.md', 1], ['f/b.md', 2], ['f/c.md', 3], ['d.md', 4]])
})

it('moves a page by keyboard as a drag does, within its folder, and says where it went', () => {
  const onReorderFiles = vi.fn()
  render(<NotebookTocBlock entries={entries} activeEntryPath={null} activePagePath={null} onScrollToPage={none} onSelectPage={none} onOpenFile={none} onReorderFiles={onReorderFiles}
    viewMode="list" onViewModeChange={none} totalPages={4} />)
  const press = (name: string, key: string) => fireEvent.keyDown(screen.getByText(name).closest('button')!, { key, altKey: true })
  press('b.md', 'ArrowUp')
  expect(onReorderFiles).not.toHaveBeenCalled()
  press('b.md', 'ArrowDown')
  expect(onReorderFiles).toHaveBeenLastCalledWith('f', ['f/c.md', 'f/b.md'])
  expect(screen.getByRole('status').textContent).toBe('b.md, 2 of 2')
  press('d.md', 'ArrowUp')
  expect(onReorderFiles).toHaveBeenLastCalledWith('', ['d.md', 'a.md'])
})
