// @vitest-environment jsdom
// Random walks over an open note, New Note and a table: typing, saving, leaving, another writer, a rename, in any
// order, on a vault that answers late, with a page that is sometimes drawn late. What must hold at the end of every
// walk is in `lostWords` and `otherOnScreen`. More of them: WALKS=300 npx vitest run tests/savingWalk.test.tsx (FROM=1000 starts there).
// A failure prints its seed and the fewest steps that still fail. The index (a real IndexedDB, on the real clock) is not
// under the seed: a failure in a rename may need the walks before it (the same FROM), or more than one try.
// Each walk of FOUND once lost a word or hid one (2026-12-25), with the page drawn late: a failed refresh took the text away
// under a word just typed (6612); another's write was not shown when it came during a rename (5077), a save or a read
// (22430, 40278, 41481) or while New Note opened (61444); Save pressed twice made a clash
// over nothing (21071); a read after a change joined one from before it (80808, 81495, 1002759).
// Also 111871 (from 111792): New Note, opened while its file was being renamed, took "there is no file" along to the new name.
// 1004866 (from 1002001): a new note's first save was not told to another page open at its name.
// Known and left, both only in a longer run (FROM=1050001 WALKS=1100):
// - 1050795: iCloud puts another text in the file between the last look at a joined note and the settling of the version.
//   To close it the phone's shell has to compare the file with that text in the step that settles (VaultVersions.settle).
// - 1051094: a table being renamed says "changed on disk" of its own save. Nothing is lost, and the person can choose.
//
// See docs/contracts/DURABILITY.md.

