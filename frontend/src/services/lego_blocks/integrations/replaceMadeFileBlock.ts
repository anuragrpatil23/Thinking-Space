import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { pruneRevisionHistoryBlock, writeRevisionSnapshotBlock } from '@/services/lego_blocks/integrations/revisionHistoryBlock'

/** Writes a file made from a note over the one made before, in which a person may have drawn or written since: that one is kept as a revision. */
export async function replaceMadeFileBlock(fs: VaultFS, path: string, text: string): Promise<void> {
  const old = await readIfThereBlock(fs, path)
  if (old === text) return
  const kept = old === null ? null : await writeRevisionSnapshotBlock(path, old)
  await fs.write(path, text, { expected: old })
  if (kept) await pruneRevisionHistoryBlock(kept).catch(() => undefined)
}
