// @vitest-environment jsdom
// Several hundred steps in random order, the same ones every time, on a note, a table and New Note: typing, renaming
// in the header and in the list, moving, duplicating, Refresh, closing, on a disk that takes its time. After every
// step each typed word is somewhere, and when all is quiet it is in one file, with no draft and no file left over.
// Another run: MIXED_SEED=7 MIXED_STEPS=1000 npx vitest run tests/mixedRun.test.tsx
import 'fake-indexeddb/auto'
// Loaded with the file, where no time limit applies; the imports below then return at once.
import '@/components/orchestrators/useNoteComposerOrch'
import '@/services/orchestrators/fileSystemOrch'

import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { useLayoutEffect, useRef } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'
import { PlainEditorPane } from './helpers/plainEditorPane'

let vault = createMemoryVaultFsBlock()
let nextWord = ''
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))
vi.mock('@/services/orchestrators/vaultSyncOrch', async (original) => ({ ...await original<object>(), syncSingleFile: async () => true }))
// The editors are not under test: a plain box, a grid that is one button, a field that takes Enter.
vi.mock('@/components/lego_blocks/integrations/MarkdownDocumentEditPaneBlock', () => ({
  // The header of the note is not in the editor, as in the real one
  default: (props: { displayDraft: string; draftFrontmatter: string; draftTurn: number; typeDraft: (next: string) => void }) => (
    <PlainEditorPane {...props} typeDraft={next => props.typeDraft(`${props.draftFrontmatter}${next}`)} />
  ),
}))
vi.mock('react-datasheet-grid', async (original) => ({
  ...await original<object>(),
  DataSheetGrid: ({ value, onChange }: { value: Array<Record<string, unknown>>; onChange: (rows: unknown[], ops: unknown[]) => void }) => (
    <button data-grid onClick={() => {
      const key = Object.keys(value[0]).find(name => String(value[0][name]).startsWith('cell'))!
      onChange([{ ...value[0], [key]: `${value[0][key]} ${nextWord}` }, ...value.slice(1)], [{ type: 'UPDATE', fromRowIndex: 0, toRowIndex: 1 }])
    }}>{JSON.stringify(value)}</button>
  ),
}))
vi.mock('@/components/lego_blocks/units/ui/InlineEditorBlock', async (original) => ({
  ...await original<object>(),
  default: ({ value, onCommit }: { value: string; onCommit?: (text: string) => void }) => (
    <input aria-label="File name" defaultValue={value} onKeyDown={event => { if (event.key === 'Enter') onCommit?.(event.currentTarget.value) }} />
  ),
}))

const { useNoteComposerOrch } = await import('@/components/orchestrators/useNoteComposerOrch')
const { default: MarkdownDocumentBlock } = await import('@/components/lego_blocks/integrations/MarkdownDocumentBlock')
// Loaded now: a page that comes when its code does would make each run another one
await import('@/components/lego_blocks/integrations/TableDocumentBlock')
const { useDocumentStageBlock } = await import('@/components/lego_blocks/hooks/shared/useDocumentStageBlock')
const { dispatchGlobalSyncRefreshBlock } = await import('@/services/lego_blocks/units/globalSyncRefreshBlock')
const { duplicateFileOrch, moveVaultPathOrch, renameVaultPathOrch } = await import('@/services/orchestrators/fileSystemOrch')

