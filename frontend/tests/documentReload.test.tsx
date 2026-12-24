// @vitest-environment jsdom
// A file that changes on disk while it is open, and a save that fails. Each rule here is one
// of docs/contracts/DURABILITY.md, held on the open document itself.

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { saveMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'
import { PlainEditorPane } from './helpers/plainEditorPane'

let vault = createMemoryVaultFsBlock()
let outside: ((change: { kind: string; relPath: string }) => void) | null = null
let path = ''
let count = 0

vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))
vi.mock('@/services/lego_blocks/integrations/vaultExternalChangeBlock', async (original) => ({
  ...await original<object>(),
  subscribeExternalVaultChangesBlock: (listener: typeof outside) => { outside = listener; return () => { outside = null } },
}))
// The editor and the reading view are not under test: a plain box on the same draft, and the text.
vi.mock('@/components/lego_blocks/integrations/MarkdownDocumentEditPaneBlock', () => ({
  default: (props: { displayDraft: string; draftTurn: number; typeDraft: (next: string) => void; conflict: unknown; saveError: string | null; handleSave: () => Promise<void> }) => (<PlainEditorPane {...props}>
    <button onClick={() => { void props.handleSave() }}>Save now</button>
    {props.conflict ? <p>conflict</p> : null}
    {props.saveError ? <p>{props.saveError}</p> : null}
  </PlainEditorPane>),
}))
vi.mock('@/components/lego_blocks/integrations/MarkdownDocumentViewPaneBlock', () => ({
  default: (props: { displayContent: string }) => <p data-testid="reading">{props.displayContent}</p>,
}))

const { tellFileMovedBlock } = await import('@/services/lego_blocks/units/openFilesBlock')
const { default: MarkdownDocumentBlock } = await import('@/components/lego_blocks/integrations/MarkdownDocumentBlock')

const editor = () => screen.getByLabelText('editor') as HTMLTextAreaElement
const reading = () => screen.queryByTestId('reading')?.textContent
const conflict = () => screen.queryByText('conflict')
const type = (text: string) => act(() => { fireEvent.input(editor(), { target: { value: text } }) })
/** In small steps, so that the page is drawn between a save's start and its end, as it is for a person. */
const pass = async (ms: number) => {
  for (let left = ms; left > 0; left -= 100) await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(left, 100)) })
}
const changeOutside = async (text: string) => {
  await vault.fs.write(path, text)
  act(() => outside?.({ kind: 'change', relPath: path }))
}
const comeBack = () => act(() => { document.dispatchEvent(new Event('visibilitychange')) })
const refresh = () => act(() => {
  dispatchGlobalSyncRefreshBlock({ source: 'topbar', requestedAt: 0, vaultSyncAttempted: true, vaultSyncSucceeded: true })
})
const failWrites = () => {
  const write = vault.fs.write
  vault.fs.write = async (to, data) => { if (to === path) { await new Promise(done => setTimeout(done, 150)); throw new Error('disk full') } await write.call(vault.fs, to, data) }
  return () => { vault.fs.write = write }
}
/** The next read of the note waits until it is let go. */
const holdNextRead = () => {
  const read = vault.fs.read
  let release = () => {}
  const held = new Promise<void>(resolve => { release = resolve })
  vault.fs.read = async (from) => {
    if (from !== path) return read.call(vault.fs, from)
    vault.fs.read = read
    const text = await read.call(vault.fs, from)
    await held
    return text
  }
  return () => release()
}

async function open(mode: 'view' | 'edit', props: Record<string, unknown> = {}) {
  // Its own name each time: what was read of a file is remembered for some seconds.
  path = `notes/${count += 1}.md`
  vault = createMemoryVaultFsBlock({ [path]: 'first' })
  render(<MemoryRouter><MarkdownDocumentBlock path={path} initialMode={mode} showCloseButton {...props} /></MemoryRouter>)
  await waitFor(() => expect(mode === 'edit' ? editor().value : reading()).toBe('first'))
}

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {}
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
  globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof IntersectionObserver
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof window.matchMedia
})
beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ shouldAdvanceTime: true }) })
afterEach(async () => { cleanup(); await pass(100); vi.useRealTimers() })

