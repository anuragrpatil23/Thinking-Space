import { useEffect, useRef } from 'react'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

// A list in Settings saves the moment it is changed, like every other choice there, and
// says so with an Undo. It used to wait for a Save button at the end of a long page.
//
// `ready` holds the save back while the list has a half-finished entry (a folder colour
// with no folder yet, a message with no words): saving then would drop the entry the
// person is still filling in. Typing waits for a pause (`delayMs`), so a word is one save.

export function useSettingsAutoSaveBlock<T>({
  draft,
  dirty,
  ready = true,
  save,
  restore,
  saved,
  what,
  delayMs = 700,
}: {
  /** What is on screen now. */
  draft: T
  /** Whether it differs from what is saved. */
  dirty: boolean
  ready?: boolean
  /** Saves the draft; throws when it could not. */
  save: () => Promise<unknown>
  /** Puts a saved value back on screen as the draft (it is then saved again). */
  restore: (value: T) => void
  /** What is saved now: what Undo puts back. */
  saved: T
  /** Its name in the notice: "Folder colours saved." */
  what: string
  delayMs?: number
}): void {
  const saveRef = useRef(save)
  saveRef.current = save
  const restoreRef = useRef(restore)
  restoreRef.current = restore
  // What was saved before this round of changes: Undo goes back to it.
  const beforeRef = useRef<T>(saved)
  const undoingRef = useRef(false)
  if (!dirty) {
    beforeRef.current = saved
  }

  useEffect(() => {
    if (!dirty || !ready) return
    const timer = window.setTimeout(() => {
      const before = beforeRef.current
      const undoing = undoingRef.current
      undoingRef.current = false
      void saveRef.current().then(() => {
        if (undoing) return
        showTabNoticeBlock({
          text: `${what} saved.`,
          action: {
            label: 'Undo',
            run: () => {
              undoingRef.current = true
              restoreRef.current(before)
            },
          },
        })
      }).catch(() => { /* the save says what went wrong on the page */ })
    }, delayMs)
    return () => window.clearTimeout(timer)
  }, [draft, dirty, ready, delayMs, what])
}
