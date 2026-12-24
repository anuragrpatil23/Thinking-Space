import { useCallback } from 'react'
import { useIndexReadingBlock } from '@/components/lego_blocks/hooks/shared/useIndexReadingBlock'
import { readLatestNotesOrch, type LatestNoteBlock } from '@/services/orchestrators/latestNotesOrch'

const NONE: LatestNoteBlock[] = []

/** The notes changed last, or null until they are read. `fromIndexOnly`: no note is opened for its first words. */
export function useLatestNotesBlock(limit: number, fromIndexOnly = false): LatestNoteBlock[] | null {
  return useIndexReadingBlock(useCallback(() => readLatestNotesOrch(limit, fromIndexOnly), [fromIndexOnly, limit]), NONE)
}
