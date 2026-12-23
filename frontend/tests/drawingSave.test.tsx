// @vitest-environment jsdom
// A stroke drawn while the drawing is being saved. docs/contracts/DURABILITY.md.

import { act, cleanup, render, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { parseExcalidrawScene, serializeExcalidrawScene } from '@/services/lego_blocks/integrations/excalidrawFileBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const canvas = vi.hoisted(() => ({ elements: [] as Array<Record<string, unknown>>, changed: () => {} }))
// The canvas itself is not under test: a scene that strokes are pushed into.
vi.mock('@/components/lego_blocks/integrations/ExcalidrawDocumentLoaderBlock', () => {
  const Canvas = ({ onApiChange, onSceneChange }: { onApiChange?: (api: unknown) => void; onSceneChange?: (scene: unknown) => void }) => {
    useEffect(() => {
      onApiChange?.({ getSceneElementsBlock: () => canvas.elements, getAppStateBlock: () => ({}), getFilesBlock: () => ({}) })
    }, [onApiChange])
    canvas.changed = () => onSceneChange?.({ elements: [...canvas.elements], appState: {}, files: {} })
    return <div>canvas</div>
  }
  return { ExcalidrawDocumentBlock: Canvas, ExcalidrawDocumentLazyBlock: Object.assign(Canvas, { preload: async () => {} }) }
})

const { default: MarkdownDocumentBlock } = await import('@/components/lego_blocks/integrations/MarkdownDocumentBlock')
const PATH = 'drawings/a.excalidraw.md'
const line = (id: string) => ({ id, type: 'rectangle', x: 0, y: 0, width: 10, height: 10, version: 1 })
const draw = (id: string) => act(() => { canvas.elements.push(line(id)); canvas.changed() })
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
let vault: ReturnType<typeof createMemoryVaultFsBlock>
const saved = () => parseExcalidrawScene(vault.files.get(PATH)!)!.elements.map(element => (element as { id: string }).id)

beforeEach(() => {
  localStorage.clear()
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
  resetVaultFSInstance()
  canvas.elements = [line('one')]
  vault = createMemoryVaultFsBlock({
    [PATH]: serializeExcalidrawScene('---\nexcalidraw-plugin: parsed\n---\n\n```json\n{}\n```\n', { elements: canvas.elements, appState: {}, files: {} }),
  })
  setVaultFSInstance(vault.fs)
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(() => { cleanup(); resetVaultFSInstance(); vi.useRealTimers() })

it('is saved too, and saving then stops', async () => {
  const view = render(<MemoryRouter><MarkdownDocumentBlock path={PATH} initialMode="edit" /></MemoryRouter>)
  await waitFor(() => view.getByText('canvas'))
  act(() => canvas.changed())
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
