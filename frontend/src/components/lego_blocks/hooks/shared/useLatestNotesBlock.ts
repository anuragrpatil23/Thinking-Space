import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { onCacheTablesWrittenBlock } from '@/services/lego_blocks/integrations/dbBlock'
import { onVaultIndexChangedBlock } from '@/services/lego_blocks/units/vaultIndexChangedBlock'
import { readLatestNotesOrch, type LatestNoteBlock } from '@/services/orchestrators/latestNotesOrch'

/** The notes changed last, or null until they are read. Read again when a sync wrote something to the index, and when
 *  the page is shown again; never while it is hidden, and no timer. */
export function useLatestNotesBlock(limit: number): LatestNoteBlock[] | null {
  const [notes, setNotes] = useState<LatestNoteBlock[] | null>(null)
  const isOutdatedRef = useRef(false)
  const read = useCallback(() => {
    isOutdatedRef.current = false
    readLatestNotesOrch(limit).then(setNotes, error => {
      console.warn('[latest notes] The index could not be read:', error)
      setNotes(known => known ?? [])
    })
  }, [limit])
  const activeRef = useRouteActivityListenerBlock(active => { if (active) read() })
  useEffect(read, [read])
  useEffect(() => {
    const stopWritten = onCacheTablesWrittenBlock(['files', 'nodes'], () => { isOutdatedRef.current = true })
    const stopChanged = onVaultIndexChangedBlock(() => { if (isOutdatedRef.current && activeRef.current) read() })
    return () => { stopWritten(); stopChanged() }
  }, [activeRef, read])
  return notes
}