/** mulberry32: the same numbers for the same seed. */
function randomFrom(seed: number) {
  let at = seed
  const next = () => {
    at = (at + 0x6D2B79F5) | 0
    let t = Math.imul(at ^ (at >>> 15), 1 | at)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return { below: (n: number) => Math.floor(next() * n), oneOf: <T,>(list: T[]): T => list[Math.floor(next() * list.length)] }
}

function slowVault(random: ReturnType<typeof randomFrom>) {
  vault = createMemoryVaultFsBlock({ 'x/note.md': 'first', 'x/table.csv': 'cell,b\n', 'y/other.md': 'other' })
  const { fs, files } = vault
  fs.create = async (path, data) => fs.write(path, data, { expected: null })
  fs.rename = async (from, to) => {
    for (const [path, text] of [...files]) {
      if (path !== from && !path.startsWith(`${from}/`)) continue
      files.delete(path)
      files.set(to + path.slice(from.length), text)
    }
  }
  fs.copy = async (from, to) => { files.set(to, files.get(from)!) }
  const { list } = fs
  fs.list = async folder => (folder ? list(folder) : { files: [], folders: [...new Set([...files.keys()].map(path => path.split('/')[0]))] })
  // The disk takes its time, before what is asked happens and before the answer is here
  for (const name of ['read', 'write', 'create', 'rename', 'copy', 'stat', 'delete'] as const) {
    const real = fs[name] as (...args: unknown[]) => Promise<unknown>
    const wait = () => new Promise<void>((resolve) => { setTimeout(resolve, random.below(40)) })
    ;(fs as unknown as Record<string, unknown>)[name] = async (...args: unknown[]) => {
      await wait()
      const answer = await real.apply(fs, args)
      await wait()
      return answer
    }
  }
}

type Stage = ReturnType<typeof useDocumentStageBlock>
type Composer = ReturnType<typeof useNoteComposerOrch>
const page = { stage: null as unknown as Stage, note: null as unknown as Composer }

/** New Note's editor holds its own text too, and says what it showed before a key. */
function NewNotePane({ note }: { note: Composer }) {
  const shown = useRef(note.editorBody)
  const box = useRef<HTMLTextAreaElement>(null)
  const incoming = useRef(note.editorBody)
  incoming.current = note.editorBody
  useLayoutEffect(() => { shown.current = incoming.current; if (box.current) box.current.value = incoming.current }, [note.contentTurn])
  return <textarea data-new-note ref={box} defaultValue={note.editorBody} onInput={(event) => {
    const before = shown.current
    shown.current = event.currentTarget.value
    note.setEditorBody(shown.current, () => before)
  }} />
}

function Page() {
  const stage = useDocumentStageBlock({ onPhone: false })
  page.stage = stage
  page.note = useNoteComposerOrch()
  return [<NewNotePane key="new" note={page.note} />, ...stage.documents.map(({ path, initialMode }) => (
    <div key={path} data-shown={stage.file === path || undefined}>
      <MarkdownDocumentBlock
        path={path} active={stage.file === path} initialMode={initialMode} showCloseButton
        onOpenPath={next => stage.openFile(next)} onOpenPathForEdit={next => stage.openFile(next, 'edit')} onClose={stage.closeFile}
      />
    </div>
  ))]
}

const inShown = <T extends HTMLElement>(selector: string) => document.querySelector<T>(`[data-shown] ${selector}`)
const isUsers = (path: string) => !path.startsWith('.thinking-space/')
const usersFiles = () => [...vault.files.keys()].filter(isUsers).sort()
const drafts = () => [...Object.entries({ ...localStorage }).filter(([key]) => /draft/i.test(key)), ...[...vault.files].filter(([path]) => path.startsWith('.thinking-space/drafts/'))]
/** The journal of moves is a made-up database that goes on by `setImmediate`, not by the made-up clock. */
const pass = async (ms: number) => {
  for (let left = ms; left > 0; left -= 25) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Math.min(left, 25))
      for (let turn = 0; turn < 12; turn += 1) await new Promise<void>((resolve) => { setImmediate(resolve) })
    })
  }
}

