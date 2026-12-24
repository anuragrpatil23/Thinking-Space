// @vitest-environment jsdom
// Typing does not go through the page: the editor keeps its text, and the page may lag behind.
// What must never happen then is that the page's older text comes back over what was typed.
// See docs/reference/blocks/notes-and-editor.md and docs/contracts/DURABILITY.md.

import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { EditorView } from '@codemirror/view'
import { Profiler } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import MarkdownRichEditorBlock from '@/components/lego_blocks/integrations/MarkdownRichEditorBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const { default: MarkdownDocumentBlock } = await import('@/components/lego_blocks/integrations/MarkdownDocumentBlock')

const view = () => EditorView.findFromDOM(document.querySelector<HTMLElement>('.cm-editor')!)!
const text = () => view().state.doc.toString()
const type = (words: string) => {
  for (const char of words) act(() => { view().dispatch({ changes: { from: view().state.doc.length, insert: char }, userEvent: 'input.type' }) })
}
const wait = (ms: number) => act(async () => { await new Promise(done => setTimeout(done, ms)) })

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {}
  Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
  globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof IntersectionObserver
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof window.matchMedia
})
beforeEach(() => { localStorage.clear(); setVaultFSInstance(createMemoryVaultFsBlock().fs) })
afterEach(async () => { cleanup(); await wait(50); resetVaultFSInstance() })

describe('an editor that keeps its own text', () => {
  const onChange = vi.fn()
  const editor = (value: string, valueTurn: number, more: object = {}) => (
    <MemoryRouter><MarkdownRichEditorBlock value={value} valueTurn={valueTurn} onChange={onChange} currentPath="a.md" enableAiAssist={false} {...more} /></MemoryRouter>
  )
  const open = async (value: string) => {
    onChange.mockClear()
    const page = render(editor(value, 0))
    await waitFor(() => expect(text()).toBe(value.replace(/\r\n/g, '\n')))
    return page
  }

  it('is not put back to the text its page still has, however often the page is drawn', async () => {
    const page = await open('one')
    type(' two')
    page.rerender(editor('one', 0, { className: 'other' }))
    page.rerender(editor('one t', 0)) // the page was told in the middle of the word
    // react-codemirror puts a value off while someone types: 200 ticks of a timer, longer on a busy computer.
    await wait(1500)
    expect(text()).toBe('one two')
    type('!')
    expect(onChange).toHaveBeenLastCalledWith('one two!')
  })

  it('takes a text that something else put there, also the one it began with, and does not call that typing', async () => {
    const page = await open('one')
    type(' two')
    onChange.mockClear()
    page.rerender(editor('one', 1))
    expect(text()).toBe('one')
    page.rerender(editor('from the file', 2))
    await wait(350)
    expect(text()).toBe('from the file')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('keeps the cursor on its word when that happens', async () => {
    const page = await open('one two three')
    act(() => view().dispatch({ selection: { anchor: 7 } }))
    page.rerender(editor('zero one two three', 1))
    expect(view().state.selection.main.head).toBe(12)
  })

  it('keeps the line ends of a Windows file on lines nobody touched', async () => {
    await open('one\r\ntwo')
    type('!')
    expect(onChange).toHaveBeenLastCalledWith('one\r\ntwo!')
  })
})

describe('typing in an open note', () => {
  const PATH = 'notes/typed.md'
  const open = async (content: string) => {
    const vault = createMemoryVaultFsBlock({ [PATH]: content })
    setVaultFSInstance(vault.fs)
    const drawn = vi.fn()
    render(<MemoryRouter><Profiler id="page" onRender={drawn}><MarkdownDocumentBlock path={PATH} initialMode="edit" /></Profiler></MemoryRouter>)
    await waitFor(() => expect(document.querySelector('.cm-editor')).toBeTruthy(), { timeout: 5000 })
    await wait(300)
    drawn.mockClear()
    return { vault, drawn }
  }

  // Counted and not timed, so it says the same on a busy Mac. It was one for every key.
  it('does not draw the page at every key', async () => {
    const { drawn } = await open('---\ntitle: A\n---\nfirst')
    type(' and thirty more letters are typed here')
    expect(drawn.mock.calls.length).toBeLessThanOrEqual(3)
  })

  it('has a copy on the device a moment later, and is in the file soon after, with the properties', async () => {
    const { vault } = await open('---\ntitle: A\n---\nfirst')
    type(' words')
    await wait(300)
    expect(Object.values({ ...localStorage }).join('')).toContain('first words')
    await waitFor(() => expect(vault.files.get(PATH)).toMatch(/^---\ntitle: A\n(updated_at: .*\n)?---\nfirst words$/), { timeout: 5000 })
    expect(text()).toBe('first words')
  })

  it('moves properties typed at the top to the header, once and not twice', async () => {
    const { vault } = await open('')
    type('---\na: 1\n---body')
    await wait(500)
    expect(text()).toBe('body')
    type(' more')
    await waitFor(() => expect(vault.files.get(PATH)).toMatch(/^---\na: 1\n(updated_at: .*\n)?---\nbody more$/), { timeout: 5000 })
    expect(screen.queryByText(/changed on disk/)).toBeNull()
  })

  // docs/contracts/EDITOR.md, "The file stays what was typed".
  it.each([
    ['Windows', '---\r\ntitle: A\r\ncreated_at: "x"\r\n---\r\n\r\none\r\ntwo\r\nlast', '\r\n'],
    ['its own', '---\ntitle: A\ncreated_at: "x"\n---\n\none\ntwo\nlast', '\n'],
    ['both kinds of', '---\r\ntitle: A\r\ncreated_at: "x"\r\n---\r\n\none\r\ntwo\nlast', '\r\n'],
    ['Windows (and no properties)', 'one\r\ntwo\r\nlast', ''],
  ])('leaves a file with %s line ends as it is, but for the line typed on', async (_which, file, end) => {
    const { vault } = await open(file)
    type('!')
    await waitFor(() => expect(vault.files.get(PATH)).toMatch(/last!$/), { timeout: 5000 })
    const written = vault.files.get(PATH)!.replace(new RegExp(`updated_at: .*${end}`), '')
    expect(written).toBe(`${file}!`)
  })
})
