// @vitest-environment jsdom
// The iPhone's files: one folder at a time, a folder's name goes in and its arrow folds it open in place.
import 'fake-indexeddb/auto'
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildExplorerFolderColorCssBlock } from '@/components/lego_blocks/units/appShellPartsBlock'
import { phoneTreeMenuEntriesBlock } from '@/components/lego_blocks/units/phoneFilesMenuBlock'
import PhoneFilesBlock from '@/components/lego_blocks/integrations/PhoneFilesBlock'
import { usePhoneFilesPlaceBlock } from '@/components/lego_blocks/hooks/shared/usePhoneFilesPlaceBlock'
import { invokeNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import { answerNewNoteBlock } from '@/services/lego_blocks/units/newNoteRequestBlock'
import { replaceVaultAssetIndex, replaceVaultFileIndex } from '@/services/lego_blocks/integrations/dbBlock'
import { phoneFileGroupsBlock, phoneFileWhenBlock } from '@/services/lego_blocks/units/phoneFileWordsBlock'

const phone = vi.hoisted(() => ({ native: false, stack: [] as string[] }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async load => ({ ...await load<object>(), isCapacitorNative: () => phone.native }))
vi.mock('@/services/lego_blocks/units/topChromeNativeBridgeBlock', async load => ({
  ...await load<object>(),
  setNativeNavigationStackBlock: async (stack: string[]) => { phone.stack = [...stack] },
  // PushNavigationCoordinator.swift: the page changes, and the step counts when the slide ends
  pushNativeNavigationBlock: async (path: string) => { phone.stack.push(path) },
  pushNativeWithForwardBlock: async (path: string, change: () => void) => { change(); phone.stack.push(path) },
}))

const FILES = ['top.md', 'Projects/plan.md', 'Projects/Garden/pond.md', 'Projects/Garden/Seeds/beans.md', 'Books/year.epub']
const now = Date.now() / 1000
const entries = async (folder: string) => {
  const under = FILES.filter(path => !folder || path.startsWith(`${folder}/`)).map(path => path.slice(folder ? folder.length + 1 : 0))
  return { folders: [...new Set(under.filter(path => path.includes('/')).map(path => path.split('/')[0]))], files: under.filter(path => !path.includes('/')) }
}
const opened = vi.fn()
const actions = { onDeleteFile: vi.fn(async () => true), onMoveTo: vi.fn(async () => true), onDeleteFolder: vi.fn(async () => true) }
const At = () => <output>{useLocation().pathname}</output>
const inRouter = { wrapper: MemoryRouter }
function Page() {
  return <PhoneFilesBlock place={usePhoneFilesPlaceBlock(true, false)} actions={actions} loadEntries={entries} onOpenFile={opened} />
}
const folderRow = (name: RegExp) => screen.findByRole('button', { name })

beforeEach(async () => {
  localStorage.clear()
  phone.native = false
  phone.stack = []
  vi.clearAllMocks()
  await replaceVaultFileIndex(FILES.filter(path => path.endsWith('.md')).map((path, at) => ({ path, size: 1, mtime: now - at * 60 })))
  await replaceVaultAssetIndex([{ path: 'Books/year.epub', size: 1, mtime: now }])
})
afterEach(cleanup)

describe('a folder', () => {
  it('is gone into by its name, and the way back leads out', async () => {
    render(<><Page /><At /></>, inRouter)
    fireEvent.click(await folderRow(/^Projects, 3 files$/))
    expect(await screen.findByRole('heading', { name: 'Projects' })).toBeTruthy()
    fireEvent.click(await screen.findByText('plan'))
    expect(opened).toHaveBeenCalledWith('Projects/plan.md')
    fireEvent.click(screen.getByRole('button', { name: 'Back to Thinking Space' }))
    expect(await screen.findByRole('heading', { name: 'Thinking Space' })).toBeTruthy()
  })

  it('wears its project\'s colour, as on the Mac', async () => {
    const css = buildExplorerFolderColorCssBlock([{ id: 'g', folderPath: 'Projects', color: 'rgb(1, 2, 3)', includeDescendants: true }])
    render(<div className="ltm-app-shell"><style>{css}</style><Page /></div>, inRouter)
    const icon = (await folderRow(/^Projects, 3 files$/)).querySelector('svg')!
    expect(getComputedStyle(icon).color).toBe('rgb(1, 2, 3)')
    expect(getComputedStyle((await folderRow(/^Books/)).querySelector('svg')!).color).not.toBe('rgb(1, 2, 3)')
  })

  it('is folded open by its arrow, as deep as one likes, with its folders only, and stays open', async () => {
    const { unmount } = render(<><Page /><At /></>, inRouter)
    fireEvent.click(await folderRow(/^Show the folders in Projects$/))
    fireEvent.click(await folderRow(/^Show the folders in Garden$/))
    expect(await folderRow(/^Seeds, 1 file$/)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Thinking Space' })).toBeTruthy()
    unmount()
    render(<><Page /><At /></>, inRouter)
    expect(await folderRow(/^Seeds, 1 file$/)).toBeTruthy()
    // One that holds no folder has no arrow
    expect(screen.queryByRole('button', { name: /the folders in (Seeds|Books)/ })).toBeNull()
    fireEvent.click(await folderRow(/^Hide the folders in Projects$/))
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Garden/ })).toBeNull())
  })

  it('is where one comes back to', async () => {
    const { unmount } = render(<><Page /><At /></>, inRouter)
    fireEvent.click(await folderRow(/^Books, 1 file$/))
    await screen.findByRole('heading', { name: 'Books' })
    unmount()
    render(<><Page /><At /></>, inRouter)
    expect(await screen.findByRole('heading', { name: 'Books' })).toBeTruthy()
    expect(await screen.findByText('EPUB')).toBeTruthy()
  })
})

