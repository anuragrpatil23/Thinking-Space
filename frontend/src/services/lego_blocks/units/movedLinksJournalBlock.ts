// What a rename or move still owes the notes that link to it: written down before the file moves and
// taken away when they are mended, so that an app ended in between finishes at the next start
// (movedPathReferencesOrch.ts). On the device, one key for each move: two windows never write one key.
import { contentHashBlock } from './contentHashBlock'
import { getStoredVaultRoot } from './storageKeyBlock'

export interface MovedLinksBlock {
  /** Sorts by when it was written down. */
  id: string
  from: string
  to: string
  /** The notes to mend, by their paths before the move. */
  notes: string[]
}

const PREFIX = 'thinkingspace:movedLinks:'
const NOTE_PREFIX = 'thinkingspace:movedLinksNote:'
const live = new Set<string>()
let count = 0

/** Written down for the vault that is open. A full or missing storage never stops the move itself. */
export function writeDownMoveBlock(id: string, from: string, to: string, notes: string[]): MovedLinksBlock {
  try {
    localStorage.setItem(PREFIX + id, JSON.stringify({ root: getStoredVaultRoot(), from, to, notes }))
  } catch (error) {
    console.warn('[files] a move could not be written down first', error)
  }
  return { id, from, to, notes }
}

/** Every move of this vault that is not finished, the oldest first. */
export function unfinishedMovesBlock(): MovedLinksBlock[] {
  if (typeof localStorage === 'undefined') return []
  const root = getStoredVaultRoot()
  const moves: MovedLinksBlock[] = []
  for (const key of Object.keys(localStorage).filter(one => one.startsWith(PREFIX)).sort()) {
    try {
      const { root: itsRoot, from, to, notes } = JSON.parse(localStorage.getItem(key) ?? '')
      if (itsRoot === root) moves.push({ id: key.slice(PREFIX.length), from, to, notes })
    } catch {
      localStorage.removeItem(key) // half a line says nothing
    }
  }
  return moves
}

export function forgetMoveBlock(id: string): void {
  if (typeof localStorage === 'undefined') return
  localStorage.removeItem(PREFIX + id)
  for (const key of Object.keys(localStorage)) if (key.startsWith(`${NOTE_PREFIX}${id}:`)) localStorage.removeItem(key)
}

/**
 * A note that moved along has links that lead from its old place, and mended twice they would lead
 * elsewhere. So its text before is marked just before it is written: found with another text later, it
 * was mended, or changed by hand since, and is left alone.
 */
export function markBeforeMendingBlock(id: string, note: string, text: string): void {
  try {
    localStorage.setItem(`${NOTE_PREFIX}${id}:${note}`, contentHashBlock(text))
  } catch { /* no room: the note is mended all the same */ }
}

export function isMendedAlreadyBlock(id: string, note: string, text: string): boolean {
  if (typeof localStorage === 'undefined') return false
  const before = localStorage.getItem(`${NOTE_PREFIX}${id}:${note}`)
  return before !== null && before !== contentHashBlock(text)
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
      locks.request(PREFIX + id, () => { held(); return new Promise<void>((done) => { release = done }) }).catch(() => held())
    })
  }
  return { id, letGo: () => { live.delete(id); release() } }
}

/** Whether the window that began it is still at it. Its lock goes when the window does. */
export async function isMoveHeldBlock(id: string): Promise<boolean> {
  if (live.has(id)) return true
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  return Boolean((await locks?.query())?.held?.some(lock => lock.name === PREFIX + id))
}

/** For tests: this window is gone, and with it what it held. */
export function resetHeldMovesBlock(): void {
  live.clear()
}