import 'fake-indexeddb/auto'
import { act, cleanup, render } from '@testing-library/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { useDocumentEditingBlock } from '@/components/lego_blocks/hooks/shared/useDocumentEditingBlock'
import { useTableFileBlock } from '@/components/lego_blocks/hooks/shared/useTableFileBlock'
import { documentKindBlock } from '@/components/lego_blocks/units/documentKindBlock'
import { useNoteComposerOrch } from '@/components/orchestrators/useNoteComposerOrch'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { onFileMovedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { moveVaultPathOrch, renameVaultPathOrch } from '@/services/orchestrators/fileSystemOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const heard = vi.hoisted(() => new Set<(change: { kind: string; relPath: string }) => void>())
vi.mock('@/services/lego_blocks/integrations/vaultExternalChangeBlock', async (original) => ({
  ...await original<object>(),
  subscribeExternalVaultChangesBlock: (listener: (change: { kind: string; relPath: string }) => void) => { heard.add(listener); return () => heard.delete(listener) },
}))

// Seeds from a million on walk among more: another device through iCloud, a move, a file deleted by another program, and an
// app that quits or crashes in the middle of anything and is started again.
const WIDE_FROM = 1_000_000
type Surface = 'note' | 'new' | 'table'
const STEPS = ['type', 'type', 'type', 'type', 'type', 'pause', 'pause', 'long pause', 'save', 'done', 'edit', 'edit', 'new note', 'other writes', 'refresh', 'rename', 'leave', 'open', 'open'] as const
const MORE_STEPS = [...STEPS, 'type', 'type', 'other device', 'other device', 'other device first', 'move', 'move', 'deleted', 'quit', 'crash', 'crash'] as const
/** `late`: the page is not drawn before the next step. */
interface Step { do: typeof MORE_STEPS[number]; ms: number; late: boolean }

function randomOf(seed: number) {
  let state = seed * 2654435761 >>> 0
  return () => {
    state = state + 0x6d2b79f5 >>> 0
    let mixed = Math.imul(state ^ state >>> 15, 1 | state)
    mixed = mixed + Math.imul(mixed ^ mixed >>> 7, 61 | mixed) ^ mixed
    return ((mixed ^ mixed >>> 14) >>> 0) / 4294967296
  }
}
function planOf(seed: number): { surface: Surface; steps: Step[] } {
  const random = randomOf(seed)
  const pick = <T,>(from: readonly T[]) => from[Math.floor(random() * from.length)]
  return {
    surface: (['note', 'new', 'table'] as const)[seed % 3],
    steps: Array.from({ length: 8 + Math.floor(random() * 16) }, () => ({ do: pick<Step['do']>(seed >= WIDE_FROM ? MORE_STEPS : STEPS), ms: pick([0, 0, 5, 40, 200, 700]), late: random() < 0.4 })),
  }
}

/** What the walk can reach of the page, as it was last drawn: a button does what it did when it was drawn. */
interface Hand {
  type: (word: string) => boolean
  save: () => Promise<unknown>
  done?: () => Promise<unknown>
  edit?: () => void
  newNote?: () => Promise<unknown>
  path: string | null
  onScreen: () => string
  /** What the person sees is wrong. */
  problem: string | null
  /** A table says so, and waits for Save. */
  isUnsaved?: boolean
}
let hand: Hand | null = null
/** Null while no editor is there to type in. */
let editor: { type: (word: string) => void; text: () => string } | null = null

/** Holds its text as CodeMirror does, and takes another only at another turn (useEditorTextBlock). */
function Editor({ value, turn, onType }: { value: string; turn: number; onType: (next: string, before: () => string) => void }) {
  const shown = useRef(value)
  const latest = useRef(onType)
  latest.current = onType
  const taken = useRef(turn)
  useLayoutEffect(() => {
    if (taken.current !== turn) shown.current = value
    taken.current = turn
  }, [turn, value])
  useLayoutEffect(() => {
    editor = {
      type: (word) => {
        const before = shown.current
        shown.current = `${before} ${word}`
        latest.current(shown.current, () => before)
      },
      text: () => shown.current,
    }
    return () => { editor = null }
  }, [])
  return null
}
const problemNow = () => hand?.problem ?? null
const typeInEditor = (word: string) => { editor?.type(word); return editor !== null }

function NotePage({ path, mode }: { path: string; mode: 'view' | 'edit' }) {
  const page = useDocumentEditingBlock({ path, kind: documentKindBlock(path), active: true, initialMode: mode, isIosSurface: false, onStartEditing: () => {} })
  const { file, isEditing } = page
  hand = {
    path, type: typeInEditor, save: () => page.handleSave(), done: page.finishEditing, edit: isEditing ? undefined : page.startEditing,
    onScreen: () => (isEditing ? editor?.text() : file.content) ?? '',
    problem: file.error ?? file.saveError,
  }
  editing = isEditing
  return isEditing && !file.loading && file.content !== null ? <Editor value={file.typedRef.current} turn={file.draftTurn} onType={file.typeDraft} /> : null
}
function NewNotePage() {
  const page = useNoteComposerOrch()
  hand = {
    path: page.targetPath, type: typeInEditor, save: page.requestSave, newNote: () => page.startNewNote(),
    onScreen: () => editor?.text() ?? '', problem: page.saveError ?? page.error,
  }
  return <Editor value={page.editorBody} turn={page.contentTurn} onType={page.setEditorBody} />
}
function TablePage({ path, mode }: { path: string; mode: 'view' | 'edit' }) {
  const page = useTableFileBlock({ path, initialMode: mode })
  hand = {
    path, save: page.save, done: page.save, edit: page.isEditing ? undefined : page.startEditing,
    type: (word) => {
      if (!page.isEditing || !page.draft) return false
      page.change(current => ({ ...current, sheets: current.sheets.map(sheet => ({ ...sheet, rows: sheet.rows.map((row, line) => row.map((cell, at) => (line === 0 && at === 1 ? { ...cell, value: `${cell.value} ${word}` } : cell))) })) }))
      return true
    },
    onScreen: () => (page.draft?.sheets[0].rows ?? []).map(row => row.map(cell => cell.value ?? '').join(',')).join('\n'),
    problem: page.error ?? page.saveError,
    isUnsaved: page.isEditing && page.hasChanges,
  }
  editing = page.isEditing
  return null
}
let editing = true
/** Shows the file where it is now, as the app's tabs do. */
function Tab({ surface, at }: { surface: Surface; at: string }) {
  const [path, setPath] = useState(at)
  useEffect(() => onFileMovedBlock((from, to) => setPath(now => (now === from ? to : now))), [])
  if (surface === 'new') return <NewNotePage />
  const Page = surface === 'note' ? NotePage : TablePage
  return <Page key={path} path={path} mode={editing ? 'edit' : 'view'} />
}

let walks = 0
/** So that a walk that does nothing is not taken for one that goes well. */
const did = { typed: 0, others: 0, moved: 0, choosing: 0, ended: 0, versions: 0 }
async function walk(surface: Surface, steps: Step[], seed: number): Promise<string | null> {
  localStorage.clear()
  // Another day each time: what was read of a file is remembered by its name
  vi.setSystemTime(new Date(2027, 0, 1 + (walks += 1), 12))
  let place = surface === 'table' ? `tables/${walks}.csv` : `notes/${walks}.md`
  const first = surface === 'table' ? 'first,cell\n' : seed % 2 ? 'first' : '---\ntitle: A\n---\nfirst'
  const vault = createMemoryVaultFsBlock({ [place]: first, 'notes/other.md': 'another note', 'thoughts/older.md': 'an older note' })
  const random = randomOf(seed + 7)
  const late = () => new Promise<void>((resolve) => { const by = random(); setTimeout(resolve, by < 0.6 ? by * 10 : by < 0.9 ? by * 100 : 600) })
  const raw = { ...vault.fs }
  /** Goes up when the app ends: what it still had to do on the disk never happens. */
  let lives = 0
  let isEnding = false
  const slow = <A extends unknown[], R>(work: (...args: A) => Promise<R>) => async (...args: A) => {
    const life = lives
    const isAlive = () => { if (life !== lives || isEnding) throw new Error('the app has ended') }
    await late()
    isAlive()
    try { return await work(...args) } finally { await late(); isAlive() }
  }
  /** One step on the disk, whatever waits around it. */
  const write: typeof raw.write = async (path, data, { expected } = {}) => {
    if (expected === null && vault.files.has(path)) throw new Error(`File already exists: ${path}`)
    if (typeof expected === 'string' && vault.files.get(path) !== expected) return raw.write(path, data, { expected })
    await raw.write(path, data)
  }
  Object.assign(vault.fs, {
    read: slow(raw.read), stat: slow(async (path: string) => {
      if (!vault.files.has(path)) throw new Error(`No such file: ${path}`)
      return raw.stat(path)
    }), exists: slow(raw.exists), write: slow(write),
    create: slow((path: string, data: string) => write(path, data, { expected: null })),
    process: slow(async (path: string, fn: (text: string) => string) => raw.write(path, fn(vault.files.get(path)!))),
    rename: slow(async (from: string, to: string) => {
      const text = vault.files.get(from)
      if (text === undefined) throw new Error(`No such file: ${from}`)
      vault.files.delete(from)
      await raw.write(to, text)
    }),
  })
  /** What iCloud keeps beside a file: the texts of other devices, or this one's when another came first. */
  const versions = new Map<string, { text: string; device: string; at: number }[]>()
  if (seed >= WIDE_FROM) Object.assign(vault.fs, {
    versions: slow(async (path: string) => versions.get(path) ?? []),
    settleVersions: slow(async (path: string, texts: string[]) => { versions.set(path, (versions.get(path) ?? []).filter(({ text }) => !texts.includes(text))) }),
  })
  setVaultFSInstance(vault.fs)
  hand = null
  editor = null
  editing = true
  heard.clear()

  const words: string[] = []
  /** When each was typed: a crash may take the last quarter of a second. */
  const typedAt = new Map<string, number>()
  let otherWrote = false
  let seenFalse: string | null = null
  let tab: ReturnType<typeof render> | null = null
  const quietly = (work: Promise<unknown> | undefined) => { void work?.catch(() => undefined) }
  const stop = onFileMovedBlock((from, to) => {
    if (place === from) place = to
    const beside = versions.get(from)
    if (beside) { versions.delete(from); versions.set(to, beside) }
  })
  const say = (kind: string, relPath: string) => heard.forEach(listener => listener({ kind, relPath }))
  /** The app ends, with a moment to write its last words or without one, and is started again. */
  const end = async (warned: boolean) => {
    if (warned) {
      window.dispatchEvent(new Event('pagehide'))
      await vi.advanceTimersByTimeAsync(300)
    } else {
      for (const [word, at] of typedAt) if (Date.now() - at < 300) words.splice(words.indexOf(word), 1)
    }
    typedAt.clear()
    const device = { ...localStorage }
    lives += 1
    isEnding = true
    tab?.unmount()
    tab = null
    hand = null
    await vi.advanceTimersByTimeAsync(4000)
    // What the page still did after its end never was
    localStorage.clear()
    for (const [key, value] of Object.entries(device)) localStorage.setItem(key, value)
    isEnding = false
    did.ended += 1
    open()
  }
  const open = () => { tab ??= render(<Tab surface={surface} at={place} />) }
  const leave = () => { tab?.unmount(); tab = null; hand = null }
  const target = () => (surface === 'new' ? hand?.path : place)
  const todo: Record<Step['do'], (at: number) => void | Promise<void>> = {
    type: (at) => { if (tab && hand?.type(`w${at}w`)) { words.push(`w${at}w`); typedAt.set(`w${at}w`, Date.now()) } },
    pause: () => {}, 'long pause': () => {},
    save: () => quietly(hand?.save()),
    done: () => quietly(hand?.done?.()),
    edit: () => hand?.edit?.(),
    'new note': () => quietly(hand?.newNote?.()),
    'other writes': (at) => {
      const path = target()
      if (!path || !vault.files.has(path)) return
      otherWrote = true
      words.push(`o${at}o`)
      void raw.write(path, `${vault.files.get(path)!.replace(/\n$/, '')}\no${at}o${surface === 'table' ? ',\n' : ''}`)
      heard.forEach(listener => listener({ kind: 'change', relPath: path }))
    },
    refresh: () => dispatchGlobalSyncRefreshBlock({ source: 'topbar', requestedAt: 0, vaultSyncAttempted: true, vaultSyncSucceeded: true }),
    rename: (at) => {
      const path = target()
      if (path && vault.files.has(path)) quietly(renameVaultPathOrch(path, `named ${walks} ${at}${surface === 'table' ? '.csv' : '.md'}`))
    },
    move: (at) => {
      const path = target()
      if (!path || !vault.files.has(path)) return
      void raw.mkdir(`moved${at}`)
      quietly(moveVaultPathOrch(path, `moved${at}`))
    },
    // iCloud: this device's text stays the file, the other's is kept beside it
    'other device': (at) => {
      const path = target()
      if (!path || !vault.files.has(path) || surface === 'table') return
      words.push(`o${at}o`)
      otherWrote = true
      did.versions += 1
      versions.set(path, [...versions.get(path) ?? [], { text: `${vault.files.get(path)}\n\no${at}o`, device: 'Phone', at: Date.now() }])
    },
    // Or the other's becomes the file, and this one's is kept beside it
    'other device first': (at) => {
      const path = target()
      if (!path || !vault.files.has(path) || surface === 'table') return
      words.push(`o${at}o`)
      otherWrote = true
      did.versions += 1
      const mine = vault.files.get(path)!
      versions.set(path, [...versions.get(path) ?? [], { text: mine, device: 'Mac', at: Date.now() }])
      void raw.write(path, `${surface === 'new' ? '' : 'first\n\n'}o${at}o\n`)
      say('change', path)
    },
    deleted: () => {
      const path = target()
      const text = path && vault.files.get(path)
      if (!text) return
      // What is in the file goes by the other's hand
      const gone = [text, ...(versions.get(path) ?? []).map(version => version.text)].join('\n')
      for (const word of [...words]) if (gone.includes(word)) words.splice(words.indexOf(word), 1)
      otherWrote = true
      void raw.delete(path)
      versions.delete(path)
      say('unlink', path)
    },
    quit: () => (surface === 'table' ? undefined : end(true)),
    crash: () => (surface === 'table' ? undefined : end(false)),
    leave, open,
  }
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)
  const look = () => { if (!otherWrote && /changed on disk|changed since/i.test(hand?.problem ?? '')) seenFalse ??= hand!.problem }

  await act(async () => { open(); await pass(1) })
  for (let left = 40; left > 0; left -= 1) await act(() => pass(100))
  for (let at = 0; at < steps.length;) {
    // One act() draws only at its end, as a Mac with its hands full does
    await act(async () => {
      for (let more = true; more && at < steps.length; at += 1) {
        const step = steps[at]
        await todo[step.do](at)
        await pass(step.do === 'long pause' ? 2500 : step.ms)
        more = step.late
      }
    })
    look()
  }
  for (let left = 60; left > 0; left -= 1) { await act(() => pass(left > 30 ? 200 : 1000)); look() }

  /** `isLeft`: the page is gone, so a word on its screen counts no more. A table is saved by hand, or on leaving. */
  const lostWords = (isLeft: boolean): string | null => {
    const kept = [...[...vault.files].filter(([path]) => !path.startsWith('.thinking-space/')).map(([, text]) => text), ...[...versions.values()].flat().map(({ text }) => text)].join('\n')
    const drafts = [...vault.files].filter(([path]) => path.includes('/drafts/')).map(([, text]) => text).join('\n') + Object.values({ ...localStorage }).join('\n')
    const choosing = !isLeft && tab && (surface === 'table' || hand?.problem) ? hand!.onScreen() : ''
    const lost = words.filter(word => ![kept, word.startsWith('o') ? '' : drafts + choosing].some(text => text.includes(word)))
    if (lost.length) return `lost${isLeft ? ' once the page was left' : ''}: ${lost.join(' ')}`
    return kept.includes('another note') && kept.includes('an older note') ? null : 'the words of another note are gone'
  }
  const otherOnScreen = (): string | null => {
    const path = target()
    // Deleted by another program: the text stays on the page
    if (!tab || !hand || hand.problem || !path || hand.isUnsaved || !vault.files.has(path)) return null
    // Without the properties the app keeps, and the empty line a table shows at its end
    const plain = (text: string) => text.replace(/^---\n[^]*?\n---\n+/, '').replace(/\n,*$/, '').trim()
    const inFile = plain(vault.files.get(path) ?? '')
    return plain(hand.onScreen()) === inFile ? null : `on screen "${plain(hand.onScreen())}", in the file "${inFile}"`
  }
  const files = () => `\n  files: ${JSON.stringify([...vault.files].filter(([path]) => !/audit|history|revision/.test(path)))}`
  let wrong = seenFalse ? `"${seenFalse}", and nobody else wrote` : lostWords(false) ?? otherOnScreen()
  if (wrong) wrong += files()
  did.typed += words.filter(word => word.startsWith('w')).length
  did.others += words.filter(word => word.startsWith('o')).length
  did.moved += [...vault.files.keys()].some(path => path.includes('named')) ? 1 : 0
  did.choosing += tab && problemNow() ? 1 : 0
  await act(async () => { leave(); await pass(8000) })
  if (!wrong && lostWords(true)) wrong = lostWords(true) + files()
  stop()
  resetVaultFSInstance()
  return wrong
}

