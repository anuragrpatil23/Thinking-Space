// Keeps a board's file (useCanvasSavingBlock), and brings in the notes jotted elsewhere that wait to
// join the board: when it has loaded, and whenever the window comes back. The two are one job,
// because a note's inbox file may go only after a board that holds the note is written.
// See docs/contracts/DURABILITY.md.

import { useCallback, useEffect, useRef } from 'react'

import { useCanvasSavingBlock } from '@/components/lego_blocks/hooks/shared/useCanvasSavingBlock'
import type { CanvasTile, SetCanvasTilesBlock } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'
import { DEFAULT_POST_IT_COLOR } from '@/components/lego_blocks/units/postItPaletteBlock'
import type { BoardInboxNoteBlock } from '@/services/lego_blocks/integrations/boardInboxBlock'
import type { CanvasStorageAdapter } from '@/services/lego_blocks/integrations/canvasStorageBlock'

export interface CanvasInboxBlock {
  read: () => Promise<BoardInboxNoteBlock[]>
  remove: (ids: string[]) => Promise<void>
}

export function useCanvasInboxBlock({ storage, inbox, tiles, setAllTiles, viewCenter }: {
  storage: CanvasStorageAdapter
  inbox: CanvasInboxBlock | undefined
  tiles: CanvasTile[]
  setAllTiles: SetCanvasTilesBlock
  /** The point of the board in the middle of the screen, where new notes are put. Keep it the same between renders. */
  viewCenter: () => { x: number; y: number }
}): void {
  /** Inbox notes on the board whose inbox file is not yet removed. */
  const pendingInboxIdsRef = useRef<Set<string>>(new Set())
  // Inbox files go only after a write that holds their notes has landed.
  const { loaded } = useCanvasSavingBlock({
    storage,
    tiles,
    setAllTiles,
    onWritten: (written) => {
      const pending = pendingInboxIdsRef.current
      if (!inbox || pending.size === 0) return
      const saved = written.filter(t => pending.has(t.id)).map(t => t.id)
      saved.forEach(id => pending.delete(id))
      if (saved.length > 0) void inbox.remove(saved)
    },
  })

  const tilesRef = useRef(tiles)
  tilesRef.current = tiles
  const pullInbox = useCallback(async () => {
    if (!inbox) return
    const notes = await inbox.read()
    if (notes.length === 0) return
    const onBoard = new Set(tilesRef.current.map(t => t.id))
    // Already on the board (pulled in before a cleanup that never ran): the
    // next write clears its file.
    notes.filter(n => onBoard.has(n.id)).forEach(n => pendingInboxIdsRef.current.add(n.id))
    const fresh = notes.filter(n => !onBoard.has(n.id))
    if (fresh.length === 0) return
    // Where the reader is looking, fanned out so a batch reads as a batch.
    const center = viewCenter()
    const placed: CanvasTile[] = fresh.map((note, i) => ({
      id: note.id,
      type: 'post-it',
      x: Math.round(center.x - 140 + i * 28),
      y: Math.round(center.y - 140 + i * 28),
      w: 280,
      h: 280,
      text: note.text,
      color: DEFAULT_POST_IT_COLOR,
      locked: true,
      createdAt: note.createdAt,
    }))
    fresh.forEach(n => pendingInboxIdsRef.current.add(n.id))
    // Onto the board of that moment: another window's cards may have come in on the same return.
    setAllTiles(now => [...now, ...placed.filter(note => !now.some(tile => tile.id === note.id))])
  }, [inbox, viewCenter, setAllTiles])

  useEffect(() => {
    if (!loaded || !inbox) return
    void pullInbox()
    const onReturn = () => {
      if (document.visibilityState === 'visible') void pullInbox()
    }
    window.addEventListener('focus', onReturn)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      window.removeEventListener('focus', onReturn)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [loaded, inbox, pullInbox])
}
