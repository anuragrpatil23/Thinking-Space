// The text of a markdown editor, between the page around it and CodeMirror.
//
// CodeMirror has `\n` line ends only; the file keeps its own (lineEndingsBlock.ts).
//
// Without `valueTurn` the page holds the text and hands it back at every key.
// With it the editor holds the text: a key draws nothing, and the page hands a
// text over only when something other than typing changed it, by a new number.
// `value` may then lag behind the typing, so it must never be given to
// react-codemirror, which writes a value that differs over what was typed.

import { useCallback, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { EditorView } from '@codemirror/view'
import { ExternalChange } from '@uiw/react-codemirror'

import { editorLineEndingsBlock, restoreLineEndingsBlock } from '@/services/lego_blocks/units/lineEndingsBlock'

export function useEditorTextBlock({ fileText, valueTurn, onFileTextChange, editorViewRef, followsTyping }: {
  fileText: string
  valueTurn: number | undefined
  onFileTextChange: (next: string, before?: () => string) => void
  editorViewRef: RefObject<EditorView | null>
  /** An open panel works on the text and needs it at every key. */
  followsTyping: boolean
}) {
  const ownsText = valueTurn !== undefined
  /** The text now, with the file's line ends. */
  const textRef = useRef(fileText)
  const takenTurnRef = useRef(valueTurn)
  if (!ownsText || takenTurnRef.current !== valueTurn) {
    takenTurnRef.current = valueTurn
    textRef.current = fileText
  }
  // Read when a key comes. `onFileTextChange` also because a new one would
  // make react-codemirror set up every extension again.
  const latest = useRef({ ownsText, followsTyping, onFileTextChange })
  latest.current = { ownsText, followsTyping, onFileTextChange }
  const [, drawAgain] = useState(0)

  const shownText = ownsText && followsTyping ? textRef.current : fileText
  /** To draw from: as of the last pause in typing, or of the last key while a panel follows it. */
  const value = useMemo(() => editorLineEndingsBlock(shownText), [shownText])
  const [startText, setStartText] = useState(value)

  /** The cursor stays on its word (keepPlaceOnNewValueBlock), and it does not count as typing. */
  const putIntoEditor = useCallback((view: EditorView | null, next: string) => {
    if (!view || view.state.doc.toString() === next) return
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next }, annotations: ExternalChange.of(true) })
  }, [])

  useLayoutEffect(() => {
    if (valueTurn !== undefined) putIntoEditor(editorViewRef.current, editorLineEndingsBlock(textRef.current))
  }, [editorViewRef, putIntoEditor, valueTurn])

  /** CodeMirror's text after a key, and what it showed before: that may be behind the page (typeOntoContentBlock). */
  const takeTyped = useCallback((next: string, before?: () => string) => {
    textRef.current = restoreLineEndingsBlock(textRef.current, next)
    // An editor that holds the text is not behind the page.
    if (latest.current.ownsText || !before) latest.current.onFileTextChange(textRef.current)
    else latest.current.onFileTextChange(textRef.current, before)
    if (latest.current.ownsText && latest.current.followsTyping) drawAgain(count => count + 1)
  }, [])

  /** Another text from a button or a suggestion. */
  const onChange = useCallback((next: string) => {
    if (latest.current.ownsText) putIntoEditor(editorViewRef.current, next)
    takeTyped(next)
  }, [editorViewRef, putIntoEditor, takeTyped])

  /** CodeMirror made its view, perhaps a second one: it gets the text as it is now. */
  const onEditorMade = useCallback((view: EditorView) => {
    if (!latest.current.ownsText) return
    const now = editorLineEndingsBlock(textRef.current)
    putIntoEditor(view, now)
    setStartText(now)
  }, [putIntoEditor])

  return { value, codeMirrorValue: ownsText ? startText : value, onChange, takeTyped, onEditorMade }
}