it('the last notes of the whole vault stand on top, and not in a folder', async () => {
  render(<><Page /><At /></>, inRouter)
  const lately = (await screen.findByText('Lately')).nextElementSibling as HTMLElement
  expect(within(lately).getAllByRole('button')[0].dataset.path).toBe('top.md')
  expect(within(lately).getByText('beans')).toBeTruthy()
  fireEvent.click(await folderRow(/^Projects, 3 files$/))
  await screen.findByRole('heading', { name: 'Projects' })
  expect(screen.queryByText('Lately')).toBeNull()
})

it('a file pushed to the left offers Move and Delete', async () => {
  render(<><Page /><At /></>, inRouter)
  fireEvent.click(await folderRow(/^Projects, 3 files$/))
  await screen.findByRole('heading', { name: 'Projects' })
  const row = await screen.findByText('plan')
  // jsdom lays nothing out: the row is as wide as the phone
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(390)
  const touch = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number) => fireEvent[type](row, { pointerType: 'touch', pointerId: 1, clientX: x, clientY: 200 })
  touch('pointerDown', 300); touch('pointerMove', 280); touch('pointerMove', 180); touch('pointerUp', 180)
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
  await waitFor(() => expect(actions.onDeleteFile).toHaveBeenCalledWith('Projects/plan.md'))
  expect(screen.queryByRole('button', { name: 'Move' })).toBeNull()
})

it('a long folder is drawn a piece at a time, also while the index is still read', async () => {
  // Says at once that the end is near when no row is drawn yet, as a real one does
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private tell: (entries: { isIntersecting: boolean }[]) => void) {}
    observe() { this.tell([{ isIntersecting: document.querySelectorAll('[data-path]').length < 80 }]) }
    disconnect() {}
  })
  const many = Array.from({ length: 300 }, (_, at) => `Many/n${at}.md`)
  await replaceVaultFileIndex(many.map(path => ({ path, size: 1, mtime: now })))
  localStorage.setItem('ltm.phoneFiles.v1', JSON.stringify({ trail: ['Many'] }))
  const load = async () => ({ folders: [], files: many.map(path => path.slice(5)) })
  const Long = () => <PhoneFilesBlock place={usePhoneFilesPlaceBlock(true, false)} actions={actions} loadEntries={load} onOpenFile={opened} />
  render(<Long />, inRouter)
  await waitFor(() => expect(document.querySelectorAll('[data-path]')).toHaveLength(80))
  vi.unstubAllGlobals()
})

it('an empty folder has one button, and it begins the first note', async () => {
  const asked = vi.fn()
  const leave = answerNewNoteBlock(asked)
  const Empty = () => <PhoneFilesBlock place={usePhoneFilesPlaceBlock(true, false)} actions={actions} loadEntries={async () => ({ folders: [], files: [] })} onOpenFile={opened} />
  await replaceVaultFileIndex([])
  await replaceVaultAssetIndex([])
  render(<Empty />, inRouter)
  fireEvent.click(await screen.findByRole('button', { name: 'Write your first note' }))
  expect(asked).toHaveBeenLastCalledWith(null)
  leave()
})

