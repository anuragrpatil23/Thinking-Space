import { useCallback } from 'react'
import { useIndexReadingBlock } from '@/components/lego_blocks/hooks/shared/useIndexReadingBlock'
import { todaysNotePathBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import { readLatestNotesOrch, type LatestNoteBlock } from '@/services/orchestrators/latestNotesOrch'

const NONE: LatestNoteBlock[] = []

/** The notes changed last, or null until they are read. `fromIndexOnly`: no note is opened for its first words.
 *  `withoutToday`: today's note is passed over, unless it is the only one. */
export function useLatestNotesBlock(limit: number, fromIndexOnly = false, withoutToday = false): LatestNoteBlock[] | null {
  return useIndexReadingBlock(useCallback(async () => {
    const notes = await readLatestNotesOrch(limit, fromIndexOnly)
    if (!withoutToday || notes.length < 2) return notes
    // Asked at each reading: the page stays open past midnight
    const today = todaysNotePathBlock()
    return notes.filter(note => note.path !== today)
  }, [fromIndexOnly, limit, withoutToday]), NONE)
}
