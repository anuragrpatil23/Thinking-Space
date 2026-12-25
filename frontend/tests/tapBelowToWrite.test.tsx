// @vitest-environment jsdom
// A finger's tap in the empty paper under a note's last line writes on there, at the end. Everything
// else a finger does on a note that is read stays what it was.

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { EditorView } from '@codemirror/view'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { placeOfCursorHintBlock } from '@/components/lego_blocks/units/editorCursorHintBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault = createMemoryVaultFsBlock()
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))
const { default: MarkdownDocumentBlock } = await import('@/components/lego_blocks/integrations/MarkdownDocumentBlock')

// The editor arrives by itself later in the app; here it is there from the start.
await import('@/components/lego_blocks/integrations/MarkdownRichEditorBlock')

const NOTE = '---\ntitle: Shed\n---\n# Shed\n\nMilk and [rye](https://example.com).\n\n- [ ] Seeds\n'
/** Where the made-up last line ends on the screen. */
const TEXT_ENDS = 300

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  Range.prototype.getClientRects ??= (() => []) as never
  Range.prototype.getBoundingClientRect ??= (() => new DOMRect()) as never
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return this.hasAttribute('data-markdown-nav-root') ? new DOMRect(0, 0, 390, TEXT_ENDS) : new DOMRect()
  })
})
afterEach(() => { cleanup(); document.getSelection()?.removeAllRanges(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const text = () => document.querySelector<HTMLElement>('[data-markdown-nav-root]')!
const paper = () => text().closest<HTMLElement>('.overflow-y-auto')!
const editor = () => document.querySelector<HTMLElement>('.cm-content')

async function open(note = NOTE) {
  vault = createMemoryVaultFsBlock({ 'a.md': note })
  render(<MemoryRouter><MarkdownDocumentBlock path="a.md" active countsAsReading /></MemoryRouter>)
  await waitFor(() => expect(text()).not.toBeNull())
  await act(async () => { await new Promise((done) => setTimeout(done, 60)) })
}

async function tap(on: Element, y: number, { pointerType = 'touch', movedTo = y } = {}) {
  // jsdom has no PointerEvent of its own with a pointerType.
  const down = new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: y, screenX: 100, screenY: y })
  Object.defineProperty(down, 'pointerType', { value: pointerType })
  fireEvent(on, down)
  fireEvent.pointerUp(on)
  fireEvent.click(on, { clientX: 100, clientY: movedTo, screenX: 100, screenY: movedTo })
  await act(async () => { await new Promise((done) => setTimeout(done, 60)) })
}

it('starts writing at the end, with the focus there and the file as it was', async () => {
  await open()
  await tap(paper(), 500)
  await waitFor(() => expect(editor()).not.toBeNull())
  const view = EditorView.findFromDOM(editor()!)!
  expect(view.state.selection.main).toMatchObject({ from: view.state.doc.length, to: view.state.doc.length })
  expect(document.activeElement).toBe(editor())
  expect(vault.files.get('a.md')).toBe(NOTE)
})

it('leaves every other touch as it was', async () => {
  await open()
  await tap(text(), 100)
  await tap(paper(), 100)
  await tap(paper(), 500, { pointerType: 'mouse' })
  await tap(paper(), 500, { pointerType: 'pen' })
  await tap(paper(), 500, { movedTo: 460 })
  await tap(screen.getByRole('checkbox'), 500)
  await tap(screen.getByRole('link', { name: 'rye' }), 500)
  expect(editor()).toBeNull()
})

it('only puts away what is selected', async () => {
  await open()
  document.getSelection()!.selectAllChildren(text())
  await tap(paper(), 500)
  expect(editor()).toBeNull()
})

it('goes on before the canvas an old note still carries, which is not read', () => {
  const canvas = '```thinkspace-canvas v1\n{ "tiles": [] }\n```\n'
  expect(placeOfCursorHintBlock('Milk\n', 'end')).toBe(5)
  expect(placeOfCursorHintBlock(`Milk\n\n${canvas}`, 'end')).toBe(5)
  expect(placeOfCursorHintBlock('', 'end')).toBe(0)
})

it('reads at a tap on the words, and writes when they are held', async () => {
  await open()
  await tap(text().querySelector('p')!, 100)
  expect(editor()).toBeNull()
  const down = new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 })
  Object.defineProperty(down, 'pointerType', { value: 'touch' })
  fireEvent(text().querySelector('p')!, down)
  await waitFor(() => expect(editor()).not.toBeNull(), { timeout: 2_000 })
  expect(vault.files.get('a.md')).toBe(NOTE)
})
