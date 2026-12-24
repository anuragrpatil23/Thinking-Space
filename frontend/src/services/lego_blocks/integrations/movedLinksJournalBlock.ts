// What a rename or move still owes the notes that link to it: written down before the file moves and
// taken away when they are mended, so that an app ended in between finishes at the next start, and a
// note that could not be read is tried again (movedPathReferencesOrch.ts).
//
// A database of its own, on this device, and each entry on the disk before the promise resolves:
// localStorage is written up to half a minute late, and an app ended in that time forgot the move.
import Dexie, { type Table } from 'dexie'

import { contentHashBlock } from '@/services/lego_blocks/units/contentHashBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'

export interface MovedLinksBlock {
  /** Sorts by when it was written down. */
  id: string
  from: string
  to: string
  /** The notes to mend, by their paths before the move. */
  notes: string[]
  /** The file has moved, and the notes that are left are those that could not be mended then. */
  isLate?: boolean
}

class MovedLinksDB extends Dexie {
  moves!: Table<MovedLinksBlock & { root: string | null }, string>
  marks!: Table<{ id: string; note: string; hash: string }, [string, string]>

  constructor() {
    super('ThinkingSpaceMovedLinks', { chromeTransactionDurability: 'strict' })
    this.version(1).stores({ moves: 'id', marks: '[id+note], id' })
  }
}

const db = new MovedLinksDB()
const LOCK = 'thinkingspace:movedLinks:'
const live = new Set<string>()
let count = 0

/** A full or missing storage never stops a move, nor the mending of its links. */
async function kept<T>(work: () => Promise<T>, otherwise: T): Promise<T> {
  if (typeof indexedDB === 'undefined') return otherwise
  try {
    return await work()
  } catch (error) {
    console.warn('[files] what a move owes could not be written down or read', error)
    return otherwise
  }
}

/** Written down for the vault that is open. */
export async function writeDownMoveBlock({ id, from, to, notes, isLate }: MovedLinksBlock): Promise<void> {
  await kept(async () => { await db.moves.put({ id, root: getStoredVaultRoot(), from, to, notes, isLate: isLate === true }) }, undefined)
}

/** Every move of this vault that is not finished, the oldest first; with `after`, only those begun later. */
export async function unfinishedMovesBlock(after = ''): Promise<MovedLinksBlock[]> {
  const root = getStoredVaultRoot()
  return kept(async () => (await db.moves.where('id').above(after).sortBy('id')).filter(move => move.root === root), [])
}

/** The notes are mended but for `left`, which are tried again. */
export async function settleMoveBlock(id: string, left: string[]): Promise<void> {
  // One that could not be written down is not there to change
  await kept(async () => { await db.moves.update(id, { notes: left, isLate: true }) }, undefined)
  await forgetSettledMovesBlock()
}

/** A move with nothing left to mend stays behind one that has: it says where that one's file went after. */
export async function forgetSettledMovesBlock(): Promise<void> {
  for (const { id, notes, isLate } of await unfinishedMovesBlock()) {
    if (!isLate || notes.length > 0) return
    await remove(id)
  }
}

export async function forgetMoveBlock(id: string): Promise<void> {
  await remove(id)
  await forgetSettledMovesBlock()
}

async function remove(id: string): Promise<void> {
  await kept(() => db.transaction('rw', db.moves, db.marks, async () => {
    await db.moves.delete(id)
    await db.marks.where('id').equals(id).delete()
  }), undefined)
}

/**
 * A note that moved along has links that lead from its old place, and mended twice they would lead
 * elsewhere. So its text before is marked just before it is written: found with another text later, it
 * was mended, or changed by hand since, and is left alone.
 */
export async function markBeforeMendingBlock(id: string, note: string, text: string): Promise<void> {
  await kept(async () => { await db.marks.put({ id, note, hash: contentHashBlock(text) }) }, undefined)
}

export async function isMendedAlreadyBlock(id: string, note: string, text: string): Promise<boolean> {
  const mark = await kept(() => db.marks.get([id, note]), undefined)
  return mark !== undefined && mark.hash !== contentHashBlock(text)
}

/** What an app from before this database left in localStorage is owed all the same. */
export async function takeOverOldMovesBlock(): Promise<void> {
  if (typeof localStorage === 'undefined') return
  const OLD_MARK = 'thinkingspace:movedLinksNote:'
  const keys = Object.keys(localStorage).filter(key => key.startsWith(LOCK) || key.startsWith(OLD_MARK))
  if (keys.length === 0) return
  await kept(async () => {
    await db.transaction('rw', db.moves, db.marks, async () => {
      for (const key of keys) {
        const text = localStorage.getItem(key) ?? ''
        if (key.startsWith(OLD_MARK)) {
          const [, id, note] = /^([^:]*):(.*)$/s.exec(key.slice(OLD_MARK.length)) ?? []
          if (id && note) await db.marks.put({ id, note, hash: text })
          continue
        }
        try {
          const { root, from, to, notes, isLate } = JSON.parse(text)
          await db.moves.put({ id: key.slice(LOCK.length), root, from, to, notes, isLate: isLate === true })
        } catch { /* half a line says nothing */ }
      }
    })
    for (const key of keys) localStorage.removeItem(key)
  }, undefined)
}

/** A new move, held by this window until `letGo`: no other window takes it for one that was cut off. */
export async function holdMoveBlock(): Promise<{ id: string; letGo: () => void }> {
  count += 1
  const id = `${String(Date.now()).padStart(15, '0')}-${String(count).padStart(6, '0')}-${Math.random().toString(36).slice(2, 8)}`
  live.add(id)
  let release = () => {}
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  if (locks) {
    await new Promise<void>((held) => {
      locks.request(LOCK + id, () => { held(); return new Promise<void>((done) => { release = done }) }).catch(() => held())
    })
  }
  return { id, letGo: () => { live.delete(id); release() } }
}

/** Whether the window that began it is still at it. Its lock goes when the window does. */
export async function isMoveHeldBlock(id: string): Promise<boolean> {
  if (live.has(id)) return true
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  return Boolean((await locks?.query())?.held?.some(lock => lock.name === LOCK + id))
}

/** For tests: this window is gone, and with it what it held. */
export function resetHeldMovesBlock(): void {
  live.clear()
}
