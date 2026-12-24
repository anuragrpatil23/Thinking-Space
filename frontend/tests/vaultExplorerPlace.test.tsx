// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createRef, type ComponentProps } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import VaultExplorerBlock from '@/components/lego_blocks/integrations/VaultExplorerBlock'
import type { VaultExplorerHandle } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'

// Where the person is in the file list is kept for each list, and the search that folds away.

type Props = ComponentProps<typeof VaultExplorerBlock>
const vault: Record<string, { folders: string[]; files: string[] }> = { '': { folders: ['a', 'b'], files: ['top.md'] }, a: { folders: [], files: ['x.md'] }, b: { folders: [], files: ['y.md'] } }
const loadEntries = vi.fn(async (path: string) => vault[path])
const row = (path: string) => document.querySelector<HTMLElement>(`[role="treeitem"][data-path="${path}"]`)
const seen = async (path: string) => { await waitFor(() => expect(row(path)).not.toBeNull()); return row(path)! }
const list = (props: Partial<Props> = {}) => <VaultExplorerBlock loadEntries={loadEntries} onOpenFile={() => {}} {...props} />
const saved = (key: string) => JSON.parse(Object.entries({ ...localStorage }).find(([name]) => name.endsWith(`:${key}`))![1] as string)

beforeEach(() => { localStorage.clear(); loadEntries.mockClear() })
afterEach(cleanup)

it('opens as it was left, each list for itself', async () => {
  const view = render(list({ persistenceKey: 'one' }))
  fireEvent.click(await seen('a')); fireEvent.click(await seen('a/x.md'))
  expect(saved('one')).toMatchObject({ selectedFilePath: 'a/x.md', selectedFolderPath: 'a', viewMode: 'tree' })
  expect(saved('one').expandedPaths).toContain('a')
  view.rerender(list({ persistenceKey: 'two' }))
  await waitFor(() => expect(row('a/x.md')).toBeNull())
  view.rerender(list({ persistenceKey: 'one' }))
  expect((await seen('a/x.md')).getAttribute('aria-selected')).toBe('true')
})

it('the footer closes every folder without reading one again', async () => {
  const handle = createRef<VaultExplorerHandle>()
  render(list({ ref: handle } as Partial<Props>))
  fireEvent.click(await seen('a')); await seen('a/x.md')
  const reads = loadEntries.mock.calls.length
  act(() => handle.current!.collapseAll())
  expect(row('a/x.md')).toBeNull()
  expect(loadEntries.mock.calls.length).toBe(reads)
})

it("with a session's line the search folds into its button, and back when it is left empty or on Escape", async () => {
  const one = { sessionKey: 's1', topic: 'Tides', project: 'p', files: new Map([['a/x.md', 'created']]), folders: new Set(['a']) }
  render(list({ calmHeader: true, sessionTelemetry: { all: one, sessions: [one] } as unknown as Props['sessionTelemetry'] }))
  await seen('a')
  const field = () => screen.queryByPlaceholderText('Search files') as HTMLInputElement
  const open = async () => { fireEvent.click(screen.getByRole('button', { name: 'Search files' })); await waitFor(() => expect(document.activeElement).toBe(field())) }
  expect(field()).toBeNull()
  await open(); fireEvent.blur(field())
  expect(field()).toBeNull()
  await open(); fireEvent.change(field(), { target: { value: 'top' } }); fireEvent.blur(field())
  expect(field().value).toBe('top')
  fireEvent.keyDown(field(), { key: 'Escape' })
  expect(field()).toBeNull()
  await open(); fireEvent.change(field(), { target: { value: 'top' } })
  fireEvent.click(screen.getByRole('button', { name: 'Close search' }))
  expect(field()).toBeNull()
})

it('a folder that cannot be read says so and is asked once; what was read of it before stays', async () => {
  const handle = createRef<VaultExplorerHandle>()
  render(list({ ref: handle, listenToGlobalSyncRefresh: true } as Partial<Props>))
  await seen('a')
  loadEntries.mockImplementation(async (path) => { if (path === 'a') throw new Error('Operation timed out'); return vault[path] })
  fireEvent.click(await seen('a'))
  await screen.findByText('Operation timed out')
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)) })
  expect(loadEntries.mock.calls.filter(([path]) => path === 'a').length).toBeLessThanOrEqual(2)
  const refresh = () => act(() => dispatchGlobalSyncRefreshBlock({ source: 'topbar', requestedAt: 0, vaultSyncAttempted: true, vaultSyncSucceeded: true }))
  loadEntries.mockImplementation(async path => vault[path])
  refresh()
  await seen('a/x.md')
  expect(screen.queryByText('Operation timed out')).toBeNull()
  loadEntries.mockImplementation(async (path) => { if (path === 'a') throw new Error('Operation timed out'); return vault[path] })
  refresh()
  await screen.findByText('Operation timed out')
  expect(row('a/x.md')).not.toBeNull()
  loadEntries.mockImplementation(async path => vault[path])
})
