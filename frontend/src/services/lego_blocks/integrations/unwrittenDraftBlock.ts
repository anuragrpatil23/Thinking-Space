// At a start: the note that was being typed when the app ended, before it was ever a file. Its words are only in
// a draft, and Home says nothing of them. See docs/contracts/DURABILITY.md, "Drafts".

import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { readAllDraftsBlock } from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'
import { isCertainlyMissingBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { listMarkBlock } from '@/services/lego_blocks/units/contentHashBlock'
import { LEFT_PLACE_LASTS_MS_BLOCK } from '@/services/lego_blocks/units/leftPlaceBlock'
import { isDraftCoveredByDiskBlock, sortDraftsByRecencyBlock, type NoteDraftEntryBlock } from '@/services/lego_blocks/units/noteDraftJournalBlock'
import { STORAGE_KEYS, getStorageItem, setStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

export type UnwrittenDraftBlock = NoteDraftEntryBlock & { targetPath: string }

/**
 * The newest draft of this sitting, if it is a note's and that note is certainly not there. Any other is offered in
 * New Note and never put in front: a file that is there may be newer. The same words are brought back once: if they
 * are still in no file at the next start, the app ended on them, and that start is Home's.
 */
export async function unwrittenDraftBlock(now = Date.now()): Promise<UnwrittenDraftBlock | null> {
  const [newest] = sortDraftsByRecencyBlock((await readAllDraftsBlock()).filter(({ content, kind, updatedAt }) => (
    (kind ?? 'note') === 'note' && now - Date.parse(updatedAt) < LEFT_PLACE_LASTS_MS_BLOCK && !isDraftCoveredByDiskBlock(content, null)
  )))
  if (!newest?.targetPath || !(await isCertainlyMissingBlock(getVaultFS(), newest.targetPath))) return null
  // A short mark, not the words: they can be longer than what local storage takes
  const words = listMarkBlock([`${newest.targetPath}\n${newest.content}`])
  if (getStorageItem(STORAGE_KEYS.draftBroughtBack) === words) return null
  setStorageItem(STORAGE_KEYS.draftBroughtBack, words)
  return { ...newest, targetPath: newest.targetPath }
}
