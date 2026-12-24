// @vitest-environment jsdom
// A PDF that something else writes again while it is open: the new one is shown, at the place being read.
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { usePdfFileBlock } from '@/components/lego_blocks/hooks/shared/usePdfFileBlock'
import { usePdfReadingPositionBlock } from '@/components/lego_blocks/hooks/shared/usePdfReadingPositionBlock'
import { readPdfReadingPositionBlock } from '@/services/lego_blocks/units/pdfReadingPositionBlock'

const disk = vi.hoisted(() => ({ bytes: new Uint8Array([1, 2, 3]) as Uint8Array | null, size: null as number | null, mtime: 1, onPhone: false, reads: 0, openAtRead: [] as boolean[], isOpen: (): boolean => false, heard: new Set<(change: object) => void>() }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...(await original<object>()),
  isElectron: () => !disk.onPhone,
  isCapacitorNative: () => disk.onPhone,
  getVaultFS: () => ({ stat: async () => ({ size: disk.size ?? disk.bytes?.length ?? 0, mtime: disk.mtime }) }),
}))
vi.mock('@/services/orchestrators/pdfDocumentsOrch', () => ({
  readPdfDocumentOrch: async (path: string) => {
    disk.reads += 1
    disk.openAtRead.push(disk.isOpen())
    if (!disk.bytes) throw new Error('ENOENT: no such file')
    return { path, bytes: disk.bytes.slice(), size: disk.size ?? disk.bytes.length, mtime: disk.mtime, ctime: 0 }
  },
}))
vi.mock('@/services/orchestrators/pdfReadingPositionSyncOrch', () => ({ pushReadingPositionsOrch: async () => {}, readRoamedPdfReadingPositionOrch: async () => null }))
vi.mock('@/services/lego_blocks/integrations/vaultExternalChangeBlock', () => ({
  subscribeExternalVaultChangesBlock: (handler: (change: object) => void) => { disk.heard.add(handler); return () => { disk.heard.delete(handler) } },
}))
vi.mock('@/services/lego_blocks/integrations/pdfWorkerBlock', () => ({ configurePdfWorkerBlock: () => {} }))
const written = async (path = 'a.pdf') => {
  disk.mtime += 1
  await act(async () => {
    for (const handler of disk.heard) handler({ kind: 'change', path, relPath: path })
    await new Promise((resolve) => setTimeout(resolve, 350))
  })
}
beforeEach(() => {
  Object.assign(disk, { bytes: new Uint8Array([1, 2, 3]), size: null, onPhone: false, reads: 0, openAtRead: [], isOpen: (): boolean => false })
  localStorage.clear()
})

it('opens what is there now, and stays as it is when nothing changed or it cannot be read', async () => {
  const { result } = renderHook(() => usePdfFileBlock('a.pdf'))
  await waitFor(() => expect(result.current.sizeBytes).toBe(3))
  const key = result.current.openKey
  await written()
  await written('b.pdf')
  expect(result.current.openKey).toBe(key)
  disk.bytes = null
  await written()
  expect([result.current.openKey, result.current.error, result.current.sizeBytes]).toEqual([key, null, 3])
  disk.bytes = new Uint8Array([1, 2, 4, 5])
  await written()
  expect(result.current.sizeBytes).toBe(4)
  expect([...result.current.file!.data]).toEqual([1, 2, 4, 5])
  expect(result.current.openKey).not.toBe(key)
})

it('the page being read is the page after it', async () => {
  const pane = document.createElement('div')
  let top = 0
  Object.defineProperty(pane, 'scrollTop', { get: () => top, set: (next: number) => { top = next } })
  const page = (n: number) => ({ getBoundingClientRect: () => ({ top: (n - 1) * 1000 - top, bottom: n * 1000 - top, height: 1000 }) }) as unknown as HTMLElement
  const pages = new Map([1, 2, 3, 4].map((n) => [n, page(n)]))
  const refs = { viewportRef: { current: pane }, surfaceRef: { current: pane }, pageRefs: { current: pages } }
  const { rerender } = renderHook(({ numPages, version }) => usePdfReadingPositionBlock({
    path: 'a.pdf', version, enabled: true, numPages, ...refs, metricsByPage: null, displayedScale: 1,
  }), { initialProps: { numPages: 0, version: 0 } })
  rerender({ numPages: 4, version: 0 })
  await act(async () => {
    pane.dispatchEvent(new Event('wheel'))
    top = 2500
    pane.dispatchEvent(new Event('scroll'))
    await new Promise((resolve) => setTimeout(resolve, 60))
  })
  rerender({ numPages: 0, version: 1 })
  top = 0
  rerender({ numPages: 4, version: 1 })
  expect(top).toBe(2500)
  expect(readPdfReadingPositionBlock('a.pdf')).toMatchObject({ page: 3, offset: 0.5 })
})

it.each([['a large one in the desktop app', false, 30 * 1024 * 1024], ['any on a phone', true, 3]])('%s that was only touched is not read again', async (_what, onPhone, size) => {
  Object.assign(disk, { onPhone, size })
  const { result } = renderHook(() => usePdfFileBlock('a.pdf'))
  await waitFor(() => expect(result.current.sizeBytes).toBe(size))
  await written()
  expect(disk.reads).toBe(1)
  expect(result.current.file).not.toBeNull()
})

it('a large one that was replaced is let go before the new one is read', async () => {
  disk.size = 30 * 1024 * 1024
  const { result } = renderHook(() => usePdfFileBlock('a.pdf'))
  await waitFor(() => expect(result.current.file).not.toBeNull())
  disk.isOpen = () => result.current.file !== null
  disk.size += 5
  await written()
  expect([disk.reads, disk.openAtRead]).toEqual([2, [false, false]])
  await waitFor(() => expect(result.current).toMatchObject({ loading: false, error: null, version: 1, sizeBytes: disk.size }))
  expect(result.current.file).not.toBeNull()
})
