// @vitest-environment jsdom
// The Explorer's editor: what is typed reaches the file or a draft, whatever
// happens around the save. See docs/contracts/DURABILITY.md.

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { DocumentInSheetContext } from '@/components/lego_blocks/units/documentInSheetContextBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'
import { PlainEditorPane } from './helpers/plainEditorPane'

let vault = createMemoryVaultFsBlock()
let outside: ((change: { kind: string; relPath: string }) => void) | null = null

vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))
vi.mock('@/services/lego_blocks/integrations/vaultExternalChangeBlock', async (original) => ({
  ...await original<object>(),
  subscribeExternalVaultChangesBlock: (listener: typeof outside) => { outside = listener; return () => { outside = null } },
}))
vi.mock('@/services/orchestrators/fileSystemOrch', async (original) => ({
  ...await original<object>(),
  canChangeVaultPathsOrch: () => true,
  renameVaultPathOrch: async (path: string, name: string) => {
    const next = path.replace(/[^/]+$/, name)
    await vault.fs.write(next, await vault.fs.read(path))
    await vault.fs.delete(path)
    return next
  },
}))
// The editor itself is not under test: a plain box that types into the same draft.
vi.mock('@/components/lego_blocks/integrations/MarkdownDocumentEditPaneBlock', () => ({
  default: (props: { displayDraft: string; draftTurn: number; typeDraft: (next: string) => void; conflict: unknown; useLatestConflictVersion: () => void }) => (
    <PlainEditorPane {...props}>{props.conflict ? <button onClick={props.useLatestConflictVersion}>Load latest</button> : null}</PlainEditorPane>
  ),
}))

const { default: MarkdownDocumentBlock } = await import('@/components/lego_blocks/integrations/MarkdownDocumentBlock')

const PATH = 'notes/a.md'
const editor = () => screen.getByLabelText('editor') as HTMLTextAreaElement
const type = (text: string) => act(() => { fireEvent.input(editor(), { target: { value: text } }) })
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
/** Every copy of typed text there is: the file, and the drafts in both stores. */
const everywhere = () => [...vault.files.values(), ...Object.values({ ...localStorage })].join('\n')

async function open(text = 'first', props: Record<string, unknown> = {}) {
  vault = createMemoryVaultFsBlock({ [PATH]: text })
  const view = render(
    <MemoryRouter><MarkdownDocumentBlock path={PATH} initialMode="edit" showCloseButton {...props} /></MemoryRouter>,
  )
  await waitFor(() => expect(editor().value).toBe(text))
  return view
}

/** The next write of the note waits until it is let go. */
function holdNextWrite() {
  const write = vault.fs.write
  let release = () => {}
  const held = new Promise<void>(resolve => { release = resolve })
  vault.fs.write = async (path, data) => {
    if (path === PATH) { vault.fs.write = write; await held }
    await write.call(vault.fs, path, data)
  }
  return () => release()
}

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {}
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
  globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof IntersectionObserver
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof window.matchMedia
})
beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('leaving a note that is being typed in', () => {
  it('writes the last words before it opens in the Explorer, and stays when it cannot', async () => {
    const onClose = vi.fn()
    vault = createMemoryVaultFsBlock({ [PATH]: 'first' })
    render(<MemoryRouter><DocumentInSheetContext.Provider value>
      <MarkdownDocumentBlock path={PATH} initialMode="edit" showCloseButton onClose={onClose} />
    </DocumentInSheetContext.Provider></MemoryRouter>)
    await waitFor(() => expect(editor().value).toBe('first'))
    const write = vault.fs.write
    vault.fs.write = async () => { throw new Error('disk full') }
    type('first and the last words')
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Open in Thinking Space' })) })
    await pass(200)
    expect(onClose).not.toHaveBeenCalled()
    vault.fs.write = write
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Open in Thinking Space' })) })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(vault.files.get(PATH)).toBe('first and the last words')
  })

  it('writes the last words when the note is closed from outside', async () => {
    const view = await open()
    type('first and the last words')
    view.unmount()
    await pass(100)
    expect(vault.files.get(PATH)).toBe('first and the last words')
  })

  it('keeps a draft when that write fails', async () => {
    const view = await open()
    type('first and the last words')
    const write = vault.fs.write
    vault.fs.write = async (path, data) => { if (path === PATH) throw new Error('disk full'); await write.call(vault.fs, path, data) }
    view.unmount()
    await pass(3000)
    expect(vault.files.get(PATH)).toBe('first')
    expect(everywhere()).toContain('the last words')
  })

  it('has a copy in place when the window goes away', async () => {
    await open()
    type('first and the last words')
    window.dispatchEvent(new Event('pagehide'))
    expect(Object.values({ ...localStorage }).join('')).toContain('the last words')
  })

  it('leaves no draft behind once the text is in the file', async () => {
    await open()
    type('first and more')
    await pass(6000)
    expect(vault.files.get(PATH)).toBe('first and more')
    expect([...vault.files.keys()].filter(path => path.includes('/drafts/'))).toEqual([])
    expect(Object.values({ ...localStorage }).join('')).not.toContain('first and more')
  })
})