describe('a file changed by something else', () => {
  it('shows its new text to someone reading, without the page of a file being opened', async () => {
    await open('view')
    const release = holdNextRead()
    await changeOutside('first, and more')
    await pass(400)
    expect(reading()).toBe('first')
    release()
    await pass(50)
    expect(reading()).toBe('first, and more')
  })

  it('shows its new text on coming back to the app, where no change is heard of (iPhone, iPad)', async () => {
    await open('view')
    await vault.fs.write(path, 'first, and more')
    comeBack()
    await pass(400)
    expect(reading()).toBe('first, and more')
  })

  it('shows its new text in an editor where nothing was typed, and saves nothing', async () => {
    await open('edit')
    await changeOutside('first, and more')
    await pass(3000)
    expect(editor().value).toBe('first, and more')
    expect(conflict()).toBeNull()
    expect(vault.files.get(path)).toBe('first, and more')
  })

  it.each([
    ['told by the folder', (text: string) => changeOutside(text)],
    ['found by Refresh', async (text: string) => { await vault.fs.write(path, text); refresh() }],
    ['on coming back to the app: iPhone, iPad', async (text: string) => { await vault.fs.write(path, text); comeBack() }],
  ])('keeps typed words on screen and the file as it is, until the person chooses (%s)', async (_how, change) => {
    await open('edit')
    type('first, typed here')
    await change('from elsewhere')
    await pass(400)
    expect(conflict()).not.toBeNull()
    // And nothing is tried meanwhile: an attempt takes the choice off the screen while it runs.
    let looks = 0
    const { stat } = vault.fs
    vault.fs.stat = async (of) => { if (of === path) looks += 1; return stat.call(vault.fs, of) }
    await pass(5000)
    expect(looks).toBe(0)
    expect(editor().value).toBe('first, typed here')
    expect(vault.files.get(path)).toBe('from elsewhere')
  })

  it('keeps words typed while its new text was being read', async () => {
    await open('edit')
    const release = holdNextRead()
    await changeOutside('from elsewhere')
    await pass(400)
    type('first, typed here')
    release()
    await pass(5000)
    expect(editor().value).toBe('first, typed here')
    expect(vault.files.get(path)).toBe('from elsewhere')
  })

  it('is not taken for a conflict when it was this save', async () => {
    await open('edit')
    const write = vault.fs.write
    let release = () => {}
    vault.fs.write = async (to, data) => {
      await write.call(vault.fs, to, data)
      if (to === path) { vault.fs.write = write; await new Promise<void>(resolve => { release = resolve }) }
    }
    type('one')
    await pass(1000)
    type('one two')
    act(() => outside?.({ kind: 'change', relPath: path }))
    await pass(500)
    expect(conflict()).toBeNull()
    release()
    await pass(3000)
    await waitFor(() => expect(vault.files.get(path)).toBe('one two'), { timeout: 5000 })
    expect(editor().value).toBe('one two')
  })

  it('is read again by Refresh when nothing is unsaved', async () => {
    await open('view')
    await vault.fs.write(path, 'first, and more')
    refresh()
    await pass(100)
    expect(reading()).toBe('first, and more')
  })
})

it.each(['view', 'edit'] as const)('Refresh, or a sync at its set time, does not take the note off the page meanwhile (%s)', async (mode) => {
  await open(mode)
  const box = mode === 'edit' ? editor() : screen.getByTestId('reading')
  const release = holdNextRead()
  await vault.fs.write(path, 'first')
  refresh()
  await pass(100)
  expect(box.isConnected).toBe(true)
  if (mode === 'edit') type('first, typed here')
  release()
  await pass(3000)
  expect(box.isConnected).toBe(true)
  if (mode === 'edit') expect(vault.files.get(path)).toBe('first, typed here')
})

