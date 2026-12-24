// @vitest-environment jsdom
// What can be done to the cells of a table, and which cells are chosen after.

import { act, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { expect, it } from 'vitest'

import { useTableDocumentEditsBlock } from '@/components/lego_blocks/hooks/shared/useTableDocumentEditsBlock'
import type { TableDocumentBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'

const TABLE = {
  kind: 'xlsx',
  activeSheetId: 'one',
  sheets: [{ id: 'one', name: 'Sheet1', rows: [[{ value: 'a' }, { value: 'b' }, { value: 'c' }], [{ value: 'd' }]] }],
} as unknown as TableDocumentBlock

function table() {
  return renderHook(() => {
    const [draft, setDraft] = useState<TableDocumentBlock | null>(TABLE)
    return useTableDocumentEditsBlock({ draft, loading: false, change: (updater) => setDraft((now) => now && updater(now)) })
  }).result
}
const values = (edits: ReturnType<typeof useTableDocumentEditsBlock>) => edits.rows.map((row) => row.map(({ value }) => value).join('|'))

it('fills up short rows', () => {
  expect(values(table().current)).toEqual(['a|b|c', 'd||'])
})

it('formats the chosen cells only, whichever corner came first', () => {
  const edits = table()
  act(() => edits.current.onSelection({ min: { row: 1, col: 1 }, max: { row: 0, col: 0 } }))
  act(() => edits.current.format((before) => ({ ...before, bold: true })))
  expect(edits.current.rows.map((row) => row.map(({ format }) => !!format?.bold))).toEqual([[true, true, false], [true, true, false]])
  act(() => edits.current.format((before) => ({ ...before, bold: false })))
  expect(edits.current.chosen?.format).toBeUndefined()
})

it('chooses the new columns and brings the last one into view', () => {
  const edits = table()
  act(() => edits.current.addRowsAndColumns(0, 2))
  expect(values(edits.current)).toEqual(['a|b|c||', 'd||||'])
  expect(edits.current.range).toEqual({ start: { row: 0, col: 3 }, end: { row: 0, col: 4 } })
  expect(edits.current.reveal).toEqual({ row: 0, col: 4 })
})

it('chooses the first new row, in the column it was in', () => {
  const edits = table()
  act(() => edits.current.onActiveCell({ row: 0, col: 1 }))
  act(() => edits.current.addRowsAndColumns(2, 0))
  expect(values(edits.current)).toEqual(['a|b|c', 'd||', '||', '||'])
  expect(edits.current.range.start).toEqual({ row: 2, col: 1 })
  expect(edits.current.reveal).toBeNull()
})

it('goes to the column before a deleted one, and keeps the last column', () => {
  const edits = table()
  act(() => edits.current.deleteColumn(2))
  expect(values(edits.current)).toEqual(['a|b', 'd|'])
  expect(edits.current.range.start).toEqual({ row: 0, col: 1 })
  act(() => edits.current.deleteColumn(0))
  act(() => edits.current.deleteColumn(0))
  expect(values(edits.current)).toEqual(['b', ''])
})

it('opens a new sheet at its first cell', () => {
  const edits = table()
  act(() => edits.current.onSelection({ min: { row: 1, col: 2 }, max: { row: 1, col: 2 } }))
  act(() => edits.current.addSheet())
  expect(edits.current.sheet?.name).toBe('Sheet2')
  expect(values(edits.current)).toEqual([''])
  act(() => edits.current.openSheet('one'))
  expect(edits.current.range.start).toEqual({ row: 0, col: 0 })
})
