// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const index = vi.hoisted(() => ({ notes: [] as { path: string; mtime: number; size: number }[], written: undefined as undefined | (() => void) }))
vi.mock('@/services/lego_blocks/integrations/dbBlock', () => ({
  getVaultIndexPaths: async () => index.notes.map(note => note.path),
  getVaultIndexRecordsByPaths: async (paths: string[]) => index.notes.filter(note => paths.includes(note.path)),
  onCacheTablesWrittenBlock: (_tables: string[], listener: () => void) => { index.written = listener; return () => { index.written = undefined } },
}))

import { useVaultFilesVersionBlock } from '@/components/lego_blocks/hooks/shared/useVaultFilesVersionBlock'

const file = (path: string, mtime = 1) => ({ path, mtime, size: 1 })
const isMap = (path: string) => path.endsWith('_map.md')
let root: Root
let version = -1
function Probe() { version = useVaultFilesVersionBlock(isMap); return null }
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(300) })
const write = async (notes: typeof index.notes) => { index.notes = notes; act(() => index.written!()); await settle() }

describe('useVaultFilesVersionBlock', () => {
  beforeEach(async () => {
    vi.useFakeTimers()
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    index.notes = [file('a.md'), file('x/_map.md')]
    root = createRoot(document.createElement('div'))
    act(() => root.render(<Probe />))
    await settle()
  })
  afterEach(() => { act(() => root.unmount()); vi.useRealTimers() })

  it('stays put when nothing came, went, or was edited that the page lists', async () => {
    expect(version).toBe(0)
    await write([file('x/_map.md'), file('a.md', 9)])
    expect(version).toBe(0)
  })

  it('goes up for a new file, one that left, and an edit to a file the page asked about', async () => {
    await write([file('a.md'), file('b.md'), file('x/_map.md')])
    expect(version).toBe(1)
    await write([file('a.md'), file('x/_map.md')])
    expect(version).toBe(2)
    await write([file('a.md'), file('x/_map.md', 5)])
    expect(version).toBe(3)
  })

  it('stops listening when the page closes', () => {
    act(() => root.unmount())
    expect(index.written).toBeUndefined()
    root = createRoot(document.createElement('div'))
  })
})
