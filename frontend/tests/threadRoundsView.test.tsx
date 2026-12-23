// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { untilDrawnBlock } from './helpers/untilDrawnBlock'
import { useLatestThreadRoundsBlock, useThreadRoundsBlock } from '@/components/lego_blocks/hooks/useThreadRoundsBlock'
import { OpeningPictureBlock } from '@/components/lego_blocks/units/ui/LoadedPictureBlock'
import { linkThreadsFolderOrch, listThreadRoundsOrch, threadsFolderStandingOrch } from '@/services/orchestrators/threadRoundsOrch'

const app = (api: object) => { (window as unknown as { electronAPI?: unknown }).electronAPI = api }
afterEach(() => { cleanup(); app({}); delete (window as unknown as { electronAPI?: unknown }).electronAPI })

it('shows a picture, and the same one large after a click', async () => {
  const read = vi.fn(async () => 'data:image/png;base64,AA')
  render(<OpeningPictureBlock pictureKey="a" title="look.png" alt="The new list" read={read} />)
  await untilDrawnBlock(() => screen.getByAltText('The new list'))
  fireEvent.click(screen.getByRole('button', { name: 'Make look.png large' }))
  const dialog = screen.getByRole('dialog', { name: 'look.png' })
  await untilDrawnBlock(() => within(dialog).getByAltText('The new list'))
  fireEvent.click(within(dialog).getByLabelText('Close'))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('says why a picture cannot be shown', async () => {
  render(<OpeningPictureBlock pictureKey="a" title="look.png" alt="x" read={async () => { throw new Error('That file is not on this Mac.') }} />)
  await untilDrawnBlock(() => screen.getByText('That file is not on this Mac.'))
})

/** A linked folder with rounds in it, as the app's doors give it; `files` by their path. */
function linked(files: Record<string, string>, more: object = {}) {
  let tell: ((id: string) => void) | null = null
  const describe = vi.fn(async (_id: string, path: string) => {
    const under = Object.keys(files).filter(name => name.startsWith(`${path}/`)).map(name => name.slice(path.length + 1))
    if (under.length === 0) throw new Error('ENOENT')
    return { type: 'folder', folders: [...new Set(under.filter(name => name.includes('/')).map(name => name.split('/')[0]))], files: under.filter(name => !name.includes('/')).map(name => ({ name, size: 1 })) }
  })
  app({
    threadsSettingsRead: async () => ({ repo: 'ada/talks' }),
    linkedFoldersCodeRemotes: async () => [{ owner: 'ada', repo: 'talks', branch: 'main' }],
    linkedFoldersList: async () => [{ id: 'other', path: '/work/other', kind: 'code', available: true }, { id: 'f1', path: '/work/talks', kind: 'code', available: true }],
    linkedFoldersCodeDescribe: describe,
    linkedFoldersCodeReadData: async (_id: string, path: string) => files[path],
    linkedFoldersCodeWatch: async () => 'w1',
    linkedFoldersCodeUnwatch: async () => undefined,
    onLinkedFoldersCodeChanged: (listener: (id: string) => void) => { tell = listener; return () => { tell = null } },
    ...more,
  })
  return { files, describe, change: () => tell?.('w1') }
}
const written = (says: string) => JSON.stringify({ at: '2026-12-23T09:00:00Z', by: 'w', says, files: [], answer: null })
const FILES = { 'rounds/1/20261223T090000-a.json': written('One'), 'rounds/2/20261223T100000-b.json': written('Two'), 'rounds/2/notes.json': '{}' }

it('gives the rounds of the topic asked for, and never those of the one before', async () => {
  linked({ ...FILES })
  const { result, rerender } = renderHook(({ topic }: { topic: number | null }) => useThreadRoundsBlock(topic), { initialProps: { topic: 1 as number | null } })
  await untilDrawnBlock(() => expect(result.current.map(({ says }) => says)).toEqual(['One']))
  rerender({ topic: 2 })
  expect(result.current).toEqual([])
  await untilDrawnBlock(() => expect(result.current.map(({ says }) => says)).toEqual(['Two']))
  rerender({ topic: null })
  expect(result.current).toEqual([])
  const latest = renderHook(() => useLatestThreadRoundsBlock())
  await untilDrawnBlock(() => expect(latest.result.current).toEqual({ 1: '2026-12-23T09:00:00Z', 2: '2026-12-23T10:00:00Z' }))
})

it('reads again when the folder changes, without a timer, and keeps the same list when nothing changed', async () => {
  const folder = linked({ ...FILES })
  const { result } = renderHook(() => useThreadRoundsBlock(1))
  await untilDrawnBlock(() => expect(result.current).toHaveLength(1))
  const first = result.current
  const asked = folder.describe.mock.calls.length
  await act(async () => { folder.change() })
  await untilDrawnBlock(() => expect(folder.describe.mock.calls.length).toBeGreaterThan(asked))
  expect(result.current).toBe(first)
  folder.files['rounds/1/20261223T110000-c.json'] = written('Later')
  await act(async () => { folder.change() })
  await untilDrawnBlock(() => expect(result.current).toHaveLength(2))
})

it('is empty where no copy of the repository is linked, or the app cannot be asked', async () => {
  expect(renderHook(() => useThreadRoundsBlock(1)).result.current).toEqual([])
  const folder = linked({ ...FILES }, { linkedFoldersCodeRemotes: async () => [] })
  expect(await listThreadRoundsOrch(1)).toEqual([])
  expect(await threadsFolderStandingOrch()).toEqual({ repo: 'ada/talks', isLinked: false })
  expect(folder.describe).not.toHaveBeenCalled()
})

it('knows a renamed copy by its rounds, and takes none when two could be it', async () => {
  const renamed = (folders: string[]) => linked({ ...FILES }, { linkedFoldersList: async () => folders.map(path => ({ id: path, path, kind: 'code', available: true })) })
  renamed(['/work/mine'])
  expect(await listThreadRoundsOrch(1)).toHaveLength(1)
  renamed(['/work/mine', '/work/yours'])
  expect(await listThreadRoundsOrch(1)).toEqual([])
})

it('lets a folder go again that is another repository\'s', async () => {
  const remove = vi.fn(async () => [])
  const rows = [{ id: 'f9', path: '/work/x', kind: 'code', available: true }]
  linked({}, { linkedFoldersCodeRemotes: async () => [], linkedFoldersList: async () => [], linkedFoldersAdd: async () => rows, linkedFoldersRemove: remove })
  await expect(linkThreadsFolderOrch()).rejects.toThrow('not a copy of ada/talks')
  expect(remove).toHaveBeenCalledWith('f9')
  linked({}, { linkedFoldersCodeRemotes: async () => [], linkedFoldersList: async () => rows, linkedFoldersAdd: async () => rows, linkedFoldersRemove: remove })
  expect(await linkThreadsFolderOrch()).toBe(false)
  expect(remove).toHaveBeenCalledTimes(1)
})
