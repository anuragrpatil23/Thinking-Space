// The list of every note, for pages that show what was touched lately (Home's cards). Making it goes
// through the whole vault, seconds on a slow disk, so pages asking close together share one walk, and
// a sync, which walks anyway, leaves its list here. One that is about to walk says so, and is waited
// for: at the start Home and the first sync ask at the same moment. Not for a sync or anything that
// must see a change at once: that walks for itself.
import type { VaultEntry, VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

const KEPT_MS = 120_000
let kept: { at: number; notes: Promise<VaultEntry[]> } | null = null
/** Settles when the sync on its way has listed the notes, or has ended without. */
let coming: Promise<unknown> | null = null
let hasCome: (() => void) | null = null

const isFresh = () => kept !== null && Date.now() - kept.at < KEPT_MS

/** The list somebody made lately or is about to have; null when nobody is, and nothing is walked for it. */
export async function walkedNotesBlock(): Promise<VaultEntry[] | null> {
  if (!isFresh() && coming) await coming
  return kept && isFresh() ? kept.notes : null
}

export async function recentNotesBlock(fs: Pick<VaultFS, 'walkVault'>): Promise<VaultEntry[]> {
  if (!isFresh() && coming) await coming
  if (kept && isFresh()) return kept.notes
  const walk = { at: Date.now(), notes: fs.walkVault(['.md']) }
  kept = walk
  // A walk that failed is not kept: the next one to ask tries again.
  walk.notes.catch(() => { if (kept === walk) kept = null })
  return walk.notes
}

export function keepWalkedNotesBlock(notes: VaultEntry[]): void {
  kept = { at: Date.now(), notes: Promise.resolve(notes) }
  hasCome?.()
}

/** A sync that will list every note: until it has, or has ended, nobody else walks for the same list. */
export function expectWalkedNotesBlock(sync: Promise<unknown>): void {
  const mine = coming = Promise.race([sync.catch(() => undefined), new Promise<void>(resolve => { hasCome = resolve })])
  void mine.then(() => { if (coming === mine) coming = null })
}

/** Whether the list is at hand, so that what was saved from an earlier one is not needed. */
export function hasRecentNotesBlock(): boolean {
  return isFresh()
}
