import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { TranscriptItemBlock } from '@/services/lego_blocks/units/parseTranscriptEventsBlock'
import { TX_JUMP_EVENT, type TranscriptRow, type TxJumpDetail } from '@/services/lego_blocks/units/transcriptRowsBlock'

/** Going to one item of a transcript: its fold opens, it scrolls to the middle and lights up for a moment. */
export function useTranscriptJumpBlock(items: TranscriptItemBlock[], rows: TranscriptRow[], idPrefix: string) {
  const [open, setOpen] = useState<Set<number>>(() => new Set())
  const [flash, setFlash] = useState<number | null>(null)
  const [errorCursor, setErrorCursor] = useState(0)
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => { if (flashTimer.current) clearTimeout(flashTimer.current) }, [])

  const errorItems = useMemo(
    () => items.flatMap((it, i) => (it.kind === 'tool' && it.tool.isError ? [i] : [])),
    [items],
  )

  const itemId = useCallback((i: number) => `${idPrefix}-${i}`, [idPrefix])

  const jump = useCallback((itemIndex: number) => {
    const fold = rows.find(
      r => r.kind === 'fold' && r.tools.some(t => t.index === itemIndex),
    ) as Extract<TranscriptRow, { kind: 'fold' }> | undefined
    if (fold) setOpen(prev => new Set(prev).add(fold.start))
    setFlash(itemIndex)
    if (flashTimer.current) clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setFlash(null), 1600)
    // After the fold has expanded and laid out.
    requestAnimationFrame(() => {
      document.getElementById(itemId(itemIndex))?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
  }, [rows, itemId])

  useEffect(() => {
    const onJump = (e: Event) => {
      const d = (e as CustomEvent<TxJumpDetail>).detail
      if (d?.prefix === idPrefix) jump(d.index)
    }
    window.addEventListener(TX_JUMP_EVENT, onJump)
    return () => window.removeEventListener(TX_JUMP_EVENT, onJump)
  }, [idPrefix, jump])

  const nextError = useCallback(() => {
    if (!errorItems.length) return
    const next = errorCursor % errorItems.length
    setErrorCursor(next + 1)
    jump(errorItems[next])
  }, [errorItems, errorCursor, jump])

  const setFoldOpen = useCallback((start: number, shown: boolean) => {
    setOpen(prev => {
      const next = new Set(prev)
      if (shown) next.add(start)
      else next.delete(start)
      return next
    })
  }, [])

  return { open, setFoldOpen, flash, errorCursor, itemId, jump, nextError }
}
