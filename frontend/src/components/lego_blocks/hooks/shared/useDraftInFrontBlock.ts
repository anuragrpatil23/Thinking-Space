import { useEffect } from 'react'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { isCertainlyMissingBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { draftToOpenBlock, draftWasOpenedBlock } from '@/services/lego_blocks/units/leftPlaceBlock'
import type { NoteDraftEntryBlock } from '@/services/lego_blocks/units/noteDraftJournalBlock'

/** New Note opened at a start on a note that was never written (unwrittenDraftBlock): its words go in by themselves.
 *  Not if the file has come meanwhile: then the draft is offered, as any other. */
export function useDraftInFrontBlock(drafts: NoteDraftEntryBlock[], restore: (entry: NoteDraftEntryBlock) => void): void {
  useEffect(() => {
    const entry = drafts.find(({ id }) => id === draftToOpenBlock())
    if (!entry?.targetPath) return
    draftWasOpenedBlock()
    void isCertainlyMissingBlock(getVaultFS(), entry.targetPath).then((isMissing) => { if (isMissing) restore(entry) }, () => {})
  }, [drafts, restore])
}
