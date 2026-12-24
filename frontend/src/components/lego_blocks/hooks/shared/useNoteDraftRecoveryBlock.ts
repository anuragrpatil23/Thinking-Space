// Which unsaved drafts to offer back, on New Note (all) and on a note's own page (its own).
// See docs/contracts/DURABILITY.md.
//
// Its only job is to answer "is there text from a previous session that never
// reached a file", and the bar is deliberately high: a false offer teaches
// people to dismiss the banner, which is the one outcome that would make the
// whole journal worthless on the day it matters. So it looks for drafts once,
// and every later look only takes away what is settled by now: restored or
// discarded on another page, or landed in its file. The one exception is text another
// page gave up on and told the person to look for here (keepTextAsDraftBlock): New Note
// adds that whenever it is shown.

import { useCallback, useEffect, useRef, useState } from 'react'

import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { keptTextDraftIdsBlock, settleKeptTextBlock } from '@/services/lego_blocks/integrations/keepTextAsDraftBlock'
import { keepLeftoverTextsBlock } from '@/services/lego_blocks/integrations/leftoverTextsBlock'
import {
  isDraftCoveredByDiskBlock,
  sortDraftsByRecencyBlock,
  unresolvedDraftsBlock,
  unsavedPartOfDraftBlock,
  type NoteDraftEntryBlock,
} from '@/services/lego_blocks/units/noteDraftJournalBlock'
import {
  readAllDraftsBlock,
  resolveDraftBlock,
} from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'

/** A draft typed a moment ago may be on its way into its file: the note was
 *  left and opened again, or another window has it. */
export const DRAFT_SETTLES_AFTER_MS_BLOCK = 5000

export type DraftsBesideFileBlock = ReadonlyMap<string, {
  /** The file was written later and has text the draft does not. */
  changedSince: boolean
  /** The part the file does not have; null when there is no file, or nothing to point at. */
  unsaved: string | null
}>

export interface NoteDraftRecoveryBlock {
  /** Drafts holding text that is nowhere else. Newest first. */
  recoverableDrafts: NoteDraftEntryBlock[]
  /** What each of them is beside its file, by id. */
  besideFile: DraftsBesideFileBlock
  /** Drop a draft the user has declined. The only path that deletes journal
   *  text, and it is always a person's explicit choice. */
  discardDraft: (id: string) => Promise<void>
  /** Take a draft off the list once its text is in the editor. Its entry stays
   *  until the journal that adopted it is resolved. */
  forgetDraft: (id: string) => void
  /** Look again at the ones on the list: some may be settled. */
  recheck: () => void
}

interface FoundBlock { drafts: NoteDraftEntryBlock[]; besideFile: DraftsBesideFileBlock }
const NOTHING: FoundBlock = { drafts: [], besideFile: new Map() }

/** The drafts whose text is in no file, each with what it is beside its file. */
async function unsettledDraftsBlock(candidates: NoteDraftEntryBlock[]): Promise<FoundBlock> {
  const fs = getVaultFS()
  const diskByPath = new Map<string, string | null>()
  const writtenAt = new Map<string, number>()
  for (const { targetPath } of candidates) {
    if (!targetPath || diskByPath.has(targetPath)) continue
    try {
      const exists = await fs.exists(targetPath)
      diskByPath.set(targetPath, exists ? await fs.read(targetPath) : null)
      if (exists) writtenAt.set(targetPath, (await fs.stat(targetPath)).mtime)
    } catch {
      // Unreadable target. Treated as absent, which errs toward *offering*
      // recovery — the safe direction when the question is whether text
      // still exists somewhere.
      if (!diskByPath.has(targetPath)) diskByPath.set(targetPath, null)
    }
  }
  const drafts = sortDraftsByRecencyBlock(unresolvedDraftsBlock(candidates, diskByPath))
  const besideFile = new Map(drafts.flatMap(({ id, content, kind, targetPath, updatedAt }) => {
    const disk = targetPath ? diskByPath.get(targetPath) : null
    if ((kind ?? 'note') !== 'note' || typeof disk !== 'string') return []
    const later = (writtenAt.get(targetPath!) ?? 0) > Date.parse(updatedAt)
    return [[id, {
      changedSince: later && !isDraftCoveredByDiskBlock(disk, content),
      unsaved: unsavedPartOfDraftBlock(content, disk),
    }] as const]
  }))
  return { drafts, besideFile }
}

