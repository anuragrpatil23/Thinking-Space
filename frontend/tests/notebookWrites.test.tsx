// @vitest-environment jsdom
// Ink in the ruled notebook reaches its note. docs/contracts/DURABILITY.md.

import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useNotebookWritesBlock } from '@/components/lego_blocks/hooks/shared/useNotebookWritesBlock'
import { useRuledNotebookFileBlock } from '@/components/lego_blocks/hooks/shared/useRuledNotebookFileBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { joinInkFencedBlock, splitInkFencedBlock } from '@/services/lego_blocks/units/inkFencedBlock'
import type { InkStroke } from '@/services/lego_blocks/units/inkStrokeBlock'
import { readMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const PATH = 'notes/poem.md'
const stroke = (id: string): InkStroke => ({
  id, anchorText: 'line', anchorContext: '', type: 'freedraw', x: 0, y: 0, width: 1, height: 1,
  points: [[0, 0], [1, 1]], pressures: [0.5, 0.5], simulatePressure: true, strokeColor: '#000', strokeWidth: 1, opacity: 100, createdAt: 1,
})
let vault: ReturnType<typeof createMemoryVaultFsBlock>
const strokes = () => splitInkFencedBlock(vault.files.get(PATH)!).strokes.map(entry => entry.id)

async function open() {
  const view = renderHook(() => useNotebookWritesBlock(PATH, () => {}))
  view.result.current.setFile(await readMarkdownDocument(PATH, { includeHash: false }))
  return view
}

beforeEach(() => {
  resetVaultFSInstance()
  vault = createMemoryVaultFsBlock({ [PATH]: '---\ntitle: "Poem"\n---\nline\n' })
  setVaultFSInstance(vault.fs)
  vi.useFakeTimers()
})
afterEach(() => { cleanup(); resetVaultFSInstance(); vi.useRealTimers() })

describe('ink in the ruled notebook', () => {
  it('is saved stroke after stroke in a note with frontmatter', async () => {
    const { result } = await open()
    act(() => result.current.saveInk([stroke('one')]))
    await act(async () => { await vi.advanceTimersByTimeAsync(700) })
    act(() => result.current.saveInk([stroke('one'), stroke('two')]))
    await act(async () => { await vi.advanceTimersByTimeAsync(700) })
    expect(strokes()).toEqual(['one', 'two'])
  })

  it('is written before the app quits, also when a write is already running', async () => {
    let quit = (_done: () => void) => {}
    vi.stubGlobal('electronAPI', { onFlushBeforeQuit: (handler: typeof quit) => { quit = handler; return () => {} } })
    const { result } = await open()
    const write = vault.fs.write
    vault.fs.write = async (path, data) => { await new Promise(resolve => setTimeout(resolve, 100)); await write.call(vault.fs, path, data) }
    act(() => result.current.saveInk([stroke('one')]))
    await act(async () => { await vi.advanceTimersByTimeAsync(620) })
    const atDone: string[][] = []
    quit(() => atDone.push(strokes()))
    await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
    act(() => result.current.saveInk([stroke('one'), stroke('two')]))
    quit(() => atDone.push(strokes()))
    await act(async () => { await vi.advanceTimersByTimeAsync(500) })
    expect(atDone).toEqual([['one'], ['one', 'two']])
    vi.unstubAllGlobals()
  })

  it('goes into the note as it is now, when something else wrote in it or drew on it', async () => {
    const { result } = await open()
    const draw = async (...ids: string[]) => {
      act(() => result.current.saveInk(ids.map(stroke)))
      await act(async () => { await vi.advanceTimersByTimeAsync(700) })
    }
    await draw('one', 'two')
    // The other one adds a line, draws `theirs`, and rubs out `two`
    vault.files.set(PATH, joinInkFencedBlock('---\ntitle: "Poem"\n---\nline\nnew line', [stroke('one'), stroke('theirs')]))
    await draw('one', 'two', 'three')
    expect(vault.files.get(PATH)).toContain('new line')
    expect(strokes().sort()).toEqual(['one', 'theirs', 'three'])
    // `theirs` is not on this window's pages yet, and is not taken for rubbed out; `one` is
    await draw('three', 'four')
    expect(strokes().sort()).toEqual(['four', 'theirs', 'three'])
  })

  it('and the open notebook shows what something else wrote', async () => {
    vi.useRealTimers()
    const { result } = renderHook(() => useRuledNotebookFileBlock(PATH))
    await waitFor(() => expect(result.current.loading).toBe(false))
    vault.files.set(PATH, joinInkFencedBlock('Other words', [stroke('theirs')]))
    const other = new BroadcastChannel('ltm-vault-sync')
    other.postMessage(PATH)
    await waitFor(() => expect(result.current.content).toContain('Other words'))
    expect(result.current.strokes.map(({ id }) => id)).toEqual(['theirs'])
    other.close()
  })

  it('and shows it on coming back to the app, where no change is heard of (iPhone, iPad)', async () => {
    const { result } = renderHook(() => useRuledNotebookFileBlock(PATH))
    await act(async () => { await vi.advanceTimersByTimeAsync(10) })
    await vault.fs.write(PATH, joinInkFencedBlock('Words from the Mac', [stroke('theirs')]))
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(400) })
    expect(result.current.content).toContain('Words from the Mac')
    expect(result.current.strokes.map(({ id }) => id)).toEqual(['theirs'])
  })

  it('stays when it was drawn while the note was being read again', async () => {
    const { result } = renderHook(() => useRuledNotebookFileBlock(PATH))
    const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
    await wait(10)
    const { read } = vault.fs
    // The disk is slower than the pause after a stroke
    vault.fs.read = async (path) => { const text = await read(path); await new Promise(resolve => setTimeout(resolve, 700)); return text }
    await vault.fs.write(PATH, 'Words from the Mac\n')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    await wait(350)
    act(() => result.current.changeStrokes(all => [...all, stroke('one')]))
    await wait(5000)
    act(() => result.current.changeStrokes(all => [...all, stroke('two')]))
    await wait(5000)
    expect(strokes()).toEqual(['one', 'two'])
    expect(vault.files.get(PATH)).toContain('Words from the Mac')
  })

  it('is written when the notebook is closed at once, together with the sitting', async () => {
    const { result, unmount } = await open()
    act(() => result.current.saveInk([stroke('one')]))
    unmount()
    await result.current.change(text => text.replace('title:', 'read: 1\ntitle:'))
    expect(strokes()).toEqual(['one'])
    expect(vault.files.get(PATH)).toContain('read: 1')
  })
})
