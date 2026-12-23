// @vitest-environment jsdom
// Editing an Excel file on its own screen: which cells can be typed in, and what the person is told first.

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'
import { GARDEN_SHEET, madeUpWorkbook, partsOfWorkbook } from './helpers/madeUpWorkbook'

type Row = Record<string, string>
type Column = { disabled: (at: { rowData: Row; rowIndex: number }) => boolean }
interface GridProps {
  value: Row[]
  columns: Column[]
  onChange: (rows: Row[], operations: unknown[]) => void
  onActiveCellChange: (at: { cell: { row: number; col: number } }) => void
  onSelectionChange: (at: { selection: { min: { row: number; col: number }; max: { row: number; col: number } } }) => void
}
let grid: GridProps
// As the library does: the columns are the ones it started with.
vi.mock('react-datasheet-grid', async (original) => ({
  ...await original<object>(),
  DataSheetGrid: (props: GridProps) => {
    const [columns] = useState(props.columns)
    grid = { ...props, columns }
    return (
      <div className="dsg-container">
        <p>the grid</p>
        <div className="dsg-row dsg-row-header"><div className="dsg-cell ts-table-column-header ts-table-column-header-1">B</div></div>
        <div className="dsg-row"><div className="dsg-cell dsg-cell-gutter">4</div><div className="dsg-cell">a cell of row 4</div></div>
      </div>
    )
  },
}))
const { default: TableDocumentBlock } = await import('@/components/lego_blocks/integrations/TableDocumentBlock')

let file: Uint8Array
const open = async () => {
  render(<TableDocumentBlock path="Garden.xlsx" />)
  await waitFor(() => screen.getByText('the grid'))
}
const locked = (row: number, col: number) => grid.columns[col].disabled({ rowData: grid.value[row], rowIndex: row })
const choose = (row: number, col: number) => act(() => grid.onSelectionChange({ selection: { min: { row, col }, max: { row, col } } }))
const type = (row: number, col: number, text: string) => act(() => grid.onChange(grid.value.map((line, at) => (at === row ? { ...line, [`c${col}`]: text } : line)), []))

beforeEach(() => {
  resetVaultFSInstance()
  file = madeUpWorkbook()
  const { fs } = createMemoryVaultFsBlock({ 'Garden.xlsx': '' })
  setVaultFSInstance({ ...fs, readBytes: async () => file, writeBytes: async (path: string, bytes: Uint8Array) => { if (path === 'Garden.xlsx') file = bytes } } as never)
})
afterEach(() => { cleanup(); resetVaultFSInstance() })

it('the pencil lets a person type, but not in a formula or a merged cell', async () => {
  await open()
  expect(locked(2, 1)).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Edit table' }))
  expect([locked(2, 1), locked(2, 3), locked(3, 3), locked(0, 1)]).toEqual([false, true, true, true])
})

it('shows the formula, says results are old, and saves only the changed cell', async () => {
  await open()
  choose(2, 3)
  expect(screen.getByText('=B3*C3')).toBeTruthy()
  expect(screen.queryByText(/before the last change/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Edit table' }))
  type(2, 1, '21')
  expect(screen.getByText(/before the last change/)).toBeTruthy()
  type(4, 0, '=A1')
  expect(screen.getByText(/saved as text/)).toBeTruthy()
  type(4, 0, 'Fern')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => screen.getByText('Saved.'))
  expect(partsOfWorkbook(file)['xl/worksheets/sheet1.xml']).toBe(GARDEN_SHEET.replace('<c r="B3"><v>20</v></c>', '<c r="B3"><v>21</v></c>'))
  expect(screen.getByText(/before the last change/)).toBeTruthy()
})

it('a formula without a stored result says so, and cannot be turned into nothing', async () => {
  file = madeUpWorkbook({ 'xl/worksheets/sheet1.xml': GARDEN_SHEET.replace('<f>B3*C3</f><v>30</v>', '<f>B3*C3</f>') })
  await open()
  fireEvent.click(screen.getByRole('button', { name: 'Edit table' }))
  choose(2, 3)
  expect(screen.getByText(/No result in the file yet/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Replace with its result' })).toBeNull()
})

it('a formula becomes a plain value only when asked, and one that others copy never', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: 'Edit table' }))
  choose(3, 3)
  expect(screen.getByText(/Other cells copy this formula/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Replace with its result' })).toBeNull()
  choose(2, 3)
  fireEvent.click(screen.getByRole('button', { name: 'Replace with its result' }))
  expect(locked(2, 3)).toBe(false)
  expect(grid.value[2].c3).toBe('30')
})

it('says why a row or column cannot be deleted, where a person tries it', async () => {
  await open()
  fireEvent.contextMenu(screen.getByText('a cell of row 4'))
  expect(screen.queryByText(/Not possible here/)).toBeNull() // only while editing
  fireEvent.click(screen.getByRole('button', { name: 'Edit table' }))
  for (const [place, item] of [['a cell of row 4', 'Delete row 4'], ['B', 'Delete column B']]) {
    fireEvent.contextMenu(screen.getByText(place))
    expect(screen.getByText(item).closest('button')!.disabled).toBe(true)
    expect(screen.getByText(/Not possible here. Formulas/)).toBeTruthy()
    expect(screen.getByText(/Excel can do it/)).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
  }
})
