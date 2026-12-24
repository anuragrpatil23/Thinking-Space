import {
  resolveDraftBlock,
  writeDurableDraftBlock,
  writeHotDraftBlock,
} from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'
import { createDraftIdBlock } from '@/services/lego_blocks/units/noteDraftJournalBlock'

/** Kept since the app opened and not taken back yet, by id: New Note may have looked for drafts before these were made. */
const keptNow = new Set<string>()
export function keptTextDraftIdsBlock(): ReadonlySet<string> { return keptNow }
/** A draft that was written just now for text found elsewhere: New Note looks for it too. */
export function keptAsDraftBlock(id: string): void { keptNow.add(id) }
/** Restored or discarded: New Note does not offer it again. */
export function settleKeptTextBlock(id: string): void { keptNow.delete(id) }

/** Keep text that has nowhere else to be, as a draft that New Note offers. On this device before it
 *  returns, in the vault a moment later. Gives back what forgets it, for when the text landed after all. */
export function keepTextAsDraftBlock(content: string, targetPath: string | null = null): () => void {
  const entry = { id: createDraftIdBlock(), targetPath, content, updatedAt: new Date().toISOString(), createdTarget: false }
  keptNow.add(entry.id)
  writeHotDraftBlock(entry)
  const stored = writeDurableDraftBlock(entry)
  return () => { keptNow.delete(entry.id); void stored.then(() => resolveDraftBlock(entry.id)) }
}
