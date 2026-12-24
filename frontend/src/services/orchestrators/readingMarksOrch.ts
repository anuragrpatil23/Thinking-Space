// The marks of an open document: load every device's copy, merge them, and get
// this device's changes into the vault. Rules: docs/contracts/HIGHLIGHTS.md.
//
// One session per source, shared by whoever has that document open. A change
// goes memory -> journal (same tick) -> vault (a moment later, and at once when
// the app is hidden). Nothing here runs on a repeating timer: the only timeout
// is the one-shot that lets a burst of marks land as a single write.

import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { isCertainlyMissingBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { getReadingInstallIdBlock } from '@/services/lego_blocks/units/storageKeyBlock'
import { subscribeExternalVaultChangesBlock } from '@/services/lego_blocks/integrations/vaultExternalChangeBlock'
import {
  changeReadingMarkFileInTurnBlock,
  listReadingMarkSourceIdsBlock,
  moveReadingMarkFolderBlock,
  readReadingMarkFileBlock,
  readReadingMarkFilesBlock,
  writeReadingMarkFileBlock,
  type StoredReadingMarkFileBlock,
} from '@/services/lego_blocks/integrations/readingMarkStoreBlock'
import {
  READING_MARKS_DIR_BLOCK,
  emptyReadingMarkFileBlock,
  freshestReadingSourceBlock,
  readingSourceIdBlock,
  liveReadingMarksBlock,
  mergeReadingMarkFilesBlock,
  readingMarkFileKindBlock,
  type LiveReadingMarkBlock,
  type MergedReadingMarkBlock,
  type ReadingMarkBlock,
  type ReadingMarkFileBlock,
  type ReadingMarkFileKindBlock,
  type ReadingMarkSourceBlock,
} from '@/services/lego_blocks/units/readingMarkBlock'
import {
  clearReadingMarkJournalBlock,
  journalReadingMarkBlock,
  readReadingMarkJournalBlock,
} from '@/services/lego_blocks/units/readingMarkJournalBlock'

export type { LiveReadingMarkBlock, ReadingMarkBlock, ReadingMarkSourceBlock }

/** Long enough that highlighting a paragraph line by line is one write, short
 *  enough that the journal is rarely the only copy for more than a moment. */
const WRITE_SETTLE_MS_ORCH = 700

const FILE_KINDS_ORCH: readonly ReadingMarkFileKindBlock[] = ['text', 'ink']

export type ReadingMarksStatusOrch = 'idle' | 'pending' | 'saved' | 'failed'

export interface ReadingMarksSessionOrch {
  readonly source: ReadingMarkSourceBlock
  /** Settles once the vault copies are merged in. Marks made before that are kept. */
  readonly ready: Promise<void>
  /** Alive marks in reading order. The same array until something changes. */
  getLive(): readonly LiveReadingMarkBlock[]
  /** Whether this id is known at all, alive or deleted. */
  has(id: string): boolean
  get(id: string): ReadingMarkBlock | null
  getStatus(): ReadingMarksStatusOrch
  subscribe(listener: () => void): () => void
  /** Create or change a mark. `upd` is set here. */
  put(id: string, mark: ReadingMarkBlock, options?: { keepUpd?: boolean }): void
  remove(id: string): void
  flush(): Promise<void>
  /** Pick up what other devices have written since the load. */
  reload(): Promise<void>
  close(): void
}

interface SessionStateOrch {
  source: ReadingMarkSourceBlock
  own: Record<ReadingMarkFileKindBlock, ReadingMarkFileBlock>
  others: StoredReadingMarkFileBlock[]
  merged: Map<string, MergedReadingMarkBlock>
  live: readonly LiveReadingMarkBlock[]
  dirty: Set<ReadingMarkFileKindBlock>
  listeners: Set<() => void>
  refs: number
  timer: ReturnType<typeof setTimeout> | null
  /** Counts the reloads, so that a slow one does not undo a later one. */
  reloads: number
  chain: Promise<void>
  status: ReadingMarksStatusOrch
  session: ReadingMarksSessionOrch
}

const sessionsOrch = new Map<string, SessionStateOrch>()
let changesBoundOrch = false

function recomputeOrch(state: SessionStateOrch): void {
  const install = getReadingInstallIdBlock()
  state.merged = mergeReadingMarkFilesBlock([
    ...state.others,
    ...FILE_KINDS_ORCH.map((kind) => ({ install, file: state.own[kind] })),
  ])
  state.live = liveReadingMarksBlock(state.merged)
}

function notifyOrch(state: SessionStateOrch): void {
  for (const listener of [...state.listeners]) listener()
}

function setStatusOrch(state: SessionStateOrch, status: ReadingMarksStatusOrch): void {
  if (state.status === status) return
  state.status = status
  notifyOrch(state)
}

/** Take a copy into this device's file when it is newer than what is there. */
function adoptOrch(state: SessionStateOrch, id: string, mark: ReadingMarkBlock): boolean {
  const file = state.own[readingMarkFileKindBlock(mark)]
  const existing = file.marks[id]
  if (existing && existing.upd >= mark.upd) return false
  file.marks[id] = mark
  return true
}

/** Moves the marks of a document to the id it has now, and has its file say where it is and what it was called. */
async function giveSourceItsIdOrch(source: ReadingMarkSourceBlock, formerId: string): Promise<void> {
  const fs = getVaultFS()
  const { id } = source
  if (id !== formerId) await moveReadingMarkFolderBlock(fs, formerId, id)
  const install = getReadingInstallIdBlock()
  await changeReadingMarkFileInTurnBlock(id, install, 'text', async () => {
    const file = (await readReadingMarkFileBlock(fs, id, install, 'text')) ?? emptyReadingMarkFileBlock(source)
    const was = [...new Set([...(file.source.was ?? []), ...(source.was ?? []), file.source.id, formerId])].filter((former) => former !== id)
    await writeReadingMarkFileBlock(fs, id, install, 'text', {
      ...file, source: { ...file.source, ...source, at: Date.now(), ...(was.length > 0 ? { was } : {}) },
    })
  })
}

/** A note is known by its path until it has a uuid; the marks made before that are its own all the same. */
async function takeMarksFromPathOrch({ source }: SessionStateOrch): Promise<void> {
  if (source.kind !== 'markdown' && source.kind !== 'rss') return
  const formerId = readingSourceIdBlock(source.kind, source.path)
  if (formerId === source.id) return
  const former = sessionsOrch.get(formerId)
  if (former) await flushOrch(former)
  if (!(await getVaultFS().exists(`${READING_MARKS_DIR_BLOCK}/${formerId}`))) return
  if ((await readReadingMarkFilesBlock(getVaultFS(), formerId)).length > 0) await giveSourceItsIdOrch(source, formerId)
}

async function loadOrch(state: SessionStateOrch): Promise<void> {
  const install = getReadingInstallIdBlock()
  let stored: StoredReadingMarkFileBlock[] = []
  await takeMarksFromPathOrch(state).catch((error) => console.warn('[readingMarksOrch] the marks from before the uuid stay where they are:', error))
  try {
    stored = await readReadingMarkFilesBlock(getVaultFS(), state.source.id)
  } catch {
    stored = []
  }
  state.others = stored.filter((entry) => entry.install !== install)
  for (const entry of stored) {
    if (entry.install !== install) continue
    for (const [id, mark] of Object.entries(entry.file.marks)) adoptOrch(state, id, mark)
  }
  /* Marks a previous run journalled and never got to the vault. */
  let recovered = false
  for (const entry of readReadingMarkJournalBlock()) {
    if (entry.source.id !== state.source.id) continue
    if (adoptOrch(state, entry.id, entry.mark)) {
      state.dirty.add(readingMarkFileKindBlock(entry.mark))
      recovered = true
    }
  }
  recomputeOrch(state)
  notifyOrch(state)
  if (recovered) scheduleWriteOrch(state)
  else void noteWhereItIsOrch(state, stored)
}

/** Moved outside the app: the Reading tab opens a document by the path in the marks, so that is put right. */
async function noteWhereItIsOrch(state: SessionStateOrch, stored: StoredReadingMarkFileBlock[]): Promise<void> {
  const known = freshestReadingSourceBlock(stored)
  /* Two copies of one PDF share their marks: only a path that is gone is replaced. */
  if (!known?.path || known.path === state.source.path || state.live.length === 0) return
  if (!(await isCertainlyMissingBlock(getVaultFS(), known.path)) || state.refs <= 0) return
  state.dirty.add('text')
  scheduleWriteOrch(state)
}

function flushOrch(state: SessionStateOrch): Promise<void> {
  if (state.timer !== null) {
    clearTimeout(state.timer)
    state.timer = null
  }
  state.chain = state.chain.then(async () => {
    if (state.dirty.size === 0) return
    const install = getReadingInstallIdBlock()
    const kinds = [...state.dirty]
    try {
      const fs = getVaultFS()
      for (const kind of kinds) await changeReadingMarkFileInTurnBlock(state.source.id, install, kind, async () => {
        /* Another window of this install may have written since the load.
           Its marks are folded in rather than overwritten. */
        const onDisk = await readReadingMarkFileBlock(fs, state.source.id, install, kind)
        if (onDisk) {
          for (const [id, mark] of Object.entries(onDisk.marks)) adoptOrch(state, id, mark)
        }
        const file = state.own[kind]
        file.source = {
          ...onDisk?.source,
          ...state.source,
          ...(onDisk?.source.path === state.source.path ? {} : { at: Date.now() }),
        }
        file.unread = onDisk?.unread
        file.rest = onDisk?.rest
        const written = { ...file.marks }
        state.dirty.delete(kind)
        try {
          await writeReadingMarkFileBlock(fs, state.source.id, install, kind, file)
        } catch (error) {
          state.dirty.add(kind)
          throw error
        }
        clearReadingMarkJournalBlock(state.source.id, written)
      })
      recomputeOrch(state)
      setStatusOrch(state, state.dirty.size === 0 ? 'saved' : 'pending')
    } catch (error) {
      console.warn('[readingMarksOrch] write failed; marks stay journalled:', error)
      setStatusOrch(state, 'failed')
    }
  })
  return state.chain
}

function scheduleWriteOrch(state: SessionStateOrch): void {
  if (state.timer !== null) clearTimeout(state.timer)
  state.timer = setTimeout(() => {
    state.timer = null
    void flushOrch(state)
  }, WRITE_SETTLE_MS_ORCH)
}

function bindChangesOrch(): void {
  if (changesBoundOrch || typeof document === 'undefined') return
  changesBoundOrch = true
  /* Another window of the app, or another device through iCloud. */
  subscribeExternalVaultChangesBlock(({ relPath }) => {
    const id = relPath?.startsWith(`${READING_MARKS_DIR_BLOCK}/`) ? relPath.split('/')[2] : undefined
    if (id) void sessionsOrch.get(id)?.session.reload()
  })
  document.addEventListener('visibilitychange', () => {
    for (const state of sessionsOrch.values()) {
      /* Hidden is the last callback iOS promises before it may kill the
         process. Visible again is when another device's marks may have
         arrived. */
      if (document.visibilityState === 'hidden') void flushOrch(state)
      else void state.session.reload()
    }
  })
}

function putOrch(state: SessionStateOrch, id: string, mark: ReadingMarkBlock, keepUpd: boolean): void {
  /* Later than the copy it replaces, also when that one was made by a clock that runs ahead: the newest wins. */
  const next: ReadingMarkBlock = keepUpd ? mark : { ...mark, upd: Math.max(Date.now(), (state.merged.get(id)?.mark.upd ?? 0) + 1) }
  const kind = readingMarkFileKindBlock(next)
  state.own[kind].marks[id] = next
  state.dirty.add(kind)
  recomputeOrch(state)
  const journalled = journalReadingMarkBlock({ source: state.source, id, mark: next })
  state.status = 'pending'
  notifyOrch(state)
  if (journalled) scheduleWriteOrch(state)
  else void flushOrch(state)
}

export function openReadingMarksOrch(source: ReadingMarkSourceBlock): ReadingMarksSessionOrch {
  bindChangesOrch()
  const existing = sessionsOrch.get(source.id)
  if (existing) {
    existing.refs += 1
    existing.source = source
    return existing.session
  }

  const state = {
    source,
    own: { text: emptyReadingMarkFileBlock(source), ink: emptyReadingMarkFileBlock(source) },
    others: [],
    merged: new Map(),
    live: [],
    dirty: new Set(),
    listeners: new Set(),
    refs: 1,
    timer: null,
    reloads: 0,
    chain: Promise.resolve(),
    status: 'idle',
  } as unknown as SessionStateOrch

  const ready = loadOrch(state)

  state.session = {
    get source() { return state.source },
    ready,
    getLive: () => state.live,
    has: (id) => state.merged.has(id),
    get: (id) => state.merged.get(id)?.mark ?? null,
    getStatus: () => state.status,
    subscribe(listener) {
      state.listeners.add(listener)
      return () => { state.listeners.delete(listener) }
    },
    put: (id, mark, options) => putOrch(state, id, mark, options?.keepUpd === true),
    remove(id) {
      const current = state.merged.get(id)?.mark
      if (!current || current.del !== 0) return
      const now = Date.now()
      /* The strokes of deleted ink are dropped: a tombstone has to stay
         forever, and it should not carry the handwriting with it. */
      const { strokes: _strokes, ...rest } = current
      putOrch(state, id, { ...rest, ...(current.kind === 'ink' ? { strokes: [] } : {}), del: now }, false)
    },
    flush: () => flushOrch(state),
    async reload() {
      await ready
      const install = getReadingInstallIdBlock()
      const turn = state.reloads += 1
      try {
        const stored = await readReadingMarkFilesBlock(getVaultFS(), state.source.id, state.others)
        if (turn !== state.reloads) return
        state.others = stored.filter((entry) => entry.install !== install)
        /* This install's own files too: another window writes them. */
        for (const entry of stored) {
          if (entry.install !== install) continue
          for (const [id, mark] of Object.entries(entry.file.marks)) adoptOrch(state, id, mark)
        }
        recomputeOrch(state)
        notifyOrch(state)
      } catch {
        // The copies already loaded stay in use.
      }
    },
    close() {
      state.refs -= 1
      if (state.refs > 0) return
      void flushOrch(state).then(() => {
        if (state.refs <= 0 && state.dirty.size === 0) sessionsOrch.delete(state.source.id)
      })
    },
  }

  sessionsOrch.set(source.id, state)
  return state.session
}

/**
 * Write marks a previous run journalled but never got into the vault. Called
 * once at startup: the journal only holds entries because the app went away
 * before a write landed, and the next launch is the first chance to finish it.
 */
export async function drainReadingMarkJournalOrch(): Promise<void> {
  const entries = readReadingMarkJournalBlock()
  if (entries.length === 0) return
  const install = getReadingInstallIdBlock()
  const groups = new Map<string, typeof entries>()
  for (const entry of entries) {
    const key = `${entry.source.id}|${readingMarkFileKindBlock(entry.mark)}`
    const group = groups.get(key)
    if (group) group.push(entry)
    else groups.set(key, [entry])
  }
  for (const group of groups.values()) {
    const { source } = group[0]
    const kind = readingMarkFileKindBlock(group[0].mark)
    try {
      const fs = getVaultFS()
      await changeReadingMarkFileInTurnBlock(source.id, install, kind, async () => {
        const file = (await readReadingMarkFileBlock(fs, source.id, install, kind))
          ?? emptyReadingMarkFileBlock(source)
        let changed = false
        for (const entry of group) {
          const existing = file.marks[entry.id]
          if (existing && existing.upd >= entry.mark.upd) continue
          file.marks[entry.id] = entry.mark
          changed = true
        }
        if (changed) await writeReadingMarkFileBlock(fs, source.id, install, kind, file)
        clearReadingMarkJournalBlock(source.id, file.marks)
      })
    } catch (error) {
      console.warn('[readingMarksOrch] journal drain failed; will retry next launch:', error)
    }
  }
}

const titleOfPathOrch = (path: string) => (path.split('/').pop() ?? path).replace(/\.(pdf|epub|md)$/i, '')

/**
 * After a file or folder moved: the marks say where their document is now, so the Reading tab opens it, and
 * the marks of a document known only by its path (a note without a uuid) move with it.
 */
export async function moveReadingMarkSourcesOrch(from: string, to: string): Promise<void> {
  const moved = (source: ReadingMarkSourceBlock): ReadingMarkSourceBlock | null => {
    const path = remapPathAfterMoveBlock(source.path, from, to)
    return path === source.path ? null : { ...source, path, title: titleOfPathOrch(path), at: Date.now() }
  }
  /* An open document first, so that a write under way does not put the old path back. */
  const pending: Promise<void>[] = []
  for (const state of sessionsOrch.values()) {
    const next = moved(state.source)
    if (!next) continue
    state.source = { id: next.id, kind: next.kind, path: next.path, title: next.title }
    pending.push(flushOrch(state))
  }
  await Promise.all(pending)

  const fs = getVaultFS()
  for (const sourceId of await listReadingMarkSourceIdsBlock(fs)) {
    const source = freshestReadingSourceBlock(await readReadingMarkFilesBlock(fs, sourceId))
    if (!source) continue
    /* An open document's file may have the new path already. */
    const next = moved(source) ?? source
    const before = next === source ? remapPathAfterMoveBlock(source.path, to, from) : source.path
    const isKnownByPath = before !== next.path && sourceId === readingSourceIdBlock(source.kind, before)
    if (next === source && !isKnownByPath) continue
    const id = isKnownByPath ? readingSourceIdBlock(source.kind, next.path) : sourceId
    await giveSourceItsIdOrch({ ...next, id }, sourceId)
    if (id !== sourceId) await sessionsOrch.get(id)?.session.reload()
  }
}

export {
  locateReadingQuoteBlock as locateReadingQuoteOrch,
  readingQuoteContextBlock as readingQuoteContextOrch,
} from '@/services/lego_blocks/units/readingTextAnchorBlock'
export { mintReadingMarkIdBlock as mintReadingMarkIdOrch } from '@/services/lego_blocks/units/readingMarkBlock'
export { PDF_MARK_PALETTE_BLOCK as READING_MARK_PALETTE_ORCH } from '@/services/lego_blocks/units/pdfMarkStyleBlock'
export { resolveReadingMarkRgbBlock as resolveReadingMarkRgbOrch } from '@/services/lego_blocks/units/pdfReadingMarkBlock'

const RSS_ARTICLES_DIR_ORCH = '.thinking-space/rss-feeds/'

/** The source record for a markdown note or a cached feed article. The id is
 *  the note's uuid when it has one, so renaming or moving the note keeps its
 *  marks; a file without one is known by its path. */
export function textReadingSourceOrch(path: string, uuid: string | null): ReadingMarkSourceBlock {
  const kind = path.startsWith(RSS_ARTICLES_DIR_ORCH) ? 'rss' : 'markdown'
  const name = path.split('/').pop() ?? path
  return {
    id: readingSourceIdBlock(kind, uuid ?? path),
    kind,
    path,
    title: name.replace(/\.md$/i, ''),
  }
}

/** The source record for an EPUB in the vault. The id is the book's own
 *  identifier when it has a usable one, so the marks follow the book through
 *  a rename; otherwise the path names it. */
export function epubReadingSourceOrch(path: string, identifier: string | null): ReadingMarkSourceBlock {
  const usable = identifier && identifier.trim().length >= 6 ? identifier.trim() : null
  const name = path.split('/').pop() ?? path
  return {
    id: readingSourceIdBlock('epub', usable ?? path),
    kind: 'epub',
    path,
    title: name.replace(/\.epub$/i, ''),
  }
}