describe('renaming a note with words not saved yet', () => {
  const rename = () => {
    fireEvent.click(screen.getByTitle('Rename file'))
    const name = screen.getByDisplayValue('a.md')
    fireEvent.change(name, { target: { value: 'b.md' } })
    fireEvent.keyDown(name, { key: 'Enter' })
  }

  it('takes them along', async () => {
    await open('first', { onOpenPathForEdit: () => {} })
    type('first and the last words')
    rename()
    await pass(300)
    expect(vault.files.get('notes/b.md')).toBe('first and the last words')
  })

  it('does not rename when they cannot be saved', async () => {
    await open('first', { onOpenPathForEdit: () => {} })
    type('first and the last words')
    const write = vault.fs.write
    vault.fs.write = async (path, data) => { if (path === PATH) throw new Error('disk full'); await write.call(vault.fs, path, data) }
    rename()
    await pass(300)
    expect(vault.files.has('notes/b.md')).toBe(false)
    expect(editor().value).toBe('first and the last words')
  })
})

describe('typing while a save runs', () => {
  it('Escape writes what was typed during the save too', async () => {
    await open()
    type('one')
    const release = holdNextWrite()
    await pass(1000)
    type('one two')
    act(() => { fireEvent.keyDown(window, { key: 'Escape' }) })
    release()
    await pass(200)
    expect(vault.files.get(PATH)).toBe('one two')
  })

  it('so does closing the note in that moment', async () => {
    const view = await open()
    type('one')
    const release = holdNextWrite()
    await pass(1000)
    type('one two')
    view.unmount()
    release()
    await pass(200)
    expect(vault.files.get(PATH)).toBe('one two')
  })
})

describe('a file changed outside while it is open for editing', () => {
  it('is not put back to the older text when editing ends', async () => {
    await open()
    type('mine')
    await pass(1500)
    expect(vault.files.get(PATH)).toBe('mine')
    await vault.fs.write(PATH, 'mine, and a line from elsewhere')
    act(() => outside?.({ kind: 'change', relPath: PATH }))
    await pass(1000)
    act(() => { fireEvent.keyDown(window, { key: 'Escape' }) })
    await pass(500)
    expect(vault.files.get(PATH)).toBe('mine, and a line from elsewhere')
  })

  it('is not taken for a conflict when only its date changed', async () => {
    await open()
    await vault.fs.write(PATH, 'first')
    type('first and more')
    await pass(1500)
    expect(vault.files.get(PATH)).toBe('first and more')
  })

  it('keeps the typed text as a draft when the other version is chosen', async () => {
    await open()
    await vault.fs.write(PATH, 'from elsewhere')
    type('first, typed here')
    await pass(1500)
    act(() => { fireEvent.click(screen.getByText('Load latest')) })
    await pass(4000)
    expect(editor().value).toBe('from elsewhere')
    expect(vault.files.get(PATH)).toBe('from elsewhere')
    expect(everywhere()).toContain('typed here')
  })
})

it('another note opened in the same place while a save runs keeps its own text, and the first gets its last words', async () => {
  const view = await open()
  vault.files.set('notes/b.md', 'second note')
  type('one')
  const release = holdNextWrite()
  await pass(1000)
  type('one two')
  view.rerender(<MemoryRouter><MarkdownDocumentBlock path="notes/b.md" initialMode="edit" showCloseButton /></MemoryRouter>)
  await pass(50)
  release()
  await pass(3000)
  expect(editor().value).toBe('second note')
  expect(vault.files.get('notes/b.md')).toBe('second note')
  expect(vault.files.get(PATH)).toBe('one two')
})