describe('the pencil', () => {
  it('starts a note in the folder one is in, on New Note; at the top where new notes go', async () => {
    const asked = vi.fn()
    const leave = answerNewNoteBlock(asked)
    localStorage.setItem('ltm.phoneFiles.v1', JSON.stringify({ trail: ['Projects/Garden'] }))
    const { container, unmount } = render(<><Page /><At /></>, inRouter)
    fireEvent.click(await screen.findByRole('button', { name: 'New note in Garden' }))
    expect(asked).toHaveBeenLastCalledWith('Projects/Garden')
    expect(container.querySelector('output')?.textContent).toBe('/new-thought')
    unmount()
    localStorage.clear()
    render(<Page />, inRouter)
    fireEvent.click(await screen.findByRole('button', { name: 'New note' }))
    expect(asked).toHaveBeenLastCalledWith(null)
    leave()
  })

  it('is a step over the folder, so Back leads there and not out of it', async () => {
    phone.native = true
    localStorage.setItem('ltm.phoneFiles.v1', JSON.stringify({ trail: ['Projects/Garden'] }))
    const { result } = renderHook(() => usePhoneFilesPlaceBlock(true, false), inRouter)
    await act(() => result.current.writeHere())
    expect(phone.stack).toEqual(['/thinking-space', '/thinking-space', '/new-thought'])
    act(() => { void invokeNativeBackHandlerBlock() })
    expect(result.current.folder).toBe('Projects/Garden')
    act(() => { void invokeNativeBackHandlerBlock() })
    expect(result.current.folder).toBe('')
  })
})

describe('the phone’s own steps', () => {
  it('one for each folder gone into, so that the dock’s Back goes out of them', async () => {
    phone.native = true
    const { result } = renderHook(() => usePhoneFilesPlaceBlock(true, false), inRouter)
    await act(() => result.current.enter('Projects/Garden')) // two deep at once, from the open tree
    expect(phone.stack).toHaveLength(2)
    expect(result.current.steps()).toHaveLength(2)
    act(() => { void invokeNativeBackHandlerBlock() })
    expect(result.current.folder).toBe('')
    expect(result.current.steps()).toHaveLength(1)
  })

  it('a second touch while the folder slides in is not another step', async () => {
    phone.native = true
    const { result } = renderHook(() => usePhoneFilesPlaceBlock(true, false), inRouter)
    await act(async () => { await Promise.all([result.current.enter('Books'), result.current.enter('Books')]) })
    expect(phone.stack).toHaveLength(2)
    expect(result.current.cameFrom).toBe('')
  })

  it('started inside a folder, Back knows the way out; the whole tree has no steps', async () => {
    phone.native = true
    localStorage.setItem('ltm.phoneFiles.v1', JSON.stringify({ trail: ['Projects', 'Projects/Garden'] }))
    const { result } = renderHook(() => usePhoneFilesPlaceBlock(true, false), inRouter)
    expect(phone.stack).toHaveLength(3)
    act(() => result.current.setWholeTree(true))
    expect(phone.stack).toHaveLength(1)
    expect(await invokeNativeBackHandlerBlock()).toBe(false)
    expect(phone.stack).toHaveLength(1)
    act(() => result.current.setWholeTree(false))
    expect(result.current.folder).toBe('Projects/Garden')
    expect(phone.stack).toHaveLength(3)
  })
})

describe('when, and under which heading', () => {
  const today = new Date(2026, 11, 24, 15, 0)
  const on = (...at: [number, number, number, number?]) => new Date(at[0], at[1], at[2], at[3] ?? 12).getTime()

  it('the time today, the day this week, the date before that', () => {
    expect(phoneFileWhenBlock(on(2026, 11, 24, 9), today)).toMatch(/9/)
    expect(phoneFileWhenBlock(on(2026, 11, 23, 0), today)).toBe('Yesterday')
    expect(phoneFileWhenBlock(on(2026, 11, 18), today)).toMatch(/Friday/)
    expect(phoneFileWhenBlock(on(2025, 11, 1), today)).toMatch(/2025/)
  })

  it('the newest first; one just made on top; a folder with a map keeps its map’s order', () => {
    const lines = new Map([['a.md', on(2026, 9, 1)], ['b.md', on(2026, 11, 23)], ['c.md', on(2025, 9, 1)]].map(([path, changedAt]) => [path as string, { changedAt: changedAt as number, words: '' }]))
    const groups = phoneFileGroupsBlock(['a.md', 'b.md', 'c.md', 'new.md'], lines, null, today)
    expect(groups.map(group => group.paths)).toEqual([['new.md'], ['b.md'], ['a.md'], ['c.md']])
    expect(groups.map(group => group.heading)).toEqual([null, 'This week', expect.stringMatching(/^October$/), expect.stringMatching(/October.*2025/)])
    expect(phoneFileGroupsBlock(['a.md', 'b.md', 'x.md'], lines, [{ heading: 'Read first', paths: ['b.md', 'a.md'] }], today)).toEqual([{ heading: null, paths: ['x.md'] }, { heading: 'Read first', paths: ['b.md', 'a.md'] }])
  })
})

