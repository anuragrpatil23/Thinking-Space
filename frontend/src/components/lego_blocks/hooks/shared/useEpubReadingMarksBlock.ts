import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  READING_MARK_PALETTE_ORCH,
  epubReadingSourceOrch,
  mintReadingMarkIdOrch,
  openReadingMarksOrch,
  resolveReadingMarkRgbOrch,
  type LiveReadingMarkBlock,
  type ReadingMarkBlock,
  type ReadingMarksSessionOrch,
} from '@/services/orchestrators/readingMarksOrch'

/* Highlights in an EPUB, on the same store and bars as every other reader.

   The book renders inside foliate's iframes, so three things differ from the
   PDF and markdown readers and are all handled here:

   - **Where a mark is** is a CFI, the EPUB standard's address for a range of
     text, which survives a change of font size or page width.
   - **Drawing** is foliate's overlayer: this hook only says which CFIs carry
     a mark and in which colour.
   - **Selection** happens in the iframe's document, so it is listened for
     there and its rects are moved into this window's coordinates before the
     bar is placed.

   A mark is re-addressed by CFI only. Re-finding by quote when a CFI no longer
   resolves (a re-published edition) is not done yet; such a mark is not drawn
   and stays in the store. */

const HIGHLIGHT_COLORS_BLOCK = READING_MARK_PALETTE_ORCH.filter((color) => color.key !== 'ink')
const LAST_COLOR_KEY_BLOCK = 'thinkspc:reading-mark-color'
const SELECTION_SETTLE_MS_BLOCK = 240
const SELECTION_HOLD_MS_BLOCK = 900
const EMPTY_LIVE_BLOCK: readonly LiveReadingMarkBlock[] = []

/** The parts of foliate's view this hook uses. */
export interface EpubMarkViewBlock extends EventTarget {
  addAnnotation(annotation: { value: string }): Promise<unknown>
  deleteAnnotation(annotation: { value: string }): Promise<unknown>
  getCFI(index: number, range: Range): string
}

export interface EpubOverlayerBlock {
  highlight: (rects: unknown, options?: { color?: string }) => unknown
}

export interface EpubSelectionBlock {
  rect: DOMRect
  cfi: string
  text: string
}

function readLastColorBlock(): string {
  try {
    const stored = window.localStorage.getItem(LAST_COLOR_KEY_BLOCK)
    if (stored && HIGHLIGHT_COLORS_BLOCK.some((color) => color.key === stored)) return stored
  } catch {
    // Falls through to the default.
  }
  return HIGHLIGHT_COLORS_BLOCK[0].key
}

/* A range inside a book iframe, as a rect in this window. */
function rangeRectInWindowBlock(range: Range): DOMRect | null {
  const frame = range.startContainer.ownerDocument?.defaultView?.frameElement
  const origin = frame?.getBoundingClientRect()
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const rect of Array.from(range.getClientRects())) {
    if (rect.width < 1 || rect.height < 1) continue
    left = Math.min(left, rect.left); top = Math.min(top, rect.top)
    right = Math.max(right, rect.right); bottom = Math.max(bottom, rect.bottom)
  }
  if (!Number.isFinite(left)) return null
  return new DOMRect(left + (origin?.left ?? 0), top + (origin?.top ?? 0), right - left, bottom - top)
}