/** The fewest steps that still go wrong. */
async function shrink(surface: Surface, steps: Step[], seed: number): Promise<Step[]> {
  let least = steps
  for (let size = Math.ceil(least.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2)) {
    for (let at = 0; at < least.length;) {
      const fewer = [...least.slice(0, at), ...least.slice(at + size)]
      if (await walk(surface, fewer, seed)) least = fewer
      else at += size
    }
  }
  return least
}

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

const FROM = Number(process.env.FROM ?? 1)
const WALKS = Number(process.env.WALKS ?? 9)
const FOUND = [5077, 6612, 21071, 22430, 40278, 41481, 61444, 80808, 81495, 1002759]
it(`${WALKS} random walks lose no word and tell no untruth`, async () => {
  const failed: string[] = []
  for (const seed of [...process.env.WALKS ? [] : FOUND, ...Array.from({ length: WALKS }, (_, at) => FROM + at),
    ...process.env.WALKS ? [] : Array.from({ length: 12 }, (_, at) => WIDE_FROM + at)]) {
    if (failed.length === 6) break
    const { surface, steps } = planOf(seed)
    if (!await walk(surface, steps, seed)) continue
    const least = await shrink(surface, steps, seed)
    failed.push(`seed ${seed}, ${surface}: ${least.map(step => `${step.do} ${step.ms}${step.late ? ' (not drawn)' : ''}`).join(' → ')}\n  ${await walk(surface, least, seed)}`)
  }
  if (WALKS > 20) console.log(`${walks} walks`, did)
  expect(failed.join('\n\n')).toBe('')
}, WALKS > 20 ? 1_200_000 : 20_000)
