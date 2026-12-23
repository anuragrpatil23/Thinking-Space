// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const files = new Map<string, string>()
const write = vi.fn(async (path: string, data: string) => { files.set(path, data) })
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({
  getVaultFS: () => ({
    exists: async (path: string) => [...files.keys()].some((name) => name === path || name.startsWith(`${path}/`)),
    mkdir: async () => undefined,
    list: async (dir: string) => ({ files: [...files.keys()].filter((name) => name.startsWith(`${dir}/`)).map((name) => name.slice(dir.length + 1)), folders: [] }),
    read: async (path: string) => files.get(path) ?? Promise.reject(new Error('missing')),
    write,
  }),
}))

import { useEpubReadingPositionBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingPositionBlock'
import { readEpubReadingPositionBlock, writeEpubReadingPositionBlock } from '@/services/lego_blocks/units/epubReaderBlock'
import { writePdfReadingPositionBlock } from '@/services/lego_blocks/units/pdfReadingPositionBlock'
import { readRoamedPdfReadingPositionOrch } from '@/services/orchestrators/pdfReadingPositionSyncOrch'

const OTHER = '.thinking-space/reading-positions/bbbbbb.json'
const BOOK = 'books/a.epub'
const HERE = 'epubcfi(/6/2!/4/2)'
const THERE = 'epubcfi(/6/8!/4/6)'
const other = (at: number) => files.set(OTHER, JSON.stringify({ [BOOK]: { cfi: THERE, fraction: 0.4, at }, 'books/b.pdf': { page: 7, offset: 0, at } }))

beforeEach(() => { files.clear(); write.mockClear(); window.localStorage.clear(); vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('a book’s place between devices', () => {
  it('opens where another device was last, and keeps that device’s time', async () => {
    writeEpubReadingPositionBlock(BOOK, HERE, 0.1, 1000)
    other(2000)
    const { result } = renderHook(() => useEpubReadingPositionBlock(BOOK, true))
    const later = await result.current.begin().later(readEpubReadingPositionBlock(BOOK))
    expect(later?.cfi).toBe(THERE)
    expect(readEpubReadingPositionBlock(BOOK)).toEqual({ cfi: THERE, fraction: 0.4, at: 2000 })
  })

  it('stays where it is when this device was here last', async () => {
    writeEpubReadingPositionBlock(BOOK, HERE, 0.1, 3000)
    other(2000)
    const { result } = renderHook(() => useEpubReadingPositionBlock(BOOK, true))
    const opening = result.current.begin()
    expect(await opening.later(opening.best())).toBeNull()
  })

  it('does not move a reader who has begun', async () => {
    other(2000)
    const { result } = renderHook(() => useEpubReadingPositionBlock(BOOK, true))
    const opening = result.current.begin()
    result.current.touch()
    expect(await opening.later(null)).toBeNull()
  })

  it('records nothing by being opened, and once read tells the other devices once', async () => {
    const { result } = renderHook(() => useEpubReadingPositionBlock(BOOK, true))
    result.current.begin()
    result.current.record(HERE, 0.1)
    expect(readEpubReadingPositionBlock(BOOK)).toBeNull()
    result.current.touch()
    writePdfReadingPositionBlock('books/b.pdf', { page: 3, offset: 0.5 }, 50)
    for (let i = 0; i < 20; i += 1) result.current.record(HERE, 0.1)
    expect(write).not.toHaveBeenCalled()
    await act(async () => { await vi.advanceTimersByTimeAsync(5100) })
    expect(write).toHaveBeenCalledOnce()
    const sent = JSON.parse(write.mock.calls[0][1])
    expect(sent[BOOK].cfi).toBe(HERE)
    expect(sent['books/b.pdf'].page).toBe(3)
  })

  it('leaves a PDF’s place in the same file as it was', async () => {
    other(2000)
    expect(await readRoamedPdfReadingPositionOrch('books/b.pdf')).toEqual({ page: 7, offset: 0, at: 2000 })
    expect(await readRoamedPdfReadingPositionOrch(BOOK)).toBeNull()
  })

  it('does not send a book assembled in the app', async () => {
    const { result } = renderHook(() => useEpubReadingPositionBlock('textbook-book:2:x', false))
    result.current.begin(); result.current.touch(); result.current.record(HERE, 0.1)
    await act(async () => { await vi.advanceTimersByTimeAsync(6000) })
    expect(write).not.toHaveBeenCalled()
    expect(readEpubReadingPositionBlock('textbook-book:2:x')?.cfi).toBe(HERE)
  })
})
