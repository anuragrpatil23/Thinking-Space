// The list of every note, for pages that show what was touched lately (Home's cards). Making it goes
// through the whole vault, seconds on a slow disk, so pages asking close together share one walk, and
// a sync, which walks anyway, leaves its list here. Not for a sync or anything that must see a change
// at once: that walks for itself.
import type { VaultEntry, VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

const KEPT_MS = 120_000
let kept: { at: number; notes: Promise<VaultEntry[]> } | null = null

export function recentNotesBlock(fs: Pick<VaultFS, 'walkVault'>): Promise<VaultEntry[]> {
  if (kept && Date.now() - kept.at < KEPT_MS) return kept.notes
  const walk = { at: Date.now(), notes: fs.walkVault(['.md']) }
  kept = walk
  // A walk that failed is not kept: the next one to ask tries again.
  walk.notes.catch(() => { if (kept === walk) kept = null })
  return walk.notes
}

export function keepWalkedNotesBlock(notes: VaultEntry[]): void {
  kept = { at: Date.now(), notes: Promise.resolve(notes) }
}