/** `own`: this page's own drafts, which are being typed now. `onlyNote`: a note's
 *  page, which offers the words of that note and nothing else; null looks for nothing. */
export function useNoteDraftRecoveryBlock({ own, onlyNote }: {
  own: readonly string[]
  onlyNote?: string | null
}): NoteDraftRecoveryBlock {
  const [found, setFound] = useState<FoundBlock>(NOTHING)
  const listed = useRef<readonly NoteDraftEntryBlock[]>([])
  listed.current = found.drafts
  const ownIds = own.join('\n')

  useEffect(() => {
    if (onlyNote === null) return
    let cancelled = false
    let timer: number | null = null
    const look = async (again: boolean) => {
      let entries: NoteDraftEntryBlock[]
      try {
        entries = await readAllDraftsBlock()
      } catch {
        return
      }
      const mine = entries.filter(entry => !ownIds.split('\n').includes(entry.id)
        // Tasks and strokes are not prose: To Do mode and the drawing take those back.
        && (onlyNote === undefined || (entry.targetPath === onlyNote && (entry.kind ?? 'note') === 'note')))
      const fresh = (entry: NoteDraftEntryBlock) => onlyNote !== undefined && Date.now() - Date.parse(entry.updatedAt) < DRAFT_SETTLES_AFTER_MS_BLOCK
      const next = await unsettledDraftsBlock(mine.filter(entry => !fresh(entry)))
      if (cancelled) return
      setFound(next)
      if (!again && mine.some(fresh)) timer = window.setTimeout(() => { void look(true) }, DRAFT_SETTLES_AFTER_MS_BLOCK)
    }
    void look(false)
    return () => {
      cancelled = true
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [onlyNote, ownIds])

  const recheck = useCallback(() => {
    if (listed.current.length === 0) return
    const asked = new Set(listed.current.map(entry => entry.id))
    void (async () => {
      const kept = new Map((await readAllDraftsBlock()).map(entry => [entry.id, entry]))
      const next = await unsettledDraftsBlock(listed.current.flatMap(entry => kept.get(entry.id) ?? []))
      const still = new Set(next.drafts.map(entry => entry.id))
      // One that was taken off the list during the look stays off it.
      setFound(current => ({
        drafts: current.drafts.filter(entry => still.has(entry.id) || !asked.has(entry.id)),
        besideFile: new Map([...current.besideFile].filter(([id]) => !asked.has(id)).concat([...next.besideFile])),
      }))
    })().catch(() => { /* cannot be read now: what is offered stays offered */ })
  }, [])
  const addKept = useCallback(() => {
    const isNew = (id: string) => keptTextDraftIdsBlock().has(id) && !listed.current.some(entry => entry.id === id)
    if (onlyNote !== undefined || ![...keptTextDraftIdsBlock()].some(isNew)) return
    void (async () => {
      const next = await unsettledDraftsBlock((await readAllDraftsBlock()).filter(entry => isNew(entry.id)))
      // Asked again: it may have landed, or been listed, during the look.
      const added = next.drafts.filter(entry => isNew(entry.id))
      if (added.length > 0) setFound(current => ({ drafts: sortDraftsByRecencyBlock([...current.drafts, ...added]), besideFile: new Map([...current.besideFile, ...next.besideFile]) }))
    })().catch(() => { /* cannot be read now: it is offered the next time */ })
  }, [onlyNote])
  useEffect(() => {
    if (onlyNote === undefined) void keepLeftoverTextsBlock().then(found => { if (found > 0) addKept() })
  }, [addKept, onlyNote])
  useRouteActivityListenerBlock((here) => { if (here) { recheck(); addKept() } })

  const forgetDraft = useCallback((id: string) => {
    settleKeptTextBlock(id)
    setFound(current => ({ ...current, drafts: current.drafts.filter(entry => entry.id !== id) }))
  }, [])

  const discardDraft = useCallback(async (id: string) => {
    forgetDraft(id)
    await resolveDraftBlock(id)
  }, [forgetDraft])

  return { recoverableDrafts: found.drafts, besideFile: found.besideFile, discardDraft, forgetDraft, recheck }
}
