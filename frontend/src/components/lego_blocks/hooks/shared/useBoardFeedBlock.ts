// What Home's board holds, for a page that only shows it (the phone's), with the notes jotted here
// that no computer has put on it yet (boardInboxBlock). Home stays mounted behind other pages, so
// both are read again when the person comes back, and after a sync.

import { useCallback, useEffect, useRef, useState } from 'react'

import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { addBoardInboxNoteBlock, readBoardInboxBlock, type BoardInboxNoteBlock } from '@/services/lego_blocks/integrations/boardInboxBlock'
import { homeCanvasStorage } from '@/services/lego_blocks/integrations/homeCanvasStorageBlock'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'

export function useBoardFeedBlock() {
  /** Null until the first look. */
  const [tiles, setTiles] = useState<CanvasTile[] | null>(null)
  const [inboxNotes, setInboxNotes] = useState<BoardInboxNoteBlock[]>([])
  const [failed, setFailed] = useState(false)
  const last = useRef(0)

  const read = useCallback(() => {
    const mine = ++last.current
    const since = Date.now()
    homeCanvasStorage.look().then((loaded) => {
      if (mine !== last.current) return
      setTiles(loaded ?? [])
      setFailed(false)
    }, () => {
      if (mine !== last.current) return
      // What was read before stays: a board that cannot be read is not an empty one.
      setTiles(shown => shown ?? [])
      setFailed(true)
    })
    void readBoardInboxBlock().then((notes) => {
      // One jotted while this was reading is not in it yet.
      if (mine === last.current) setInboxNotes(shown => [...notes, ...shown.filter(one => one.createdAt >= since && !notes.some(note => note.id === one.id))])
    })
  }, [])

  const isShown = useRouteActivityListenerBlock((shown) => { if (shown) read() })
  useEffect(() => {
    read()
    const back = () => { if (document.visibilityState === 'visible' && isShown.current) read() }
    document.addEventListener('visibilitychange', back)
    const offSync = addGlobalSyncRefreshListenerBlock(back)
    return () => {
      last.current += 1
      document.removeEventListener('visibilitychange', back)
      offSync()
    }
  }, [isShown, read])

  const addNote = useCallback(async (text: string) => {
    const note = await addBoardInboxNoteBlock(text)
    setInboxNotes(prev => [...prev, note])
  }, [])

  return { tiles, inboxNotes, failed, addNote }
}
