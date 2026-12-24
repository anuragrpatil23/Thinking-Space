import { useLayoutEffect, useRef, type ReactNode } from 'react'

/** Stands in for the editor's pane: a plain box that does what the editor promises its page. It keeps
 *  its own text, tells every key, and takes `displayDraft` in only when `draftTurn` changes. */
export function PlainEditorPane({ displayDraft, draftTurn, typeDraft, children }: {
  displayDraft: string
  draftTurn: number
  typeDraft: (next: string) => void
  children?: ReactNode
}) {
  const box = useRef<HTMLTextAreaElement>(null)
  const incoming = useRef(displayDraft)
  incoming.current = displayDraft
  useLayoutEffect(() => { if (box.current) box.current.value = incoming.current }, [draftTurn])
  return <>
    <textarea ref={box} aria-label="editor" defaultValue={displayDraft} onInput={event => typeDraft(event.currentTarget.value)} />
    {children}
  </>
}
