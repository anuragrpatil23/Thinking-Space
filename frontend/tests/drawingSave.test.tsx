// @vitest-environment jsdom
// Saving a drawing: what was drawn is in its file or in a draft, whatever happens around the save.
// See docs/contracts/DURABILITY.md.

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { invokeNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { parseExcalidrawScene, serializeExcalidrawScene } from '@/services/lego_blocks/integrations/excalidrawFileBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const canvas = vi.hoisted(() => ({ elements: [] as Array<Record<string, unknown>>, changed: () => {} }))
// The canvas itself is not under test: a scene that strokes are pushed into.
vi.mock('@/components/lego_blocks/integrations/ExcalidrawDocumentLoaderBlock', () => {
  const Canvas = ({ onApiChange, onSceneChange }: { onApiChange?: (api: unknown) => void; onSceneChange?: (scene: unknown) => void }) => {
    useEffect(() => {
      onApiChange?.({ getSceneElementsBlock: () => canvas.elements, getAppStateBlock: () => ({}), getFilesBlock: () => ({}), replaceSceneElementsBlock: (next: typeof canvas.elements) => { canvas.elements = [...next]; return true } })
    }, [onApiChange])
    canvas.changed = () => onSceneChange?.({ elements: [...canvas.elements], appState: {}, files: {} })
    return <div>canvas</div>
  }
  return { ExcalidrawDocumentBlock: Canvas, ExcalidrawDocumentLazyBlock: Object.assign(Canvas, { preload: async () => {} }) }
})

const { default: MarkdownDocumentBlock } = await import('@/components/lego_blocks/integrations/MarkdownDocumentBlock')
// Its own name in each test: what was read of a file is remembered for some seconds.
let PATH = ''
let count = 0
const line = (id: string) => ({ id, type: 'rectangle', x: 0, y: 0, width: 10, height: 10, version: 1 })
const draw = (id: string) => act(() => { canvas.elements.push(line(id)); canvas.changed() })
/** In small steps, so that the page is drawn between a save's start and its end, as it is for a person. */
const pass = async (ms: number) => {
  for (let left = ms; left > 0; left -= 100) await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(left, 100)) })
}
let vault: ReturnType<typeof createMemoryVaultFsBlock>
let outside: ((change: { kind: string; relPath: string }) => void) | null = null
vi.mock('@/services/lego_blocks/integrations/vaultExternalChangeBlock', async (original) => ({
  ...await original<object>(),
  subscribeExternalVaultChangesBlock: (listener: typeof outside) => { outside = listener; return () => { outside = null } },
}))
const drawing = (elements: Array<Record<string, unknown>>) => serializeExcalidrawScene('---\nexcalidraw-plugin: parsed\n---\n\n```json\n{}\n```\n', { elements, appState: {}, files: {} })
const drafts = () => [...vault.files].filter(([path]) => path.includes('/drafts/')).map(([, text]) => text).join('\n') + Object.values({ ...localStorage }).join('\n')
const failWrites = () => {
  const write = vault.fs.write
  vault.fs.write = async (path, data) => { if (path === PATH) { await new Promise(done => setTimeout(done, 150)); throw new Error('disk full') } await write.call(vault.fs, path, data) }
  return () => { vault.fs.write = write }
}
async function open(elements: Array<Record<string, unknown>>, props: Record<string, unknown> = {}) {
  canvas.elements = [...elements]
  vault.files.set(PATH, drawing(elements))
  const view = render(<MemoryRouter><MarkdownDocumentBlock path={PATH} initialMode="edit" showCloseButton {...props} /></MemoryRouter>)
  await waitFor(() => view.getByText('canvas'))
  act(() => canvas.changed()) // the canvas says "changed" once as it opens, which is no stroke
  return view
}
const saved = () => parseExcalidrawScene(vault.files.get(PATH)!)!.elements.map(element => (element as { id: string }).id)

