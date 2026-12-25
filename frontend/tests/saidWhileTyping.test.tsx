// @vitest-environment jsdom
// Where the focus stays put while a mark moves, VoiceOver is told of the mark: the `/` menu of a note, the cells of a sheet.

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { EditorView } from '@codemirror/view'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import 'fake-indexeddb/auto'
import MarkdownRichEditorBlock from '@/components/lego_blocks/integrations/MarkdownRichEditorBlock'
import TableShownCellBlock from '@/components/lego_blocks/units/TableShownCellBlock'

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {}
  Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
  globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof IntersectionObserver
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof window.matchMedia
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('points the note at the marked row of the / menu, follows the arrows, and lets go at Escape', async () => {
  vi.spyOn(EditorView.prototype, 'coordsAtPos').mockReturnValue({ left: 10, right: 11, top: 10, bottom: 20 })
  render(<MemoryRouter><MarkdownRichEditorBlock value="" onChange={() => undefined} currentPath="a.md" enableAiAssist={false} /></MemoryRouter>)
  const note = document.querySelector<HTMLElement>('.cm-content')!
  const view = EditorView.findFromDOM(note)!
  act(() => { view.dispatch({ changes: { from: 0, insert: '/' }, selection: { anchor: 1 }, userEvent: 'input.type' }) })
  const list = await waitFor(() => screen.getByRole('listbox', { name: 'Insert' }))
  const marked = () => document.getElementById(note.getAttribute('aria-activedescendant') ?? '')
  expect(note.getAttribute('aria-controls')).toBe(list.id)
  const first = marked()
  expect(first?.getAttribute('aria-selected')).toBe('true')
  fireEvent.keyDown(note, { key: 'ArrowDown' })
  expect(marked()?.getAttribute('aria-selected')).toBe('true')
  expect(marked()).not.toBe(first)
  fireEvent.keyDown(note, { key: 'Escape' })
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(note.hasAttribute('aria-activedescendant')).toBe(false)
})

it("names the field of a sheet's cell as a spreadsheet does", () => {
  const props = { rowData: '73.7', rowIndex: 2, columnIndex: 1, active: false, focus: false, disabled: false, setRowData: () => undefined, stopEditing: () => undefined, insertRowBelow: () => undefined, duplicateRow: () => undefined, deleteRow: () => undefined, getContextMenuItems: () => [] }
  render(<TableShownCellBlock {...props} columnData={{ col: 1, shown: () => '73.7', format: () => '' }} />)
  expect(screen.getByRole('textbox', { name: 'B3' })).toBeTruthy()
})
