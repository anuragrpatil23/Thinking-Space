import { useEffect, useRef } from 'react'
import { answerTypingBlock } from '@/services/lego_blocks/units/newNoteRequestBlock'

/**
 * New note touched in the iPad's rail or drawer: an empty note takes typing at once, one with something in it is only
 * shown (Anurag, 2026-12-24). `ready` is when the note's file has been read: until then nobody knows which it is.
 */
export function useTypeIfEmptyBlock({ enabled, ready, empty, takeTyping }: {
  enabled: boolean
  ready: boolean
  empty: boolean
  takeTyping: () => void
}): void {
  const asked = useRef(false)
  const attemptRef = useRef(() => {})
  attemptRef.current = () => {
    if (!asked.current || !ready) return
    asked.current = false
    if (enabled && empty) takeTyping()
  }
  useEffect(() => answerTypingBlock(() => { asked.current = true; attemptRef.current() }), [])
  useEffect(() => { attemptRef.current() }, [ready])
}