beforeEach(() => {
  localStorage.clear()
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
  resetVaultFSInstance()
  PATH = `drawings/${count += 1}.excalidraw.md`
  vault = createMemoryVaultFsBlock()
  setVaultFSInstance(vault.fs)
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(async () => { cleanup(); await pass(100); resetVaultFSInstance(); vi.useRealTimers() })

it('a stroke drawn during a save is saved too, and saving then stops', async () => {
  await open([line('one')])
  draw('two')
  const write = vault.fs.write
  let release = () => {}
  vault.fs.write = async (path, data) => {
    if (path === PATH) { vault.fs.write = write; await new Promise<void>(resolve => { release = resolve }) }
    await write.call(vault.fs, path, data)
  }
  await pass(2300)
  // In the scene, and not announced yet: the canvas says so a moment later, and a save cancels that.
  canvas.elements.push(line('three'))
  release()
  await pass(300)
  expect(saved()).toEqual(['one', 'two'])
  await pass(3000)
  expect(saved()).toEqual(['one', 'two', 'three'])
  let writes = 0
  vault.fs.write = async (path, data) => { if (path === PATH) writes += 1; await write.call(vault.fs, path, data) }
  await pass(8000)
  expect(writes).toBe(0)
})

const many = Array.from({ length: 40 }, (_, at) => line(`old-${at}`))

it('opening one writes nothing', async () => {
  let writes = 0
  const write = vault.fs.write
  vault.fs.write = async (path, data) => { writes += 1; await write.call(vault.fs, path, data) }
  await open([line('one')])
  await pass(6000)
  expect(writes).toBe(0)
})

it('one that suddenly holds almost nothing is not saved by itself, once and not every two seconds, but is when the person asks', async () => {
  await open(many)
  const { read } = vault.fs
  let looks = 0
  vault.fs.read = async (path) => { looks += 1; return read.call(vault.fs, path) }
  act(() => { canvas.elements = [line('left')]; canvas.changed() })
  await pass(2500)
  expect(screen.getByText(/Auto-save was skipped/)).toBeTruthy()
  looks = 0
  const told = screen.getByText(/Auto-save was skipped/)
  await pass(6000)
  expect(looks).toBe(0)
  expect(screen.getByText(/Auto-save was skipped/)).toBe(told)
  expect(saved()).toHaveLength(40)
  act(() => { fireEvent.click(screen.getByTitle('Back to reading (Esc)')) })
  await waitFor(() => expect(saved()).toEqual(['left']))
})

it('after a refusal, the next stroke is a new reason to try', async () => {
  await open(many)
  act(() => { canvas.elements = [line('left')]; canvas.changed() })
  await pass(2500)
  act(() => { canvas.elements = [...many, line('new')]; canvas.changed() })
  await pass(2500)
  await waitFor(() => expect(saved()).toHaveLength(41))
})

it('a save that fails is tried again by itself', async () => {
  await open([line('one')])
  const mend = failWrites()
  draw('two')
  await pass(2500)
  expect(saved()).toEqual(['one'])
  mend()
  await pass(2500)
  await waitFor(() => expect(saved()).toEqual(['one', 'two']))
})

it('Done and ✕ save first, and stay when that fails', async () => {
  const onClose = vi.fn()
  await open([line('one')], { onClose })
  const mend = failWrites()
  draw('two')
  act(() => { fireEvent.click(screen.getByTitle('Back to reading (Esc)')) })
  await pass(300)
  expect(screen.getByTitle('Back to reading (Esc)')).toBeTruthy()
  act(() => { fireEvent.click(screen.getByLabelText('Close')) })
  await pass(300)
  expect(onClose).not.toHaveBeenCalled()
  mend()
  act(() => { fireEvent.click(screen.getByLabelText('Close')) })
  await waitFor(() => expect(onClose).toHaveBeenCalled())
  expect(saved()).toEqual(['one', 'two'])
})

it('the phone’s Back is Done: saved first, and still open when that fails', async () => {
  await open([line('one')])
  draw('two')
  const works = failWrites()
  let back = invokeNativeBackHandlerBlock()
  await pass(400)
  expect(await back).toBe(true)
  expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy()
  works()
  back = invokeNativeBackHandlerBlock()
  await pass(400)
  expect(await back).toBe(true) // the drawing stays open, read and no longer drawn on
  expect(screen.queryByRole('button', { name: 'Done' })).toBeNull()
  expect(saved()).toEqual(['one', 'two'])
  expect(await invokeNativeBackHandlerBlock()).toBe(false)
})

it('leaving before the save keeps the strokes as a draft', async () => {
  const view = await open([line('one')])
  draw('two')
  view.unmount()
  expect(Object.values({ ...localStorage }).join('')).toContain('two')
})

it('one changed by something else is not written over, nor taken off the screen', async () => {
  await open([line('one')])
  draw('two')
  await vault.fs.write(PATH, drawing([line('one'), line('elsewhere')]))
  act(() => outside?.({ kind: 'change', relPath: PATH }))
  await pass(400)
  expect(canvas.elements.map(element => element.id)).toEqual(['one', 'two'])
  await pass(5000)
  expect(saved()).toEqual(['one', 'elsewhere'])
  expect(drafts()).toContain('two')
  // Nothing is tried while the person has not chosen.
  let looks = 0
  const { stat } = vault.fs
  vault.fs.stat = async (path) => { if (path === PATH) looks += 1; return stat.call(vault.fs, path) }
  await pass(6000)
  expect(looks).toBe(0)
  act(() => { fireEvent.click(screen.getByText('Load latest file version')) })
  await pass(3000)
  expect(saved()).toEqual(['one', 'elsewhere'])
})

it('strokes that are not in the file yet have a copy, which goes once they are', async () => {
  await open([line('one')])
  const mend = failWrites()
  draw('two')
  await pass(300)
  draw('three')
  await pass(2500)
  expect(drafts()).toContain('three')
  mend()
  await pass(2500)
  await waitFor(() => expect(saved()).toEqual(['one', 'two', 'three']))
  await waitFor(() => expect(drafts()).not.toContain('three'))
})

it('so does the first stroke, before a second one follows', async () => {
  await open([line('one')])
  failWrites()
  draw('two')
  await pass(1500)
  expect(drafts()).toContain('two')
})

it('and so does a stroke drawn while a save ran, before the next save', async () => {
  await open([line('one')])
  draw('two')
  const write = vault.fs.write
  let release = () => {}
  vault.fs.write = async (path, data) => {
    if (path === PATH) { vault.fs.write = write; await new Promise<void>(resolve => { release = resolve }) }
    await write.call(vault.fs, path, data)
  }
  await pass(2300)
  draw('three')
  release()
  await pass(1300)
  expect(saved()).toEqual(['one', 'two'])
  expect(drafts()).toContain('three')
})

it('a stroke after something else wrote the file does not go over what that wrote', async () => {
  await open([line('one')])
  await vault.fs.write(PATH, drawing([line('one'), line('elsewhere')]))
  act(() => outside?.({ kind: 'change', relPath: PATH }))
  await pass(500)
  draw('two')
  await pass(5000)
  expect(saved()).toEqual(['one', 'elsewhere'])
  expect(drafts()).toContain('two')
})

const strokesOf = async (inFile: Array<Record<string, unknown>>, drawn: Array<Record<string, unknown>>, id = 'earlier') => {
  const { computeExcalidrawDeltaBlock } = await import('@/services/lego_blocks/units/excalidrawSceneDeltaBlock')
  const { writeDurableDraftBlock } = await import('@/services/lego_blocks/integrations/noteDraftJournalStoreBlock')
  await writeDurableDraftBlock({ id, kind: 'excalidraw-delta', targetPath: PATH, createdTarget: false, updatedAt: '2026-12-23T10:00:00.000Z', content: JSON.stringify(computeExcalidrawDeltaBlock(inFile as never, drawn as never)) })
}

it('strokes put back leave what was drawn since on another device, and are not offered again', async () => {
  await strokesOf([line('one'), line('gone')], [line('one'), line('mine')])
  await open([line('one'), line('gone'), line('from the Mac')])
  fireEvent.click(await screen.findByText('Restore them'))
  await pass(4000)
  expect(saved().sort()).toEqual(['from the Mac', 'mine', 'one'])
  expect([...vault.files.keys()].filter(file => file.includes('/drafts/'))).toEqual([])
  cleanup()
  render(<MemoryRouter><MarkdownDocumentBlock path={PATH} initialMode="edit" /></MemoryRouter>)
  await pass(1000)
  expect(screen.queryByText('Restore them')).toBeNull()
})

it('strokes that did reach the file are not offered, and their draft goes', async () => {
  await strokesOf([line('one')], [line('one'), line('mine')])
  await open([line('one'), line('mine')])
  await pass(500)
  expect(screen.queryByText('Restore them')).toBeNull()
  expect([...vault.files.keys()].filter(file => file.includes('/drafts/'))).toEqual([])
})

it('only a draft that does not know what was deleted says that it may come back', async () => {
  const { writeDurableDraftBlock } = await import('@/services/lego_blocks/integrations/noteDraftJournalStoreBlock')
  await strokesOf([line('one')], [line('one'), line('mine')])
  const { unmount } = await open([line('one')])
  await screen.findByText('Restore them')
  expect(screen.queryByText(/bring back something you deleted/)).toBeNull()
  unmount()
  await writeDurableDraftBlock({ id: 'earlier', kind: 'excalidraw-delta', targetPath: PATH, createdTarget: false, updatedAt: '2026-12-23T10:00:00.000Z', content: JSON.stringify({ order: ['one', 'mine'], changed: [line('mine')] }) })
  await open([line('one')])
  await screen.findByText(/bring back something you deleted/)
})

// act() draws the page only at its end, as a Mac with its hands full does.
it('a stroke drawn just before a refresh stays, though the page has not been drawn since', async () => {
  await open([line('one')])
  const { dispatchGlobalSyncRefreshBlock } = await import('@/services/lego_blocks/units/globalSyncRefreshBlock')
  let asked = 0
  const { read } = vault.fs
  vault.fs.read = async (path) => { if (path === PATH) asked += 1; return read.call(vault.fs, path) }
  await act(async () => {
    canvas.elements.push(line('two'))
    canvas.changed()
    dispatchGlobalSyncRefreshBlock({ source: 'topbar', requestedAt: 0, vaultSyncAttempted: true, vaultSyncSucceeded: true })
  })
  await pass(300)
  expect(asked).toBe(0)
  await pass(3000)
  expect(saved()).toEqual(['one', 'two'])
})

it('Done just after a stroke saves it, though the page has not been drawn since', async () => {
  await open([line('one')])
  const done = screen.getByTitle('Back to reading (Esc)')
  await act(async () => {
    canvas.elements.push(line('two'))
    canvas.changed()
    done.click()
    await vi.advanceTimersByTimeAsync(300)
  })
  await pass(1000)
  expect(saved()).toEqual(['one', 'two'])
})
