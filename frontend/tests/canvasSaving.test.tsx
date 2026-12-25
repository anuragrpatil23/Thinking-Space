// @vitest-environment jsdom
// The home board: what is typed on it is never replaced by starter tiles, by
// another window's copy, or lost on the way out. docs/contracts/DURABILITY.md.

import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useCanvasSavingBlock } from '@/components/lego_blocks/hooks/shared/useCanvasSavingBlock'
import { useCanvasTilesBlock, type CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'
import { createCanvasStorageAdapter } from '@/services/lego_blocks/integrations/canvasStorageBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const PATH = 'boards/home.json'
const tile = (id: string, text: string): CanvasTile => ({ id, type: 'post-it', x: 0, y: 0, w: 200, h: 200, text, color: 'yellow', locked: true })
const file = (...tiles: CanvasTile[]) => JSON.stringify({ version: 1, tiles })
const STARTERS = [tile('starter', 'double-click to begin')]

let vault: ReturnType<typeof createMemoryVaultFsBlock>
const adapter = () => createCanvasStorageAdapter({ path: PATH, dir: 'boards', version: 1 })
const texts = () => (JSON.parse(vault.files.get(PATH)!).tiles as Array<{ text: string }>).map(entry => entry.text)
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

function openBoard(storage = adapter()) {
  return renderHook(() => {
    const board = useCanvasTilesBlock(STARTERS)
    useCanvasSavingBlock({ storage, tiles: board.tiles, setAllTiles: board.setAllTiles })
    return board
  })
}
function start(...tiles: CanvasTile[]) {
  resetVaultFSInstance()
  vault = createMemoryVaultFsBlock(tiles.length ? { [PATH]: file(...tiles) } : {})
  setVaultFSInstance(vault.fs)
}

beforeEach(() => { localStorage.clear(); vi.useFakeTimers() })
afterEach(() => { cleanup(); resetVaultFSInstance(); vi.useRealTimers() })

describe('the home board', () => {
  it('is not replaced by the starter tiles when it cannot be read, and comes back by itself', async () => {
    start(tile('a', 'mine'))
    const read = vault.fs.read
    vault.fs.read = async () => { throw new Error('not downloaded yet') }
    const { result } = openBoard()
    await pass(1500)
    expect(texts()).toEqual(['mine'])
    vault.fs.read = read
    await pass(5000)
    expect(result.current.tiles.map(entry => entry.id)).toEqual(['a'])
  })

  it('is not replaced when its file is damaged or from a newer version', async () => {
    for (const raw of ['{"version":1,"tiles":[{"id":"a"', '{"version":2,"tiles":[]}']) {
      start()
      vault.files.set(PATH, raw)
      const view = openBoard()
      await pass(3000)
      view.unmount()
      await pass(100)
      expect(vault.files.get(PATH)).toBe(raw)
    }
  })

  it('writes what was typed last when it is left at once', async () => {
    start(tile('a', 'mine'))
    const { result, unmount } = openBoard()
    await pass(1000)
    act(() => result.current.updateTileText('a', 'mine, and more'))
    unmount()
    await pass(0)
    expect(texts()).toEqual(['mine, and more'])
  })

  it('holds the quit until a write that is already running has landed', async () => {
    start(tile('a', 'mine'))
    let quit = (_done: () => void) => {}
    vi.stubGlobal('electronAPI', { onFlushBeforeQuit: (handler: typeof quit) => { quit = handler; return () => {} } })
    const { result } = openBoard()
    await pass(1000)
    const write = vault.fs.write
    vault.fs.write = async (path, data) => { await new Promise(resolve => setTimeout(resolve, 1000)); await write.call(vault.fs, path, data) }
    act(() => result.current.updateTileText('a', 'last words'))
    await pass(600)
    const done = vi.fn()
    quit(done)
    await pass(100)
    expect(done).not.toHaveBeenCalled()
    await pass(1000)
    expect(done).toHaveBeenCalled()
    expect(texts()).toEqual(['last words'])
    vi.unstubAllGlobals()
  })

  it('keeps a post-it made before the board had loaded', async () => {
    start(tile('a', 'mine'))
    const read = vault.fs.read
    vault.fs.read = async (path) => { await new Promise(resolve => setTimeout(resolve, 1000)); return read(path) }
    const { result } = openBoard()
    let id = ''
    act(() => { id = result.current.spawnPostIt(0, 0) })
    act(() => result.current.updateTileText(id, 'early'))
    await pass(1500)
    await pass(2500)
    expect(texts()).toEqual(['mine', 'early'])
  })

  // act() draws the page only at its end, as a Mac with its hands full does.
  it('keeps a post-it made just before the board had loaded, before the page was drawn', async () => {
    start(tile('a', 'mine'))
    const read = vault.fs.read
    vault.fs.read = async (path) => { await new Promise(resolve => setTimeout(resolve, 1000)); return read(path) }
    const { result } = openBoard()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(990)
      result.current.updateTileText(result.current.spawnPostIt(0, 0), 'early')
      await vi.advanceTimersByTimeAsync(100)
    })
    await pass(2500)
    expect(texts()).toEqual(['mine', 'early'])
  })

  it('keeps a post-it made before the board had loaded, also when it is left before that', async () => {
    start(tile('a', 'mine'))
    const read = vault.fs.read
    vault.fs.read = async (path) => { await new Promise(resolve => setTimeout(resolve, 1000)); return read(path) }
    const { result, unmount } = openBoard()
    let id = ''
    act(() => { id = result.current.spawnPostIt(0, 0) })
    act(() => result.current.updateTileText(id, 'early'))
    unmount()
    await pass(5000)
    expect(texts()).toEqual(['mine', 'early'])
  })

  it('stays empty when everything on it was removed: the starter tiles do not come back', async () => {
    start(tile('a', 'mine'))
    const first = openBoard()
    await pass(1000)
    act(() => first.result.current.removeTile('a'))
    await pass(1000)
    first.unmount()
    await pass(100)
    const again = openBoard()
    await pass(1000)
    expect(again.result.current.tiles).toEqual([])
    expect(texts()).toEqual([])
  })

  it('tries a failed write again', async () => {
    start(tile('a', 'mine'))
    const { result } = openBoard()
    await pass(1000)
    const write = vault.fs.write
    vault.fs.write = async () => { throw new Error('disk full') }
    act(() => result.current.updateTileText('a', 'changed'))
    await pass(1000)
    vault.fs.write = write
    await pass(5000)
    expect(texts()).toEqual(['changed'])
  })

  it('keeps what two windows each add, change and remove', async () => {
    start(tile('a', 'a'), tile('b', 'b'), tile('c', 'c'))
    const one = openBoard(adapter())
    const two = openBoard(adapter())
    await pass(1000)
    act(() => one.result.current.updateTileText('a', 'a from one'))
    act(() => one.result.current.removeTile('c'))
    await pass(1000)
    act(() => two.result.current.updateTileText('b', 'b from two'))
    await pass(1000)
    act(() => one.result.current.updateTileText('a', 'a again'))
    await pass(1000)
    expect(texts()).toEqual(['a again', 'b from two'])
  })

  it('brings back what could not be saved on leaving, also after a restart', async () => {
    start(tile('a', 'mine'), tile('b', 'b'))
    const { result, unmount } = openBoard()
    await pass(1000)
    const write = vault.fs.write
    vault.fs.write = async () => { throw new Error('disk full') }
    act(() => result.current.updateTileText('a', 'mine, and more'))
    unmount()
    await pass(100)
    vault.fs.write = write
    vault.files.set(PATH, file(tile('a', 'mine'), tile('b', 'b from elsewhere')))
    const again = openBoard(adapter())
    await pass(100)
    expect(again.result.current.tiles.map(entry => (entry as { text: string }).text)).toEqual(['mine, and more', 'b from elsewhere'])
    await pass(1000)
    expect(texts()).toEqual(['mine, and more', 'b from elsewhere'])
    expect(Object.keys({ ...localStorage })).toEqual([])
  })

  it('keeps the words typed in another window when a card is only moved here', async () => {
    start(tile('a', 'a'))
    const one = openBoard(adapter())
    const two = openBoard(adapter())
    await pass(1000)
    act(() => one.result.current.updateTileText('a', 'a, and an hour of thought'))
    await pass(1000)
    act(() => two.result.current.moveTile('a', 40, 60))
    await pass(1000)
    expect(JSON.parse(vault.files.get(PATH)!).tiles[0]).toMatchObject({ text: 'a, and an hour of thought', x: 40, y: 60 })
  })

  it('keeps both changes when two windows write in the same moment', async () => {
    start(tile('a', 'a'), tile('b', 'b'))
    const one = openBoard(adapter())
    const two = openBoard(adapter())
    await pass(1000)
    const { read } = vault.fs
    const slow = [50, 60]
    vault.fs.read = async (path) => {
      const text = await read(path)
      const wait = slow.shift()
      if (wait) await new Promise(resolve => setTimeout(resolve, wait))
      return text
    }
    act(() => one.result.current.updateTileText('a', 'a from one'))
    act(() => two.result.current.updateTileText('b', 'b from two'))
    await pass(3000)
    expect(texts()).toEqual(['a from one', 'b from two'])
  })

  it('shows what an agent or another window wrote, once the person comes back to it', async () => {
    start(tile('a', 'a'), tile('b', 'b'))
    const { result } = openBoard()
    await pass(1000)
    vault.files.set(PATH, file(tile('a', 'a from an agent'), tile('c', 'new')))
    act(() => result.current.moveTile('b', 5, 5))
    act(() => { window.dispatchEvent(new Event('focus')) })
    await pass(1000)
    const shown = () => result.current.tiles.map(entry => (entry as { text: string }).text)
    // The card moved here stays, though it was removed there.
    expect(shown()).toEqual(['a from an agent', 'b', 'new'])
    expect(texts()).toEqual(shown())
  })
})
