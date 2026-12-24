// A new note whose write was ended on the phone stands whole beside its name, with nothing under the name
// (VaultFileWrite.swift; before 2026-12-24 a note that was there before could end so too). Its text is offered
// as a draft, with its name and the time, and never put back by itself. See docs/contracts/DURABILITY.md.

import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { keptAsDraftBlock } from '@/services/lego_blocks/integrations/keepTextAsDraftBlock'
import { readAllDraftsBlock, writeDurableDraftBlock } from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'
import { createDraftIdBlock, isDraftCoveredByDiskBlock } from '@/services/lego_blocks/units/noteDraftJournalBlock'

/** What can be offered as a note's draft. Anything else stays where it is, whole. */
const isNote = (path: string) => /\.md$/i.test(path) && !/\.excalidraw\.md$/i.test(path)

let looked: Promise<number> | null = null

/** How many were found. One look for each run of the app: a write leaves one only when the app ends. */
export function keepLeftoverTextsBlock(): Promise<number> {
  looked ??= look().catch((error: unknown) => {
    looked = null
    console.warn('[leftoverTexts] could not look for texts left by a write that was ended:', error)
    return 0
  })
  return looked
}

async function look(): Promise<number> {
  const fs = getVaultFS()
  const left = (await fs.leftovers?.() ?? []).filter(({ target }) => isNote(target))
  if (left.length === 0) return 0
  const drafts = await readAllDraftsBlock()
  let kept = 0
  for (const { temp, target, at } of left) {
    const content = await fs.read(temp)
    const isDraft = drafts.some(draft => draft.targetPath === target && isDraftCoveredByDiskBlock(content, draft.content, draft.kind))
    if (!isDraft) {
      const id = createDraftIdBlock(new Date(at))
      // In the vault before the only copy goes.
      if (!await writeDurableDraftBlock({ id, targetPath: target, content, updatedAt: new Date(at).toISOString(), createdTarget: false })) continue
      keptAsDraftBlock(id)
      kept += 1
    }
    await fs.delete(temp).catch(() => undefined)
  }
  return kept
}
