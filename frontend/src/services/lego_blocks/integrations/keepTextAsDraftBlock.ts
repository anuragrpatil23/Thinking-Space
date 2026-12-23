import {
  resolveDraftBlock,
  writeDurableDraftBlock,
  writeHotDraftBlock,
} from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'
import { createDraftIdBlock } from '@/services/lego_blocks/units/noteDraftJournalBlock'

/** Keep text that has nowhere else to be, as a draft that New Note offers. On this device before it
 *  returns, in the vault a moment later. Gives back what forgets it, for when the text landed after all. */
export function keepTextAsDraftBlock(content: string, targetPath: string | null = null): () => void {
  const entry = { id: createDraftIdBlock(), targetPath, content, updatedAt: new Date().toISOString(), createdTarget: false }
  writeHotDraftBlock(entry)
  const stored = writeDurableDraftBlock(entry)
  return () => { void stored.then(() => resolveDraftBlock(entry.id)) }
}
