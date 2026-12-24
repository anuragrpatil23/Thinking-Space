import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'

interface TypingEditorBlock { focus: (atEnd?: boolean) => void }

/** Somewhere else that takes typing, or a dialog or menu: opened while the page was still coming, it keeps the focus. */
const ELSEWHERE = 'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]'

/**
 * The page's editor takes typing at once: when the page opens, when it is shown again (places stay
 * mounted, KeptLayerBlock), and when `takeTyping` asks. It waits only for the editor's code
 * (`onEditorReady`). `ready` is when the note's file has been read: the caret then goes after its text.
 */
export function useTypingOnOpenBlock<T extends TypingEditorBlock>({ ready, enabled }: { ready: boolean; enabled: boolean }): {
  editorRef: RefObject<T>
  onEditorReady: () => void
  takeTyping: () => void
} {
  const editorRef = useRef<T>(null)
  const editorThere = useRef(false)
  const wanted = useRef(true)
  /** What holds the focus since it was given: the editor. */
  const took = useRef<Element | null>(null)
  const enabledRef = useRef(enabled)
  enabledRef.current = enabled

  const attemptRef = useRef(() => {})
  const active = useRouteActivityListenerBlock((shown) => {
    wanted.current = shown
    // The layer is told before it is switched on again (`inert`), and nothing in it can take the focus until then.
    if (shown) requestAnimationFrame(() => attemptRef.current())
  })
  attemptRef.current = () => {
    if (!wanted.current || !active.current || !enabledRef.current || !editorThere.current) return
    wanted.current = false
    if (document.activeElement?.closest(ELSEWHERE)) return
    editorRef.current?.focus(true)
    took.current = document.activeElement
  }

  useEffect(() => { attemptRef.current() }, [enabled])
  useEffect(() => {
    if (ready && took.current && took.current === document.activeElement) editorRef.current?.focus(true)
  }, [ready])

  const onEditorReady = useCallback(() => {
    editorThere.current = true
    attemptRef.current()
  }, [])
  const takeTyping = useCallback(() => {
    wanted.current = true
    // Once what asked has been drawn.
    requestAnimationFrame(() => attemptRef.current())
  }, [])
  return { editorRef, onEditorReady, takeTyping }
}
