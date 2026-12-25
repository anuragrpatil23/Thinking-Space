// The text of the note on New Note: what is typed, and what the page knows of it.
//
// A key does not draw the page. `contentRef` has the text at once, and there the
// journal and every save read it; `content` is the same text as of the last
// pause, to look at and to decide from. The page is told at once when a key
// changes what it decides from: whether there are words, and whether they are
// saved. The editor holds the text itself and takes one in only when
// `contentTurn` goes up (useEditorTextBlock). See docs/contracts/DURABILITY.md.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'

import { appendCanvasFence, parseNoteCanvasBlock } from '@/services/lego_blocks/units/noteCanvasBlock'
import { noteEditorBodyBlock, splitNoteContentExactBlock, typeOntoContentBlock } from '@/services/lego_blocks/units/noteComposerBlock'

/** How long typing rests before the page is told the text. */
const TYPING_REST_MS = 400

export type NoteTextBlock = ReturnType<typeof useNoteTextBlock>

export function useNoteTextBlock({ savedRef, everyKey }: {
  /** The text the file holds, as far as the page knows. */
  savedRef: MutableRefObject<string>
  /** Tell the page at every key: a list of tasks is short, and what is counted and sent is the list on screen. */
  everyKey: boolean
}) {
  const [content, setContent] = useState('')
  const contentRef = useRef('')
  /** The text came here without properties, so the editor shows all of it: ones typed at its top stay in sight. */
  const [isWhole, setIsWhole] = useState(true)
  const isWholeRef = useRef(true)
  /** `contentRef` has keys in it that `content` has not. */
  const aheadRef = useRef(false)
  const restRef = useRef<number | undefined>(undefined)
  const lastKeyAtRef = useRef(0)
  /** Called at every key, for the journal. */
  const onKeyRef = useRef<() => void>(() => {})
  /** Goes up when something other than typing changed the text. */
  const [contentTurn, setContentTurn] = useState(0)
  const turnRef = useRef(0)
  /** The turn the editor has on screen. The editor's own layout effect runs before this one. */
  const shownTurnRef = useRef(0)
  useLayoutEffect(() => { shownTurnRef.current = contentTurn }, [contentTurn])

  /** Tells the page the text as it is now. */
  const showContent = useCallback(() => {
    window.clearTimeout(restRef.current)
    aheadRef.current = false
    setContent(contentRef.current)
  }, [])
  useEffect(() => () => window.clearTimeout(restRef.current), [])

  /** Another text than the one being typed: a key that comes before the editor shows it goes onto it. */
  const putContent = useCallback((next: string) => {
    contentRef.current = next
    isWholeRef.current = splitNoteContentExactBlock(next).frontmatter === ''
    setIsWhole(isWholeRef.current)
    turnRef.current += 1
    setContentTurn(turnRef.current)
    showContent()
  }, [showContent])

  // The rich editor only ever sees the prose body. Two things are stripped:
  //  - the canvas fence, so nobody stares at raw JSON;
  //  - the YAML frontmatter, which the *capability* generates on save. Before
  //    auto-save existed, the post-save re-read only landed on an explicit
  //    click; now it lands mid-sentence, and having ten lines of uuid/key/tags
  //    appear above the caret while you type is unusable.
  // `content` still holds the full on-disk text — that is what gets written.
  const editorBody = useMemo(() => noteEditorBodyBlock(content, parseNoteCanvasBlock, isWhole), [content, isWhole])

  const hasWords = editorBody.trim() !== ''
  const told = useRef({ content, hasWords, everyKey })
  told.current = { content, hasWords, everyKey }

  /** What the editor holds after a key. `before`, what it showed until then, counts when that was not
   *  this page's text yet; as a function it is asked only while a new text is on its way there. */
  const setEditorBody = useCallback((nextBody: string, before?: string | (() => string)) => {
    const was = typeof before !== 'function' ? before : turnRef.current !== shownTurnRef.current ? before() : undefined
    const next = typeOntoContentBlock(contentRef.current, nextBody, was, { parse: parseNoteCanvasBlock, append: appendCanvasFence }, isWholeRef.current)
    lastKeyAtRef.current = Date.now()
    if (was !== undefined && noteEditorBodyBlock(next, parseNoteCanvasBlock, isWholeRef.current) !== nextBody) {
      putContent(next)
      onKeyRef.current()
      return
    }
    contentRef.current = next
    aheadRef.current = true
    onKeyRef.current()
    const { content, hasWords, everyKey } = told.current
    const saved = savedRef.current
    const decidesOtherwise = (next === saved) !== (content === saved)
      || (nextBody.trim() !== '') !== hasWords
    if (everyKey || decidesOtherwise) { showContent(); return }
    window.clearTimeout(restRef.current)
    restRef.current = window.setTimeout(showContent, TYPING_REST_MS)
  }, [putContent, savedRef, showContent])

  /** The text for a save or the journal of this render: with the keys typed since, and without a text that
   *  belongs to the next render (a note and its to-dos take turns in the one editor). */
  const textNow = useCallback(() => (aheadRef.current ? contentRef.current : told.current.content), [])

  return { content, contentRef, contentTurn, editorBody, lastKeyAtRef, onKeyRef, putContent, savedRef, setEditorBody, showContent, textNow }
}