beforeEach(() => {
  localStorage.clear()
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
  globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof IntersectionObserver
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView ??= () => {}
  vi.useFakeTimers({ shouldAdvanceTime: false, toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'], now: new Date('2026-12-17T12:00:00') })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

const SEED = Number(process.env.MIXED_SEED ?? 1)
const STEPS = Number(process.env.MIXED_STEPS ?? 250)

it(`keeps every word in one place through ${STEPS} steps`, async () => {
  const random = randomFrom(SEED)
  slowVault(random)
  const log: string[] = []
  /** Every word typed, and how many copies of it a duplicate made. */
  const words = new Map<string, number>()
  let filesMeant = 3
  /** New Note has words, so it has or gets a file. */
  let noteHasWords = false
  /** It was opened, not begun: moved to another folder it is a copy, and the first one stays as it was found. */
  let noteWasThere = false
  let isStarting = false
  let lastTyped = ''
  let names = 0
  const word = () => { nextWord = `w${words.size + 1}w`; words.set(nextWord, 0); return nextWord }
  const name = (path: string) => `n${names += 1}${/\.[^.]+$/.exec(path)![0]}`
  const refused: string[] = []
  /** One pair of hands: a file is not renamed while the last rename still runs. Typing and saving go on beside it. */
  let atWork = 0
  const run = (work: Promise<unknown>) => {
    atWork += 1
    work.catch((error: Error) => { refused.push(error.message) }).finally(() => { atWork -= 1 })
  }

  render(<MemoryRouter initialEntries={['/thinking-space?file=x/note.md']}><Page /></MemoryRouter>)
  await pass(1000)

  const steps: Record<string, () => string | void> = {
    typeInFile: () => {
      const box = inShown<HTMLTextAreaElement>('textarea')
      const grid = inShown('[data-grid]')
      if (box) fireEvent.input(box, { target: { value: `${box.value} ${word()}` } })
      else if (grid && inShown('[title="Rename file"], [aria-label="File name"]')) { word(); fireEvent.click(grid) }
      else return
      return nextWord
    },
    typeInNewNote: () => {
      if (!page.note.readyForTyping) return
      const box = document.querySelector<HTMLTextAreaElement>('[data-new-note]')!
      // A folder can have a note of today already: the page has opened that one, and shows its words
      if (!noteHasWords) {
        noteWasThere = box.value.trim() !== ''
        if (!noteWasThere) filesMeant += 1
      }
      noteHasWords = true
      fireEvent.input(box, { target: { value: `${box.value} ${word()}` } })
      return nextWord
    },
    edit: () => { inShown('button[aria-label^="Edit"]')?.click() },
    open: () => { const path = random.oneOf(usersFiles().filter(one => !one.startsWith('thoughts/'))); page.stage.openFile(path, random.oneOf(['view', 'edit'])); return path },
    close: () => { inShown('button[aria-label="Close"]')?.click() },
    renameInHeader: () => {
      const path = page.stage.file
      inShown('[title="Rename file"]')?.click()
      const field = inShown<HTMLInputElement>('[aria-label="File name"]')
      if (!path || !field) return
      const next = name(path)
      fireEvent.change(field, { target: { value: next } })
      fireEvent.keyDown(field, { key: 'Enter' })
      return `${path} ${next}`
    },
    renameInList: () => { const path = random.oneOf(usersFiles()); const next = name(path); run(renameVaultPathOrch(path, next)); return `${path} ${next}` },
    renameFolder: () => { const folder = random.oneOf(usersFiles()).split('/')[0]; if (folder === 'thoughts') return; const next = `f${names += 1}`; run(renameVaultPathOrch(folder, next)); return `${folder} ${next}` },
    move: () => { const path = random.oneOf(usersFiles()); const to = random.oneOf(usersFiles()).split('/')[0]; if (to === 'thoughts') return; run(moveVaultPathOrch(path, to)); return `${path} ${to}` },
    duplicate: () => {
      if (usersFiles().length > 14) return
      const path = random.oneOf(usersFiles())
      run(duplicateFileOrch(path).then((copy) => {
        filesMeant += 1
        for (const [one, copies] of words) if (vault.files.get(copy)?.includes(one)) words.set(one, copies + 1)
      }))
      return path
    },
    refresh: () => dispatchGlobalSyncRefreshBlock({ source: 'topbar', requestedAt: 0, vaultSyncAttempted: false, vaultSyncSucceeded: false }),
    nameNewNote: () => { if (noteHasWords) run(page.note.renameNote(`n${names += 1}`)) },
    moveNewNote: () => {
      const isBlank = !document.querySelector<HTMLTextAreaElement>('[data-new-note]')!.value.trim()
      if (!isBlank && (noteWasThere || !noteHasWords)) return
      const to = random.oneOf(usersFiles()).split('/')[0]; run(page.note.applyDestinationPath(to))
      if (isBlank) isStarting = true
      return to
    },
    startNewNote: () => { run(page.note.startNewNote()); isStarting = true },
  }
  const isSameNote = () => {
    const other = inShown<HTMLTextAreaElement>('textarea')?.value ?? ''
    // By its words too: during a rename one page has the new name before the other
    return page.stage.file === page.note.targetPath || (page.note.editorBody.match(/w\d+w/g) ?? []).some(one => other.includes(one))
  }
  const often = ['typeInFile', 'typeInFile', 'typeInFile', 'typeInNewNote', 'typeInNewNote', 'edit', 'edit']
  const told = () => `seed ${SEED}, after:\n${log.slice(-24).join('\n')}\nfiles: ${JSON.stringify([...vault.files].filter(([path]) => isUsers(path)).map(([path, text]) => [path, text.split('---').pop()!.trim().slice(-160)]), null, 1)}\ndrafts: ${JSON.stringify(drafts()).slice(0, 1500)}\nrefused: ${refused.slice(-4).join(' | ')}\n`

  for (let step = 1; step <= STEPS; step += 1) {
    for (let more = random.below(3); more >= 0; more -= 1) {
      const key = random.oneOf([...often, ...Object.keys(steps)])
      let what: string | void = undefined
      if (atWork > 0 && !key.startsWith('typeIn')) continue
      // The same note open twice: a person takes a moment to get from one page to the other
      if (key.startsWith('typeIn') && key !== lastTyped) {
        if (lastTyped && isSameNote()) await pass(2000)
        lastTyped = key
      }
      act(() => { what = steps[key]() })
      log.push(`${step} ${key} ${what ?? ''}`)
      // A person sees the page, blank or with the note of that folder, before typing on it
      await pass(isStarting ? 1500 : random.below(4) * 50)
      if (isStarting) noteHasWords = noteWasThere = page.note.editorBody.trim() !== ''
      isStarting = false
    }
    // Longer than the first draft takes
    await pass(300)
    const everywhere = [...vault.files.values(), ...drafts().map(([, text]) => text), document.body.querySelector('[data-grid]') ? [...document.body.querySelectorAll('[data-grid]')].map(grid => grid.textContent).join() : ''].join('\n')
    const lost = [...words.keys()].filter(one => !everywhere.includes(one))
    if (lost.length > 0) throw new Error(`Lost: ${lost.join(', ')}\n${told()}`)

    if (step % 10 !== 0 && step !== STEPS) continue
    // All is left alone, with what is open closed: a table is saved by that
    inShown('button[aria-label="Close"]')?.click()
    await pass(300)
    act(() => page.stage.closeAll())
    await pass(6000)
    const texts = usersFiles().map(path => vault.files.get(path)!)
    const wrong = [...words].filter(([one, copies]) => texts.filter(text => text.includes(one)).length !== copies + 1)
    if (wrong.length > 0) throw new Error(`Not in one file: ${wrong.map(([one, copies]) => `${one} (in ${texts.filter(text => text.includes(one)).length}, meant ${copies + 1})`).join(', ')}\n${told()}`)
    if (texts.length !== filesMeant) throw new Error(`${texts.length} files, meant ${filesMeant}\n${told()}`)
    if (drafts().length > 0) throw new Error(`A draft is left\n${told()}`)
  }
  if (process.env.MIXED_LOG) console.log(log.join('\n'))
  expect(words.size).toBeGreaterThan(STEPS / 5)
}, 60_000)
