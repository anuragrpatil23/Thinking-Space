// @vitest-environment jsdom
// Home with a board an agent or a newer app wrote: what this app does not know must not take Home down, nor lose a card.
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import CanvasSurfaceOrch from '@/components/orchestrators/CanvasSurfaceOrch'
import { createCanvasStorageAdapter } from '@/services/lego_blocks/integrations/canvasStorageBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const PATH = 'boards/home.json'
let vault: ReturnType<typeof createMemoryVaultFsBlock>
const start = (tiles: unknown[]) => {
  vault = createMemoryVaultFsBlock({ [PATH]: JSON.stringify({ version: 1, tiles }) })
  setVaultFSInstance(vault.fs)
}
const adapter = () => createCanvasStorageAdapter({ path: PATH, dir: 'boards', version: 1 })
beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
})
afterEach(() => { cleanup(); resetVaultFSInstance(); vi.unstubAllGlobals() })
const place = { x: 10, y: 10, w: 200, h: 200, locked: true }

it('draws a card in a colour it does not know, and one without words, and keeps the colour in the file', async () => {
  start([{ id: 'a', type: 'post-it', text: 'from an agent', color: 'mauve', textColor: 'mauve', ...place }, { id: 'b', type: 'post-it', color: 'yellow', ...place }])
  render(<MemoryRouter><CanvasSurfaceOrch surfaceId="home" storage={adapter()} /></MemoryRouter>)
  await screen.findByText('from an agent')
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 700)) })
  expect(JSON.parse(vault.files.get(PATH)!).tiles[0]).toMatchObject({ color: 'mauve', textColor: 'mauve' })
})

it('keeps two cards that were given one name', async () => {
  start([{ id: 'a', type: 'post-it', text: 'one', color: 'yellow', ...place }, { id: 'a', type: 'post-it', text: 'two', color: 'yellow', ...place }])
  const storage = adapter()
  const tiles = (await storage.read())!
  expect(new Set(tiles.map(tile => tile.id)).size).toBe(2)
  await storage.write([...tiles, { id: 'c', type: 'post-it', text: 'three', color: 'yellow', ...place }])
  expect(JSON.parse(vault.files.get(PATH)!).tiles.map((tile: { text: string }) => tile.text)).toEqual(['one', 'two', 'three'])
})