it('what is written for AI stands together at the end, unless the folder\'s map has a place for it', () => {
  const lines = new Map(['CLAUDE.md', 'AGENTS.md', 'a.md'].map((path, at) => [path, { changedAt: Date.now() - at * 40 * 86_400_000, words: '' }]))
  const paths = ['CLAUDE.md', 'AGENTS.md', 'a.md', 'my claude.md']
  expect(phoneFileGroupsBlock(paths, lines, null).slice(-1)).toEqual([{ heading: 'For AI', paths: ['AGENTS.md', 'CLAUDE.md'], isForAi: true }])
  expect(phoneFileGroupsBlock(paths, lines, null).flatMap(group => group.paths).sort()).toEqual([...paths].sort())
  expect(phoneFileGroupsBlock(['CLAUDE.md', 'a.md'], lines, [{ heading: 'Read first', paths: ['CLAUDE.md'] }])).toEqual([{ heading: null, paths: ['a.md'] }, { heading: 'Read first', paths: ['CLAUDE.md'] }])
})

describe('the three dots of the whole tree', () => {
  it('lead back to one folder at a time, and choose how the tree is shown', () => {
    const back = vi.fn()
    const show = vi.fn()
    const rows = phoneTreeMenuEntriesBlock(back, 'compact', show).flatMap((row) => 'onClick' in row ? [row] : [])
    expect(rows.map((row) => [row.label, row.checked])).toEqual([
      ['One folder at a time', false], ['Tree view', false], ['Outline view', true], ['Grid view', false],
    ])
    rows[0].onClick?.()
    rows[3].onClick?.()
    expect(back).toHaveBeenCalledOnce()
    expect(show).toHaveBeenCalledWith('grid')
  })
})

describe('by keys', () => {
  const at = () => document.activeElement as HTMLElement
  const press = (key: string) => fireEvent.keyDown(at(), { key })
  const seen = (path: string) => [...document.querySelectorAll<HTMLElement>('button[data-path]')].filter(row => row.dataset.path === path).pop()!

  it('the arrows go from row to row, fold a folder and go out of it, as in the wide list', async () => {
    render(<><Page /><At /></>, inRouter)
    await folderRow(/^Show the folders in Projects$/)
    act(() => seen('Projects').focus())
    press('ArrowDown')
    expect(at().dataset.path).toBe('Books')
    press('ArrowUp')
    expect(at().dataset.path).toBe('Projects')
    press('ArrowRight')
    await folderRow(/^Garden, 2 files$/)
    press('ArrowRight')
    expect(at().dataset.path).toBe('Projects/Garden')
    press('ArrowLeft')
    expect(at().dataset.path).toBe('Projects')
    press('ArrowLeft')
    expect(screen.queryByRole('button', { name: /^Garden/ })).toBeNull()
    press('End')
    expect(at()).toBe(seen('top.md'))
    press('Home')
    expect(at()).toBe(document.querySelector('button[data-path]'))
    // Into the folder and out again: the focus goes along
    act(() => seen('Projects').focus())
    fireEvent.click(at())
    await screen.findByRole('heading', { name: 'Projects' })
    await waitFor(() => expect(at().dataset.path).toBe('Projects/Garden'))
    press('ArrowLeft')
    await screen.findByRole('heading', { name: 'Thinking Space' })
    await waitFor(() => expect(at().dataset.path).toBe('Projects'))
  })

  it('End reaches the last file of a folder that is not drawn whole', async () => {
    const files = Array.from({ length: 200 }, (_, n) => `n${String(n).padStart(3, '0')}.md`)
    const Long = () => <PhoneFilesBlock place={usePhoneFilesPlaceBlock(true, false)} actions={actions} loadEntries={async () => ({ folders: [], files })} onOpenFile={opened} />
    render(<Long />, inRouter)
    await screen.findByText('n000')
    act(() => seen('n000.md').focus())
    press('End')
    await waitFor(() => expect(at().dataset.path).toBe('n199.md'))
  })

  it('keys in a field, and with a command key, stay what they are', async () => {
    render(<><Page /><At /></>, inRouter)
    await folderRow(/^Show the folders in Projects$/)
    act(() => seen('Projects').focus())
    fireEvent.keyDown(at(), { key: 'ArrowDown', metaKey: true })
    expect(at().dataset.path).toBe('Projects')
  })
})
