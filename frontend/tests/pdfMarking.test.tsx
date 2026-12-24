// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { usePdfMarkingBlock } from '@/components/lego_blocks/hooks/shared/usePdfMarkingBlock'

// The marks of one PDF, in memory.
const store = vi.hoisted(() => ({ marks: [] as { id: string; mark: Record<string, unknown> }[] }))
vi.mock('@/components/lego_blocks/hooks/shared/usePdfReadingMarksBlock', () => ({
  usePdfReadingMarksBlock: () => ({
    marks: store.marks, annotations: [], canUndo: true, saveState: 'idle', source: null, beforePageRender: async () => undefined,
    readMarks: () => store.marks,
    addMark: (mark: Record<string, unknown>) => { const id = `m${store.marks.length + 1}`; store.marks.push({ id, mark }); return id },
    updateMark: (id: string, patch: object) => { const found = store.marks.find(entry => entry.id === id); if (found) Object.assign(found.mark, patch) },
    removeMark: (id: string) => { store.marks = store.marks.filter(entry => entry.id !== id) },
    undoLastMark: () => { store.marks.pop() },
  }),
}))

const geometry = { naturalWidth: 600, naturalHeight: 800, scale: 1, crop: { left: 0, top: 0, right: 0, bottom: 0 } }
const stroke = (x: number) => [{ x, y: 100 }, { x: x + 10, y: 110 }]

it('keeps a stroke written right after an undo, instead of adding it to the word that is gone', () => {
  const { result } = renderHook(() => usePdfMarkingBlock({
    doc: null, path: 'a.pdf', enabled: true, readable: true, fileSizeBytes: 1, numPages: 1,
    viewportRef: { current: null }, pageRefs: { current: new Map() }, geometryOf: () => geometry,
  }))
  act(() => { result.current.pageProps.onCommitInk?.(1, stroke(0), '') })
  act(() => { result.current.pageProps.onCommitInk?.(1, stroke(20), '') })
  expect(store.marks).toHaveLength(1)
  expect(store.marks[0].mark.strokes).toHaveLength(2)
  act(() => result.current.undoLastMark())
  act(() => { result.current.pageProps.onCommitInk?.(1, stroke(40), '') })
  expect(store.marks).toHaveLength(1)
  expect(store.marks[0].mark.strokes).toHaveLength(1)
})
