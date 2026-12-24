import { useCallback, useState } from 'react'

export type NoteNoticesBlock = ReturnType<typeof useNoteNoticesBlock>

/** What New Note has to say. An auto-save is nobody's action, so it takes nothing
 *  away that a person has not read. How it looks is `NoteNoticesBlock.tsx`. */
export function useNoteNoticesBlock() {
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ text: string; stays: boolean } | null>(null)
  return {
    error,
    message: notice?.text ?? null,
    messageStays: notice?.stays ?? false,
    setError,
    setMessage: useCallback((text: string | null) => setNotice(text === null ? null : { text, stays: false }), []),
    /** Stays until it is taken away, or the note is left. */
    setStayingMessage: useCallback((text: string) => setNotice({ text, stays: true }), []),
  }
}
