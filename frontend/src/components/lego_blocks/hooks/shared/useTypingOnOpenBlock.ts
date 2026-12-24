import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'

interface TypingEditorBlock { focus: (atEnd?: boolean) => void }

/** Somewhere else that takes typing, or a dialog or menu: opened while the page was still coming, it keeps the focus. */
const ELSEWHERE = 'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]'

/**
 * The page's editor takes typing at once: when the page opens, when it is shown again (places stay
 * mounted, KeptLayerBlock), and when `takeTyping` asks. It waits only for the editor's code
 * (`onEditorReady`). Not `enabled`, only `takeTyping` gives it: under a finger the keyboard comes when a note was
 * asked for, not each time the page is shown. `ready` is when the note's file has been read: the caret then goes after its text.
 */
export function useTypingOnOpenBlock<T extends TypingEditorBlock>({ ready, enabled }: { ready: boolean; enabled: boolean }): {
  editorRef: RefObject<T>
  onEditorReady: () => void
  takeTyping: () => void
} {
  const editorRef = useRef<T>(null)
  const editorThere = useRef(false)
  const wanted = useRef(true)
  /** Asked for by `takeTyping`, whatever `enabled` says; it waits for the page to be shown. */
  const asked = useRef(false)
  /** What holds the focus since it was given: the editor. */
  const took = useRef<Element | null>(null)
  const enabledRef = useRef(enabled)
  enabledRef.current = enabled

  const attemptRef = useRef(() => {})
  const active = useRouteActivityListenerBlock((shown) => {
    wanted.current = shown
    if (!shown) asked.current = false
    // The layer is told before it is switched on again (`inert`), and nothing in it can take the focus until then.
    if (shown) requestAnimationFrame(() => attemptRef.current())
  })
  attemptRef.current = () => {
    if (!(asked.current || (wanted.current && enabledRef.current)) || !active.current || !editorThere.current) return
    const isAsked = asked.current
    wanted.current = false
    asked.current = false
    const at = document.activeElement
    // On iOS a keyboard that was closed leaves the page's focus in the editor, and giving it what it has
    // raises no keyboard. So it lets go first.
    if (isAsked && at instanceof HTMLElement && at === took.current) at.blur()
    else if (at?.closest(ELSEWHERE)) return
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
    asked.current = true
    // Once what asked has been drawn.
    requestAnimationFrame(() => attemptRef.current())
  }, [])
  return { editorRef, onEditorReady, takeTyping }
}
