import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'

interface TypingEditorBlock { focus: (atEnd?: boolean) => void }

/** Somewhere else that takes typing, or a dialog or menu: opened while the page was still coming, it keeps the focus. */
const ELSEWHERE = 'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]'

/**
 * The page's editor takes typing at once: when the page opens, when it is shown again (places stay
 * mounted, KeptLayerBlock), and when `takeTyping` asks. It waits for the editor's code
 * (`onEditorReady`) and for `ready`, whichever is last.
 */
export function useTypingOnOpenBlock<T extends TypingEditorBlock>({ ready, enabled }: { ready: boolean; enabled: boolean }): {
  editorRef: RefObject<T>
  onEditorReady: () => void
  takeTyping: () => void
} {
  const editorRef = useRef<T>(null)
  const editorThere = useRef(false)
  const wanted = useRef(true)
  const now = useRef({ ready, enabled })
  now.current = { ready, enabled }

  const attemptRef = useRef(() => {})
  const active = useRouteActivityListenerBlock((shown) => {
    wanted.current = shown
    // The layer is told before it is switched on again (`inert`), and nothing in it can take the focus until then.
    if (shown) requestAnimationFrame(() => attemptRef.current())
  })
  attemptRef.current = () => {
    if (!wanted.current || !active.current || !now.current.ready || !now.current.enabled || !editorThere.current) return
    wanted.current = false
    if (!document.activeElement?.closest(ELSEWHERE)) editorRef.current?.focus(true)
  }

  useEffect(() => { attemptRef.current() }, [ready, enabled])

  const onEditorReady = useCallback(() => {
    editorThere.current = true
    attemptRef.current()
  }, [])
  const takeTyping = useCallback(() => {
    wanted.current = true
    // Once what asked has been drawn: `ready` may be about to turn false for another note.
    requestAnimationFrame(() => attemptRef.current())
  }, [])
  return { editorRef, onEditorReady, takeTyping }
}
