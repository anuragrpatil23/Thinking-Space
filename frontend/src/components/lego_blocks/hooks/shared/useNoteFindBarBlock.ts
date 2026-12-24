// Find-in-note — one bar, both modes, two sources. The vault search words
// (explorer filter, ⌘K) light up on their own; ⌘F opens the bar to type,
// which overrides them for this note. Reading mode paints with
// useNoteFindInViewBlock, edit mode with the editor's findMatchLayerBlock;
// both use the same matcher, so they light the same text.
// Highlights belong to the note, not to focus: a background tab keeps its
// matches (and your place among them) so switching back doesn't re-scan and
// jump. Only the bar and the keys follow the active note.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { useNoteFindInViewBlock } from '@/components/lego_blocks/hooks/units/useNoteFindInViewBlock'
import type { MarkdownRichEditorBlockHandle } from '@/components/lego_blocks/integrations/MarkdownRichEditorLazyBlock'
import {
  getSearchHighlightWordsBlock,
  literalFindQueryBlock,
  onSearchHighlightWordsBlock,
  setSearchHighlightQueryBlock,
  wordsFindQueryBlock,
} from '@/services/lego_blocks/units/searchHighlightTermsBlock'

export function useNoteFindBarBlock({ active, findCapable, isEditing, loading, headerRoom }: {
  active: boolean
  /** A drawing, a page of HTML and code have no find here. */
  findCapable: boolean
  isEditing: boolean
  loading: boolean
  /** What the header takes at the top right now, in px. */
  headerRoom: number
}) {
  const viewerStripRef = useRef<HTMLDivElement | null>(null)
  // Find-in-note: null = follow the vault search words; a string = typed into
  // the bar after ⌘F (this note only).
  const [findText, setFindText] = useState<string | null>(null)
  const [findFocusKey, setFindFocusKey] = useState(0)
  const searchWords = useSyncExternalStore(onSearchHighlightWordsBlock, getSearchHighlightWordsBlock)
  const findEligible = active && findCapable
  useEffect(() => { setFindText(null) }, [searchWords])
  const findQuery = useMemo(
    () => (findText !== null ? literalFindQueryBlock(findText) : wordsFindQueryBlock(searchWords)),
    [findText, searchWords],
  )
  const findBarOpen = findEligible && (findText !== null || searchWords.length > 0)
  const openFind = useCallback(() => {
    setFindText(prev => prev ?? searchWords.join(' '))
    setFindFocusKey(key => key + 1)
  }, [searchWords])
  const closeFind = useCallback(() => {
    setFindText(null)
    if (searchWords.length > 0) setSearchHighlightQueryBlock(null)
  }, [searchWords])
  const bodyEditorRef = useRef<MarkdownRichEditorBlockHandle | null>(null)
  // The bar floats just under the sticky chrome (header + the reading view's
  // Contents strip), so it never sits on the toolbar or across the strip's rule.
  const [viewerStripHeight, setViewerStripHeight] = useState(0)
  useEffect(() => {
    const el = viewerStripRef.current
    if (!el || isEditing) {
      setViewerStripHeight(0)
      return
    }
    const measure = () => setViewerStripHeight(el.offsetHeight)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [isEditing, loading, findBarOpen])
  const findBarTop = headerRoom + viewerStripHeight + 10
  const [editFindMatches, setEditFindMatches] = useState<{ count: number; current: number } | null>(null)
  // The editor reports on every edit while find is on; only re-render the
  // note when the count or position actually moved.
  const reportEditFindMatches = useCallback((next: { count: number; current: number }) => {
    setEditFindMatches(prev => (prev && prev.count === next.count && prev.current === next.current ? prev : next))
  }, [])
  useEffect(() => { if (!findQuery) setEditFindMatches(null) }, [findQuery])
  const viewFind = useNoteFindInViewBlock(findCapable && !isEditing, findQuery)
  /* The prose element, for the highlight layer. Find-in-view takes the same
     element through a callback ref, so one stable callback feeds both. */
  const readingTextRef = useRef<HTMLElement | null>(null)
  const viewFindRef = viewFind.ref
  const setReadingTextElement = useCallback((element: HTMLElement | null) => {
    readingTextRef.current = element
    viewFindRef(element)
  }, [viewFindRef])
  const findMatches = isEditing ? editFindMatches : viewFind.matches
  const stepViewFind = viewFind.step
  const stepFind = useCallback((direction: 1 | -1) => {
    if (isEditing) bodyEditorRef.current?.stepFind(direction)
    else stepViewFind(direction)
  }, [isEditing, stepViewFind])
  // Reading mode: ⌘F / ⌘G / ⇧⌘G here (edit mode: the editor's own keymap).
  useEffect(() => {
    if (!findEligible || isEditing) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return
      const key = event.key.toLowerCase()
      if (key === 'f') {
        event.preventDefault()
        openFind()
      } else if (key === 'g' && findBarOpen) {
        event.preventDefault()
        stepFind(event.shiftKey ? -1 : 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [findBarOpen, findEligible, isEditing, openFind, stepFind])

  return {
    searchWords, findText, setFindText, findFocusKey, findQuery, findBarOpen, findBarTop, findMatches, openFind, closeFind,
    stepFind, bodyEditorRef, viewerStripRef, readingTextRef, setReadingTextElement, reportEditFindMatches,
  }
}
