// @vitest-environment jsdom
// Words of a note that never reached its file, offered back on the note's own page.
// See docs/contracts/DURABILITY.md, "Restoring a draft".

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'
import { appendCanvasFence } from '@/services/lego_blocks/units/noteCanvasBlock'
import { draftFilePathBlock, serializeNoteDraftBlock, type NoteDraftEntryBlock } from '@/services/lego_blocks/units/noteDraftJournalBlock'

let vault = createMemoryVaultFsBlock()
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))
vi.mock('@/components/lego_blocks/integrations/MarkdownDocumentEditPaneBlock', () => ({
  default: (props: { displayDraft: string; setDraft: (next: string) => void }) => (
    <textarea aria-label="editor" value={props.displayDraft} onChange={event => props.setDraft(event.target.value)} />
  ),
}))
const { default: MarkdownDocumentBlock } = await import('@/components/lego_blocks/integrations/MarkdownDocumentBlock')

const PATH = 'notes/a.md'
const FILE = 'The first line'
const TYPED = 'The first line\nand words typed before the app closed'
const HOUR = 3_600_000
const editor = () => screen.getByLabelText('editor') as HTMLTextAreaElement
const offer = () => screen.queryByRole('button', { name: 'Restore' })
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const draftFiles = () => [...vault.files.keys()].filter(path => path.includes('/drafts/'))

const words = (over: Partial<NoteDraftEntryBlock> = {}): NoteDraftEntryBlock => ({
  id: 'old', kind: 'note', targetPath: PATH, content: TYPED, updatedAt: new Date(Date.now() - HOUR).toISOString(), createdTarget: false, ...over,
})
/** The note was last written `writtenAgo` before now. */
async function open(file: string, drafts: NoteDraftEntryBlock[], { writtenAgo = 2 * HOUR, ...props }: Record<string, unknown> & { writtenAgo?: number } = {}) {
  vault = createMemoryVaultFsBlock({ [PATH]: file, ...Object.fromEntries(drafts.map(one => [draftFilePathBlock(one.id), serializeNoteDraftBlock(one)])) })
  const { stat } = vault.fs
  const written = Date.now() - writtenAgo
  vault.fs.stat = async path => ({ ...await stat.call(vault.fs, path), ...(path === PATH && vault.files.get(PATH) === file ? { mtime: written } : {}) })
  const view = render(<MemoryRouter><MarkdownDocumentBlock path={PATH} countsAsReading {...props} /></MemoryRouter>)
  await pass(300)
  return view
}
const restore = async () => { fireEvent.click(offer()!); await pass(100) }

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {}
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
  globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof IntersectionObserver
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof window.matchMedia
})
beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ shouldAdvanceTime: true }) })
// A note that is left saves itself; let it, before the next test has a vault.
afterEach(async () => { cleanup(); await pass(100); vi.useRealTimers() })

describe('opening a note that has unsaved words', () => {
  it('offers them, and writes nothing by itself', async () => {
    await open(FILE, [words()])
    expect(offer()).not.toBeNull()
    expect(screen.queryByText('the note has changed since')).toBeNull()
    await pass(20_000)
    expect(vault.files.get(PATH)).toBe(FILE)
    expect(draftFiles()).toHaveLength(1)
  })

  it('quotes and counts the unsaved words, not the start of the note', async () => {
    const quoted = () => screen.getByRole('region', { name: 'Unsaved notes' }).textContent
    await open(FILE, [words()])
    expect(quoted()).toContain('Unsaved words: “and words typed before the app closed”')
    expect(quoted()).toContain('7 words')
    cleanup()
    await open(FILE, [words({ content: `${FILE} goes on` })])
    expect(quoted()).toContain('“goes on”2 words')
  })

  it('puts them in the editor on Restore, and forgets the draft once the file has them', async () => {
    await open(FILE, [words()])
    await restore()
    expect(editor().value).toContain('and words typed before the app closed')
    expect(offer()).toBeNull()
    expect(draftFiles()).toContain(draftFilePathBlock('old'))
    await pass(6000)
    expect(vault.files.get(PATH)).toContain('and words typed before the app closed')
    expect(draftFiles()).toEqual([])
  })

  it('keeps the draft when the restore is taken back', async () => {
    await open(FILE, [words()])
    await restore()
    fireEvent.change(editor(), { target: { value: FILE } })
    await pass(6000)
    expect(draftFiles()).toContain(draftFilePathBlock('old'))
  })

  it('says when the note has changed since, and keeps the newer text', async () => {
    await open('The first line\nadded on another device', [words()], { writtenAgo: 0 })
    expect(screen.getByText('the note has changed since')).toBeTruthy()
    await restore()
    expect(editor().value).toContain('added on another device')
    expect(editor().value).toContain('and words typed before the app closed')
  })

  it('saves what is being typed before it restores', async () => {
    await open(FILE, [words()], { initialMode: 'edit' })
    fireEvent.change(editor(), { target: { value: `${FILE}\ntyped just now` } })
    await restore()
    await waitFor(() => expect(editor().value).toContain('and words typed before the app closed'))
    expect(editor().value).toContain('typed just now')
  })

  it('leaves everything as it is when both have a drawing', async () => {
    const drawing = (id: string) => `\`\`\`thinkspace-canvas v1\n{"elements":["${id}"]}\n\`\`\``
    const file = appendCanvasFence(`${FILE}\n`, drawing('a'))
    await open(file, [words({ content: appendCanvasFence(`${TYPED}\n`, drawing('b')) })])
    await restore()
    expect(screen.getByText(/each have a drawing/)).toBeTruthy()
    expect(offer()).not.toBeNull()
    expect(vault.files.get(PATH)).toBe(file)
  })
})

describe('when there is nothing to offer', () => {
  it('shows nothing for words the file has, another note, tasks, or a preview', async () => {
    await open(TYPED, [words()])
    expect(offer()).toBeNull()
    cleanup()
    await open(FILE, [words({ targetPath: 'notes/b.md' }), words({ id: 'tasks', kind: 'tasks' })])
    expect(offer()).toBeNull()
    cleanup()
    await open(FILE, [words()], { countsAsReading: false })
    expect(offer()).toBeNull()
  })

  it('waits for words typed a moment ago, which may be on their way to the file', async () => {
    await open(FILE, [words({ updatedAt: new Date().toISOString() })])
    expect(offer()).toBeNull()
    await pass(6000)
    expect(offer()).not.toBeNull()
  })

  it('takes the offer away when the words were settled on another page', async () => {
    vault = createMemoryVaultFsBlock({ [PATH]: FILE, [draftFilePathBlock('old')]: serializeNoteDraftBlock(words()) })
    const page = (here: boolean) => <MemoryRouter><RouteActivityProviderBlock active={here}><MarkdownDocumentBlock path={PATH} countsAsReading /></RouteActivityProviderBlock></MemoryRouter>
    const view = render(page(true))
    await pass(300)
    expect(offer()).not.toBeNull()
    view.rerender(page(false))
    vault.files.delete(draftFilePathBlock('old'))
    view.rerender(page(true))
    await pass(100)
    expect(offer()).toBeNull()
  })
})
