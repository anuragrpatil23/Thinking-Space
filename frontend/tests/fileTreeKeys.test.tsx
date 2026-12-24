// @vitest-environment jsdom
// The file list by keys (useFileTreeKeysBlock): one Tab stop, arrows from row to row, folders that say whether they are open.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, configure, fireEvent, render, waitFor } from '@testing-library/react'
import VaultExplorerBlock from '@/components/lego_blocks/integrations/VaultExplorerBlock'

configure({ asyncUtilTimeout: 10_000 })
vi.setConfig({ testTimeout: 30_000 })

const LISTINGS: Record<string, { folders: string[]; files: string[] }> = {
  '': { folders: ['a', 'b'], files: ['last.md'] },
  a: { folders: [], files: ['x.md', 'y.md'] },
  b: { folders: [], files: [] },
}
const onOpenFile = vi.fn()
const row = (path: string) => document.querySelector<HTMLElement>(`[role="treeitem"][data-path="${path}"]`)
const at = () => (document.activeElement as HTMLElement).dataset.path
const press = (key: string) => { fireEvent.keyDown(document.activeElement!, { key }) }

beforeEach(async () => {
  window.localStorage.clear()
  onOpenFile.mockClear()
  vi.stubGlobal('CSS', { escape: (text: string) => text })
  render(<VaultExplorerBlock loadEntries={async (path: string) => LISTINGS[path]} onOpenFile={onOpenFile} selectedPath={null} />)
  await waitFor(() => expect(row('last.md')).not.toBeNull())
  document.documentElement.setAttribute('data-keyboard-nav', '')
  act(() => { document.querySelector<HTMLElement>('[role="tree"]')!.focus() })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('is one stop for Tab, and the focus goes on to a row', () => {
  expect(at()).toBe('a')
  expect([...document.querySelectorAll<HTMLElement>('[role="treeitem"]')].every(each => each.tabIndex === -1)).toBe(true)
})

it('a press between two rows with the mouse moves nothing', () => {
  document.documentElement.removeAttribute('data-keyboard-nav')
  const tree = document.querySelector<HTMLElement>('[role="tree"]')!
  act(() => { (document.activeElement as HTMLElement).blur(); tree.focus() })
  expect(document.activeElement).toBe(tree)
  press('ArrowDown')
  expect(at()).toBe('a')
})

it('moves, opens and closes with the arrows', async () => {
  press('ArrowUp')
  expect(at()).toBe('a')
  expect(row('a')!.getAttribute('aria-expanded')).toBe('false')
  press('ArrowRight')
  await waitFor(() => expect(row('a/x.md')).not.toBeNull())
  expect(row('a')!.getAttribute('aria-expanded')).toBe('true')
  expect(at()).toBe('a')
  press('ArrowRight')
  expect(at()).toBe('a/x.md')
  expect(row('a/x.md')!.getAttribute('aria-level')).toBe('2')
  press('ArrowDown')
  expect(at()).toBe('a/y.md')
  press('ArrowLeft')
  expect(at()).toBe('a')
  press('ArrowLeft')
  await waitFor(() => expect(row('a/x.md')).toBeNull())
  press('End')
  expect(at()).toBe('last.md')
  press('Home')
  expect(at()).toBe('a')
  expect(onOpenFile).not.toHaveBeenCalled()
})

it('Shift-Tab leaves the list instead of coming back into it', async () => {
  const tree = document.querySelector<HTMLElement>('[role="tree"]')!
  fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true })
  expect(tree.tabIndex).toBe(-1)
  await waitFor(() => expect(tree.tabIndex).toBe(0))
})
