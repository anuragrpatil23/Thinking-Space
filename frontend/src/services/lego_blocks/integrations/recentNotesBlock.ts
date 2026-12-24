// The list of every note, for pages that show what was touched lately (Home's cards). Making it goes
// through the whole vault, seconds on a slow disk, so pages asking close together share one walk, and
// a sync, which walks anyway, leaves its list here. One that is about to walk says so, and is waited
// for: at the start Home and the first sync ask at the same moment. Not for a sync or anything that
// must see a change at once: that walks for itself.
import type { VaultEntry, VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { keptForBlock } from '@/services/lego_blocks/units/keptForBlock'

const kept = keptForBlock<Promise<VaultEntry[]>>(120_000)
/** Settles when the sync on its way has listed the notes, or has ended without. */
let coming: Promise<unknown> | null = null
let hasCome: (() => void) | null = null

/** The list somebody made lately or is about to have; null when nobody is, and nothing is walked for it. */
export async function walkedNotesBlock(): Promise<VaultEntry[] | null> {
  if (!kept.get() && coming) await coming
  return kept.get()
}

export async function recentNotesBlock(fs: Pick<VaultFS, 'walkVault'>): Promise<VaultEntry[]> {
  if (!kept.get() && coming) await coming
  const known = kept.get()
  if (known) return known
  const walk = fs.walkVault(['.md'])
  kept.set(walk)
  // A walk that failed is not kept: the next one to ask tries again.
  walk.catch(() => { if (kept.get() === walk) kept.clear() })
  return walk
}

export function keepWalkedNotesBlock(notes: VaultEntry[]): void {
  kept.set(Promise.resolve(notes))
  hasCome?.()
}

/** A sync that will list every note: until it has, or has ended, nobody else walks for the same list. */
export function expectWalkedNotesBlock(sync: Promise<unknown>): void {
  const mine = coming = Promise.race([sync.catch(() => undefined), new Promise<void>(resolve => { hasCome = resolve })])
  void mine.then(() => { if (coming === mine) coming = null })
}