export function useEpubReadingMarksBlock(params: {
  path: string
  /** False for a book assembled in memory: its CFIs do not outlive a rebuild. */
  enabled: boolean
  /** Where the reader is now, recorded on a new mark. */
  getPlace: () => { fraction: number; chapter: string }
}) {
  const { path, enabled, getPlace } = params
  const [session, setSession] = useState<ReadingMarksSessionOrch | null>(null)
  const [view, setView] = useState<EpubMarkViewBlock | null>(null)
  const [selection, setSelection] = useState<EpubSelectionBlock | null>(null)
  const [activeMark, setActiveMark] = useState<{ id: string; x: number; y: number } | null>(null)
  const [colorKey, setColorKey] = useState(readLastColorBlock)

  const overlayerRef = useRef<EpubOverlayerBlock | null>(null)
  /* cfi -> the mark drawn there. Read by foliate's draw and tap events, which
     arrive outside React's render. */
  const byCfiRef = useRef<Map<string, { id: string; color: string }>>(new Map())
  const drawnRef = useRef<Map<string, string>>(new Map())
  const selectionDocRef = useRef<Document | null>(null)
  const holdUntilRef = useRef(0)
  const getPlaceRef = useRef(getPlace)
  getPlaceRef.current = getPlace

  const subscribe = useCallback((listener: () => void) =>
    session ? session.subscribe(listener) : () => {}, [session])
  const marks = useSyncExternalStore(subscribe, () => session?.getLive() ?? EMPTY_LIVE_BLOCK)

  /** Called once the book is open: its identifier names the mark folder. */
  const openBook = useCallback((identifier: string | null | undefined): (() => void) => {
    if (!enabled) return () => {}
    const opened = openReadingMarksOrch(epubReadingSourceOrch(path, identifier ?? null))
    setSession(opened)
    return () => {
      opened.close()
      setSession((current) => (current === opened ? null : current))
    }
  }, [enabled, path])

  /** Called when the foliate view is created. Returns its undo. */
  const bindView = useCallback((target: EpubMarkViewBlock, overlayer: EpubOverlayerBlock): (() => void) => {
    if (!enabled) return () => {}
    overlayerRef.current = overlayer
    drawnRef.current = new Map()
    const timers = new Set<number>()

    const handleLoadBlock = (event: Event) => {
      const { doc, index } = (event as CustomEvent<{ doc: Document; index: number }>).detail
      let timer: number | null = null
      const sampleBlock = () => {
        timer = null
        const live = doc.getSelection()
        if (!live || live.isCollapsed || live.rangeCount === 0) {
          /* A touch on the bar may collapse the selection before its click. */
          if (Date.now() >= holdUntilRef.current && selectionDocRef.current === doc) {
            selectionDocRef.current = null
            setSelection(null)
          }
          return
        }
        const range = live.getRangeAt(0)
        const rect = rangeRectInWindowBlock(range)
        const text = live.toString().replace(/\s+/g, ' ').trim()
        if (!rect || !text) return
        let cfi: string
        try {
          cfi = target.getCFI(index, range)
        } catch {
          return
        }
        selectionDocRef.current = doc
        setActiveMark(null)
        setSelection({ rect, cfi, text })
      }
      doc.addEventListener('selectionchange', () => {
        if (timer !== null) {
          window.clearTimeout(timer)
          timers.delete(timer)
        }
        timer = window.setTimeout(sampleBlock, SELECTION_SETTLE_MS_BLOCK)
        timers.add(timer)
      })
    }

    /* A section's overlay exists only while the section is loaded, so the
       marks are handed over again each time one is created. */
    const handleCreateOverlayBlock = () => {
      for (const cfi of byCfiRef.current.keys()) void target.addAnnotation({ value: cfi }).catch(() => undefined)
    }

    const handleDrawBlock = (event: Event) => {
      const { draw, annotation } = (event as CustomEvent<{
        draw: (func: unknown, options?: { color?: string }) => void
        annotation: { value: string }
      }>).detail
      const entry = byCfiRef.current.get(annotation.value)
      if (!entry || !overlayerRef.current) return
      const [r, g, b] = resolveReadingMarkRgbOrch(entry.color)
      draw(overlayerRef.current.highlight, { color: `rgb(${r} ${g} ${b})` })
    }

    const handleShowBlock = (event: Event) => {
      const { value, range } = (event as CustomEvent<{ value: string; range: Range }>).detail
      const entry = byCfiRef.current.get(value)
      const rect = rangeRectInWindowBlock(range)
      if (!entry || !rect) return
      setSelection(null)
      setActiveMark({ id: entry.id, x: rect.left + rect.width / 2, y: rect.top })
    }

    target.addEventListener('load', handleLoadBlock)
    target.addEventListener('create-overlay', handleCreateOverlayBlock)
    target.addEventListener('draw-annotation', handleDrawBlock)
    target.addEventListener('show-annotation', handleShowBlock)
    setView(target)
    return () => {
      target.removeEventListener('load', handleLoadBlock)
      target.removeEventListener('create-overlay', handleCreateOverlayBlock)
      target.removeEventListener('draw-annotation', handleDrawBlock)
      target.removeEventListener('show-annotation', handleShowBlock)
      for (const timer of timers) window.clearTimeout(timer)
      setView((current) => (current === target ? null : current))
      setSelection(null)
      setActiveMark(null)
    }
  }, [enabled])

  /* Keep what foliate draws in step with the store. */
  useEffect(() => {
    if (!view) return
    const wanted = new Map<string, { id: string; color: string }>()
    for (const { id, mark } of marks) {
      if (mark.kind === 'text' && mark.loc.cfi) wanted.set(mark.loc.cfi, { id, color: mark.color })
    }
    byCfiRef.current = wanted
    const drawn = drawnRef.current
    for (const cfi of [...drawn.keys()]) {
      if (wanted.has(cfi)) continue
      drawn.delete(cfi)
      void view.deleteAnnotation({ value: cfi }).catch(() => undefined)
    }
    for (const [cfi, entry] of wanted) {
      if (drawn.get(cfi) === entry.color) continue
      drawn.set(cfi, entry.color)
      void view.addAnnotation({ value: cfi }).catch(() => undefined)
    }
  }, [marks, view])

  const clearSelection = useCallback(() => {
    holdUntilRef.current = 0
    selectionDocRef.current?.getSelection()?.removeAllRanges()
    selectionDocRef.current = null
    setSelection(null)
  }, [])

  const holdSelection = useCallback(() => {
    holdUntilRef.current = Date.now() + SELECTION_HOLD_MS_BLOCK
  }, [])

  const highlight = useCallback((key: string) => {
    if (!session || !selection) return
    const now = Date.now()
    const place = getPlaceRef.current()
    session.put(mintReadingMarkIdOrch(now), {
      kind: 'text',
      style: 'highlight',
      at: now,
      upd: now,
      quote: selection.text,
      loc: { cfi: selection.cfi },
      pos: Number(place.fraction.toFixed(5)),
      ...(place.chapter ? { where: place.chapter } : {}),
      color: key,
      origin: 'app',
      del: 0,
    })
    if (key !== colorKey) {
      setColorKey(key)
      try {
        window.localStorage.setItem(LAST_COLOR_KEY_BLOCK, key)
      } catch {
        // The colour just is not remembered.
      }
    }
    clearSelection()
  }, [clearSelection, colorKey, selection, session])

  const updateMark = useCallback((id: string, patch: Partial<ReadingMarkBlock>) => {
    const current = session?.get(id)
    if (session && current && current.del === 0) session.put(id, { ...current, ...patch })
  }, [session])

  const removeMark = useCallback((id: string) => {
    session?.remove(id)
    setActiveMark(null)
  }, [session])

  /** The page turned: bars pinned to the screen now point at nothing. */
  const dismiss = useCallback(() => {
    // Writing a note on the mark (a textarea, or the InlineEditorBlock's
    // contenteditable) keeps the bar open through a page turn.
    const active = document.activeElement
    if (active instanceof HTMLTextAreaElement || (active instanceof HTMLElement && active.isContentEditable)) return
    setActiveMark(null)
    if (Date.now() >= holdUntilRef.current) setSelection(null)
  }, [])

  const closeActiveMark = useCallback(() => setActiveMark(null), [])

  return {
    colors: HIGHLIGHT_COLORS_BLOCK,
    colorKey,
    selection,
    activeMark,
    activeEntry: activeMark ? marks.find((entry) => entry.id === activeMark.id) ?? null : null,
    source: session?.source ?? null,
    openBook,
    bindView,
    highlight,
    updateMark,
    removeMark,
    clearSelection,
    holdSelection,
    closeActiveMark,
    dismiss,
  }
}
