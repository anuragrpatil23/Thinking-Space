import { useCallback, useEffect, useRef, useState } from 'react'
import { useFileChangedElsewhereBlock } from '@/components/lego_blocks/hooks/shared/useFileChangedElsewhereBlock'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { readTodaysNoteOrch, type TodaysNoteBlock } from '@/services/orchestrators/todaysNoteOrch'
import { todaysNotePathBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import { onVaultIndexChangedBlock } from '@/services/lego_blocks/units/vaultIndexChangedBlock'

/** Today's note in a line, null until it is read. Read again when its page is shown, when the app comes back to the
 *  front (the day may have changed too), when the file is written, and after a sync. No timer. */
export function useTodaysNoteBlock(): TodaysNoteBlock | null {
  const [note, setNote] = useState<TodaysNoteBlock | null>(null)
  const [path, setPath] = useState(todaysNotePathBlock)
  const latest = useRef(0)
  const read = useCallback(() => {
    const mine = ++latest.current
    const now = todaysNotePathBlock()
    setPath(now)
    void readTodaysNoteOrch(now).then((found) => {
      if (mine !== latest.current) return
      // The same answer stays the same object; a line already read stands when the file cannot be read just now.
      setNote(known => (known?.path === now && (found.state === 'unreadable' || (known.state === found.state && known.line === found.line)) ? known : found))
    })
  }, [])
  const isShown = useRouteActivityListenerBlock((shown) => { if (shown) read() })
  useEffect(() => {
    read()
    const stop = onVaultIndexChangedBlock(() => { if (isShown.current) read() })
    return () => { latest.current += 1; stop() }
  }, [isShown, read])
  useFileChangedElsewhereBlock(path, () => { if (isShown.current) read() }, { onReturn: true })
  return note
}
