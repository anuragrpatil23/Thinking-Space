// @vitest-environment jsdom
// Typing does not go through the page: the editor keeps its text, and the page may lag behind.
// What must never happen then is that the page's older text comes back over what was typed.
// See docs/reference/blocks/notes-and-editor.md and docs/contracts/DURABILITY.md.

import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react'
import { EditorView } from '@codemirror/view'
import { Profiler } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import 'fake-indexeddb/auto'
import { useNoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import { useOpenFileBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileBlock'
import { useNoteComposerOrch } from '@/components/orchestrators/useNoteComposerOrch'
import MarkdownRichEditorBlock from '@/components/lego_blocks/integrations/MarkdownRichEditorBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { tellFileSavedBlock } from '@/services/lego_blocks/units/openFilesBlock'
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
    expect(onChange).toHaveBeenLastCalledWith('one two!', expect.any(Function))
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
    expect(onChange).toHaveBeenLastCalledWith('one\r\ntwo!', expect.any(Function))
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

  // act() draws the page only at its end, as a Mac with its hands full does: the save is over long before it is drawn.
  // The page then took its own save for someone else's, said "changed on disk" and saved nothing more (2026-12-25).
  it('knows its own save, also when the page is drawn long after it', async () => {
    const { vault } = await open('first')
    type(' words')
    await wait(1700)
    type(' more')
    await waitFor(() => expect(vault.files.get(PATH)).toMatch(/first words more$/), { timeout: 5000 })
    expect(screen.queryByText(/changed on disk/)).toBeNull()
  })

  it('keeps a word typed just after Done, before the page is drawn', async () => {
    const { vault } = await open('first')
    const done = screen.getByTitle('Back to reading (Esc)')
    await act(async () => {
      done.click()
      await new Promise(resolve => setTimeout(resolve, 50))
      view().dispatch({ changes: { from: view().state.doc.length, insert: ' word' }, userEvent: 'input.type' })
    })
    await waitFor(() => expect(vault.files.get(PATH)).toBe('first word'), { timeout: 5000 })
  })

  it('shows what another wrote in the moment its own save ended', async () => {
    const { vault } = await open('first')
    const { stat } = vault.fs
    type(' word')
    // Between the write and the look at the date of what was written
    vault.fs.stat = async (path) => {
      if (path === PATH && vault.files.get(PATH) === 'first word') { vault.fs.stat = stat; await vault.fs.write(PATH, 'first word\ntheirs') }
      return stat.call(vault.fs, path)
    }
    await waitFor(() => expect(vault.files.get(PATH)).toContain('theirs'), { timeout: 3000 })
    await waitFor(() => expect(text()).toBe('first word\ntheirs'), { timeout: 3000 })
  })

  it('begins to edit from what is in the file now, also when that is not drawn yet', async () => {
    const { vault } = await open('first')
    await act(async () => { screen.getByTitle('Back to reading (Esc)').click() })
    const edit = screen.getByLabelText('Edit file')
    await act(async () => {
      await vault.fs.write(PATH, 'first\ntheirs')
      tellFileSavedBlock(PATH)
      await new Promise(done => setTimeout(done, 500))
      edit.click()
    })
    await wait(1500)
    expect(vault.files.get(PATH)).toBe('first\ntheirs')
  })

  it('takes in another version of the file, and saves what is typed onto it before the page is drawn', async () => {
    const { vault } = await open('first')
    await wait(400)
    await act(async () => {
      await vault.fs.write(PATH, vault.files.get(PATH)!.replace('first', 'theirs'))
      tellFileSavedBlock(PATH)
      await new Promise(done => setTimeout(done, 700))
      window.dispatchEvent(new Event('pagehide'))
      await new Promise(done => setTimeout(done, 300))
    })
    expect(screen.queryByText(/changed on disk/)).toBeNull()
    type(' mine')
    await waitFor(() => expect(vault.files.get(PATH)).toMatch(/theirs mine$/), { timeout: 5000 })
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

// The text of a file that changed, or was read late, is set; the editor shows it a moment later.
describe('a key in the moment between a new text and the editor showing it', () => {
  it('goes onto the new text in the Explorer, and not the old text over it', () => {
    const { result } = renderHook(() => useOpenFileBlock())
    act(() => { result.current.setContent('one'); result.current.setDraft('one') })
    act(() => {
      result.current.setContent('from elsewhere\none')
      result.current.setDraft('from elsewhere\none')
      result.current.typeDraft('one!', () => 'one')
    })
    expect(result.current.typedRef.current).toBe('from elsewhere\none!')
    expect(result.current.draft).toBe('from elsewhere\none!')
  })

  it('does so on New Note', () => {
    const { result } = renderHook(() => useNoteTextBlock({ savedRef: { current: '' }, everyKey: false }))
    act(() => result.current.setEditorBody('typed', () => ''))
    act(() => {
      result.current.putContent('from the file\ntyped')
      result.current.setEditorBody('typed!', () => 'typed')
    })
    expect(result.current.contentRef.current).toBe('from the file\ntyped!')
    expect(result.current.editorBody).toBe('from the file\ntyped!')
  })
})

it('New Note hears at once that there are words, and that there are none, and of the rest later', () => {
  const { result } = renderHook(() => useNoteTextBlock({ savedRef: { current: '' }, everyKey: false }))
  act(() => result.current.setEditorBody('a'))
  expect(result.current.content).toBe('a')
  act(() => result.current.setEditorBody('ab'))
  expect(result.current.content).toBe('a')
  expect(result.current.contentRef.current).toBe('ab')
  act(() => result.current.setEditorBody(''))
  expect(result.current.content).toBe('')
})

describe('typing on New Note', () => {
  const drawn = vi.fn()
  function Page() {
    const composer = useNoteComposerOrch()
    drawn()
    return <>
      <MarkdownRichEditorBlock value={composer.editorBody} valueTurn={composer.contentTurn} onChange={composer.setEditorBody} currentPath={composer.targetPath ?? ''} enableAiAssist={false} />
      <p data-testid="state">{composer.loadingTargetContent ? 'reading' : composer.saveState}</p>
      <p data-testid="path">{composer.targetPath}</p>
    </>
  }
  const open = async (files: Record<string, string>, hold = false) => {
    const vault = createMemoryVaultFsBlock(files)
    let arrive = () => {}
    const there = hold ? new Promise<void>(done => { arrive = done }) : Promise.resolve()
    const { read, exists } = vault.fs
    const isNote = (path: string) => /^thoughts\/.*\.md$/.test(path)
    vault.fs.read = async path => { if (isNote(path)) await there; return read(path) }
    vault.fs.exists = async path => { if (isNote(path)) await there; return exists(path) }
    setVaultFSInstance(vault.fs)
    render(<MemoryRouter><Page /></MemoryRouter>)
    await waitFor(() => expect(document.querySelector('.cm-editor')).toBeTruthy(), { timeout: 5000 })
    return { vault, arrive: async () => { await act(async () => { arrive() }) } }
  }
  const state = () => screen.getByTestId('state').textContent
  const today = () => { const now = new Date(); return `thoughts/${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.md` }

  it('does not draw the page at every key, keeps a copy, and saves all of it', async () => {
    const { vault } = await open({})
    await waitFor(() => expect(state()).toBe('idle'))
    drawn.mockClear()
    type('thirty letters are typed in this')
    expect(drawn.mock.calls.length).toBeLessThanOrEqual(4)
    await wait(300)
    expect(Object.values({ ...localStorage }).join('')).toContain('typed in this')
    await waitFor(() => expect(vault.files.get(screen.getByTestId('path').textContent!)).toContain('thirty letters are typed in this'), { timeout: 6000 })
    expect(text()).toBe('thirty letters are typed in this')
  })

  it('keeps what is typed while the file is still being read, and the file', async () => {
    const file = '---\ntitle: "A day"\nuuid: "u-1"\n---\n\nWritten this morning.\n'
    const { vault, arrive } = await open({ [today()]: file }, true)
    expect(screen.getByTestId('path').textContent).toBe(today())
    type('Typed')
    await wait(700)
    type(' meanwhile')
    await arrive()
    await waitFor(() => expect(text()).toBe('Written this morning.\nTyped meanwhile'))
    type(' and after')
    await waitFor(() => expect(vault.files.get(today())).toContain('Written this morning.\nTyped meanwhile and after'), { timeout: 6000 })
    expect(text()).toBe('Written this morning.\nTyped meanwhile and after')
  })
})
