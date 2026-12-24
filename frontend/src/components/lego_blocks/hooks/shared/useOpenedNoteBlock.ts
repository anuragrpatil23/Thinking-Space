import { useEffect, useState } from 'react'
import { noteToOpenBlock, noteWasOpenedBlock, sayOpenNoteBlock } from '@/services/lego_blocks/units/leftPlaceBlock'
import { normalizeSegmentsBlock } from '@/services/lego_blocks/units/noteDestinationsBlock'

/** The note New Note opens on when iOS ended the app with it open: its folder and its name, or null for today's. */
export function useOpenedNoteBlock(): { folder: string[]; filename: string } | null {
  const [opened] = useState(() => {
    const segments = normalizeSegmentsBlock(noteToOpenBlock())
    const filename = segments.pop()
    return filename ? { folder: segments, filename } : null
  })
  useEffect(noteWasOpenedBlock, [])
  return opened
}

/** Says which file is open, for the way out. */
export function useSayOpenNoteBlock(path: string | null): void {
  useEffect(() => { sayOpenNoteBlock(path) }, [path])
}
