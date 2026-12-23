// @vitest-environment jsdom
// A note opened from somewhere else is shown where it lives in the explorer (useRevealOpenedFileBlock).
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, configure, fireEvent, render, waitFor } from '@testing-library/react'
import VaultExplorerBlock from '@/components/lego_blocks/integrations/VaultExplorerBlock'

// The explorer's first drawing alone can take over a second while the Mac is busy.
configure({ asyncUtilTimeout: 10_000 })
vi.setConfig({ testTimeout: 30_000 })

const LISTINGS: Record<string, { folders: string[]; files: string[] }> = {
  '': { folders: ['a', 'b'], files: [] },
  a: { folders: ['one'], files: [] },
  'a/one': { folders: [], files: ['x.md', 'y.md'] },
  b: { folders: [], files: ['z.md'] },
}
const loadEntries = vi.fn(async (path: string) => {
  if (!LISTINGS[path]) throw new Error(`no folder ${path}`)
  return LISTINGS[path]
})
const explorer = (opened: string | null) => <VaultExplorerBlock loadEntries={loadEntries} onOpenFile={() => undefined} selectedPath={opened} />
const row = (path: string) => document.querySelector(`.ltm-explorer-row[data-path="${path}"]`)
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 30)) })

beforeEach(() => {
  window.localStorage.clear()
  loadEntries.mockClear()
  vi.stubGlobal('CSS', { escape: (text: string) => text })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('opens the folders down to a note opened from somewhere else', async () => {
  const { rerender } = render(explorer(null))
  await waitFor(() => expect(row('a')).not.toBeNull())
  expect(row('a/one')).toBeNull()
  rerender(explorer('a/one/x.md'))
  await waitFor(() => expect(row('a/one/x.md')).not.toBeNull())
  expect(row('b/z.md')).toBeNull()
  rerender(explorer('b/z.md'))
  await waitFor(() => expect(row('b/z.md')).not.toBeNull())
})

it('does so when the explorer is first shown with the note open', async () => {
  render(explorer('a/one/x.md'))
  await waitFor(() => expect(row('a/one/x.md')).not.toBeNull())
})

it('leaves a folder closed that the person closed around the open note', async () => {
  const { rerender } = render(explorer('a/one/x.md'))
  await waitFor(() => expect(row('a/one/x.md')).not.toBeNull())
  fireEvent.click(row('a')!)
  await settle()
  rerender(explorer('a/one/x.md'))
  await settle()
  expect(row('a/one')).toBeNull()
})

it('does not ask for a folder that is not there', async () => {
  render(explorer('a/gone/deep/x.md'))
  await waitFor(() => expect(row('a/one')).not.toBeNull())
  await settle()
  expect(loadEntries.mock.calls.map(([path]) => path).filter(path => path.includes('gone'))).toEqual([])
})

it('leaves a folder closed that the person closed while the way down was still loading', async () => {
  let arrive = () => {}
  const waits = new Promise<void>(done => { arrive = done })
  const load = vi.fn(async (path: string) => { if (path === 'a/one') await waits; return LISTINGS[path] })
  render(<VaultExplorerBlock loadEntries={load} onOpenFile={() => undefined} selectedPath="a/one/x.md" />)
  await waitFor(() => expect(row('a/one')).not.toBeNull())
  await waitFor(() => expect(load).toHaveBeenCalledWith('a/one'))
  fireEvent.click(row('a')!)
  await act(async () => { arrive(); await waits })
  await settle()
  expect(row('a')).not.toBeNull()
  expect(row('a/one')).toBeNull()
})