it.each(['view', 'edit'] as const)('what another page of this window saved into it is shown, New Note or a second app tab (%s)', async (mode) => {
  await open(mode)
  await act(async () => { await saveMarkdownDocument({ path, content: 'first, and more', baseMtime: 0, baseContent: 'first' }) })
  await pass(600)
  expect(mode === 'edit' ? editor().value : reading()).toBe('first, and more')
  expect(conflict()).toBeNull()
})

describe('a save that fails', () => {
  it('is tried again by itself, with the words typed since', async () => {
    await open('edit')
    const mend = failWrites()
    type('one')
    await pass(1300)
    expect(screen.getByText('disk full')).toBeTruthy()
    type('one two')
    mend()
    await pass(2500)
    await waitFor(() => expect(vault.files.get(path)).toBe('one two'), { timeout: 5000 })
    expect(screen.queryByText('disk full')).toBeNull()
  })

  it('keeps the editor open on Done and on ✕, and lets both through once it works', async () => {
    const onClose = vi.fn()
    await open('edit', { onClose })
    const mend = failWrites()
    type('the last words')
    act(() => { fireEvent.click(screen.getByTitle('Back to reading (Esc)')) })
    await pass(300)
    expect(editor().value).toBe('the last words')
    act(() => { fireEvent.click(screen.getByLabelText('Close')) })
    await pass(300)
    expect(onClose).not.toHaveBeenCalled()
    mend()
    act(() => { fireEvent.click(screen.getByTitle('Back to reading (Esc)')) })
    await waitFor(() => expect(reading()).toBe('the last words'))
    expect(vault.files.get(path)).toBe('the last words')
  })

  it('and ⌘S does not wait for the pause in typing', async () => {
    await open('edit')
    type('one')
    act(() => { fireEvent.click(screen.getByText('Save now')) })
    await pass(100)
    expect(vault.files.get(path)).toBe('one')
  })
})

it('a file that could not be read is never written', async () => {
  await open('edit')
  vault.fs.read = async () => { throw new Error('busy') }
  // A new date, so that it is read again and not remembered.
  const { stat } = vault.fs
  vault.fs.stat = async (of) => ({ ...await stat.call(vault.fs, of), mtime: 5000 })
  refresh()
  await pass(5000)
  expect(screen.queryByLabelText('editor')).toBeNull()
  expect(vault.files.get(path)).toBe('first')
})

it('a page that goes away as its file could not be read writes nothing at its new name', async () => {
  await open('edit')
  const from = path
  const to = `notes/named-${count}.md`
  await act(async () => {
    vault.files.set(to, 'first')
    vault.files.delete(from)
    refresh()
    await vi.advanceTimersByTimeAsync(0)
    tellFileMovedBlock(from, to)
    cleanup()
  })
  await pass(3000)
  expect(vault.files.get(to)).toBe('first')
  expect(vault.files.has(from)).toBe(false)
})

it('a note that could not be read at first is shown when it can be, and leaving it never writes an empty text over it', async () => {
  path = `notes/${count += 1}.md`
  vault = createMemoryVaultFsBlock({ [path]: 'a whole note' })
  const { read } = vault.fs
  vault.fs.read = async () => { throw new Error('not here yet') }
  const view = render(<MemoryRouter><MarkdownDocumentBlock path={path} initialMode="edit" showCloseButton /></MemoryRouter>)
  await pass(300)
  vault.fs.read = read
  await changeOutside('a whole note, and more')
  await pass(600)
  const shown = screen.queryByLabelText('editor') && editor().value
  view.unmount()
  await pass(1000)
  expect(vault.files.get(path)).toBe('a whole note, and more')
  expect(shown).toBe('a whole note, and more')
})
