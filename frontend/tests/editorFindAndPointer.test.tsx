// @vitest-environment jsdom
// Find in the note, and what the pointer and a paste do, in the note editor as the page has it.

import 'fake-indexeddb/auto'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { EditorView } from '@codemirror/view'
import { createRef, type ComponentProps } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import MarkdownRichEditorBlock, { type MarkdownRichEditorBlockHandle } from '@/components/lego_blocks/integrations/MarkdownRichEditorBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const TEXT = 'beans and peas\n\nmore beans, see [[Garden plan]]\n'

beforeAll(() => {
  Range.prototype.getClientRects ??= (() => []) as never
  Range.prototype.getBoundingClientRect ??= (() => new DOMRect()) as never
})
afterEach(() => { cleanup(); resetVaultFSInstance(); vi.restoreAllMocks() })

async function open(props: Partial<ComponentProps<typeof MarkdownRichEditorBlock>> = {}) {
  const handle = createRef<MarkdownRichEditorBlockHandle>()
  const onChange = vi.fn()
  const all = { ref: handle, value: TEXT, onChange, currentPath: 'notes/a.md', enableAiAssist: false, ...props }
  const { container, rerender } = render(<MarkdownRichEditorBlock {...all} />)
  await waitFor(() => expect(container.querySelector('.cm-content')).not.toBeNull())
  const content = container.querySelector<HTMLElement>('.cm-content')!
  return { handle, onChange, content, view: EditorView.findFromDOM(content)!, change: (more: typeof props) => rerender(<MarkdownRichEditorBlock {...all} {...more} />) }
}
/** ⌘ on a Mac, Ctrl elsewhere: CodeMirror goes by the platform, which is not a Mac here. */
const press = (content: HTMLElement, key: string, more = {}) => fireEvent.keyDown(content, { key, ctrlKey: true, ...more })

describe('find in the note', () => {
  it('says how many there are, and steps through them', async () => {
    const onFindMatches = vi.fn()
    const { content, handle, change } = await open({ findQuery: null, onFindMatches })
    change({ findQuery: { text: 'beans', matchCase: false, wholeWord: false } as never, onFindMatches })
    await waitFor(() => expect(onFindMatches).toHaveBeenLastCalledWith(expect.objectContaining({ count: 2 })))
    const at = () => onFindMatches.mock.lastCall![0].current
    const first = at()
    act(() => handle.current!.stepFind(1))
    expect(at()).not.toBe(first)
    act(() => { press(content, 'g') })
    expect(at()).toBe(first)
  })

  it("opens the page's find bar with the keys, by the newest handler", async () => {
    const [older, newer] = [vi.fn(), vi.fn()]
    const { content, change } = await open({ findQuery: null, onFindRequest: older })
    change({ findQuery: null, onFindRequest: newer })
    press(content, 'f')
    expect(older).not.toHaveBeenCalled()
    expect(newer).toHaveBeenCalledOnce()
  })
})

describe('the pointer', () => {
  it('opens a link with ⌘ or Ctrl held, and puts the cursor without', async () => {
    const onOpenWikilink = vi.fn()
    const { content, view } = await open({ onOpenWikilink })
    vi.spyOn(view, 'posAtCoords').mockReturnValue(TEXT.indexOf('Garden') + 2)
    fireEvent.mouseDown(content)
    expect(onOpenWikilink).not.toHaveBeenCalled()
    fireEvent.mouseDown(content, { ctrlKey: true, shiftKey: true })
    expect(onOpenWikilink).toHaveBeenCalledWith('Garden plan', true)
  })

  it('opens the menu, whose formatting changes the text and can be undone', async () => {
    const { content, view, handle } = await open()
    act(() => view.dispatch({ selection: { anchor: 0, head: 5 } }))
    fireEvent.contextMenu(content, { clientX: 5, clientY: 5 })
    fireEvent.click(await screen.findByText('Bold'))
    expect(view.state.doc.toString()).toBe(TEXT.replace('beans', '**beans**'))
    expect(screen.queryByText('Bold')).toBeNull()
    act(() => handle.current!.undo())
    expect(view.state.doc.toString()).toBe(TEXT)
    act(() => handle.current!.redo())
    expect(view.state.doc.toString()).toContain('**beans**')
  })
})

it('puts a pasted picture beside the note, and a link at the cursor', async () => {
  const vault = createMemoryVaultFsBlock({})
  setVaultFSInstance(vault.fs)
  const { content, view } = await open()
  const picture = new File([new Uint8Array([1, 2, 3])], 'shot.png', { type: 'image/png' })
  picture.arrayBuffer = async () => new Uint8Array([1, 2, 3]).buffer
  fireEvent.paste(content, { clipboardData: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => picture }], files: [picture], types: ['Files'], getData: () => '' } })
  await waitFor(() => expect([...vault.binary.keys()]).toHaveLength(1))
  const [path] = vault.binary.keys()
  expect(path).toMatch(/^notes\/assets\/pasted-image-\d+\.png$/)
  await waitFor(() => expect(view.state.doc.toString()).toContain(`![[${path.replace('notes/', '')}]]`))
})
