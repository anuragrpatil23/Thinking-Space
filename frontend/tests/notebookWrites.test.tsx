// @vitest-environment jsdom
// Ink in the ruled notebook reaches its note. docs/contracts/DURABILITY.md.

import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useNotebookWritesBlock } from '@/components/lego_blocks/hooks/shared/useNotebookWritesBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { splitInkFencedBlock } from '@/services/lego_blocks/units/inkFencedBlock'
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

  it('is written when the notebook is closed at once, together with the sitting', async () => {
    const { result, unmount } = await open()
    act(() => result.current.saveInk([stroke('one')]))
    unmount()
    await result.current.change(text => text.replace('title:', 'read: 1\ntitle:'))
    expect(strokes()).toEqual(['one'])
    expect(vault.files.get(PATH)).toContain('read: 1')
  })
})
