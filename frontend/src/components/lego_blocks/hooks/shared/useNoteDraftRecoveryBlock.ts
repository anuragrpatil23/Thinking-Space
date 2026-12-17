// Startup recovery sweep for the note draft journal.
// See docs/contracts/DURABILITY.md.
//
// Runs once per composer mount. Its only job is to answer "is there text from a
// previous session that never reached a file", and the bar is deliberately high:
// a false offer teaches people to dismiss the banner, which is the one outcome
// that would make the whole journal worthless on the day it matters.

import { useCallback, useEffect, useState } from 'react'

import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import {
  sortDraftsByRecencyBlock,
  unresolvedDraftsBlock,
  type NoteDraftEntryBlock,
} from '@/services/lego_blocks/units/noteDraftJournalBlock'
import {
  readAllDraftsBlock,
  resolveDraftBlock,
} from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'

export interface NoteDraftRecoveryBlock {
  /** Drafts holding text that is nowhere else. Newest first. */
  recoverableDrafts: NoteDraftEntryBlock[]
  /** Drop a draft the user has declined. The only path that deletes journal
   *  text, and it is always a person's explicit choice. */
  discardDraft: (id: string) => Promise<void>
  /** Take a draft off the list once its text is in the editor. Its entry stays
   *  until the journal that adopted it is resolved. */
  forgetDraft: (id: string) => void
  refresh: () => Promise<void>
}

export function useNoteDraftRecoveryBlock(noteDraftId: string, tasksDraftId: string): NoteDraftRecoveryBlock {
  const [recoverableDrafts, setRecoverableDrafts] = useState<NoteDraftEntryBlock[]>([])

  const refresh = useCallback(async () => {
    let entries: NoteDraftEntryBlock[]
    try {
      entries = await readAllDraftsBlock()
    } catch {
      return
    }
    // The session's own in-flight drafts are not recovery candidates; they are
    // the note and the to-dos in this composer.
    const candidates = entries.filter(entry => entry.id !== noteDraftId && entry.id !== tasksDraftId)
    if (candidates.length === 0) {
      setRecoverableDrafts([])
      return
    }

    const fs = getVaultFS()
    const diskByPath = new Map<string, string | null>()
    for (const entry of candidates) {
      if (!entry.targetPath || diskByPath.has(entry.targetPath)) continue
      try {
        const exists = await fs.exists(entry.targetPath)
        diskByPath.set(entry.targetPath, exists ? await fs.read(entry.targetPath) : null)
      } catch {
        // Unreadable target. Treated as absent, which errs toward *offering*
        // recovery — the safe direction when the question is whether text
        // still exists somewhere.
        diskByPath.set(entry.targetPath, null)
      }
    }
    setRecoverableDrafts(sortDraftsByRecencyBlock(unresolvedDraftsBlock(candidates, diskByPath)))
  }, [noteDraftId, tasksDraftId])

  useEffect(() => { void refresh() }, [refresh])

  const discardDraft = useCallback(async (id: string) => {
    setRecoverableDrafts(current => current.filter(entry => entry.id !== id))
    await resolveDraftBlock(id)
  }, [])

  const forgetDraft = useCallback((id: string) => {
    setRecoverableDrafts(current => current.filter(entry => entry.id !== id))
  }, [])

  return { recoverableDrafts, discardDraft, forgetDraft, refresh }
}
