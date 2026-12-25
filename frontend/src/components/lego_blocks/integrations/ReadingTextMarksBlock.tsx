import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useTextSelectionBlock } from '@/components/lego_blocks/hooks/units/useTextSelectionBlock'
import { noteTextNodesBlock, touchesNoteTextBlock } from '@/components/lego_blocks/units/noteTextBlock'
import ReadingMarkSelectionBarBlock from '@/components/lego_blocks/units/ReadingMarkSelectionBarBlock'
import ReadingMarkActionBarBlock from '@/components/lego_blocks/units/ReadingMarkActionBarBlock'
import { peekReadingJumpOrch, takeReadingJumpOrch } from '@/services/orchestrators/readingLibraryOrch'
import { useShownHighlightsBlock } from '@/components/lego_blocks/hooks/shared/useShownHighlightsBlock'
import { useMakeReadingThoughtBlock } from '@/components/lego_blocks/hooks/shared/useMakeReadingThoughtBlock'
import {
  READING_HIGHLIGHT_COLORS_BLOCK,
  useReadingMarkColorBlock,
} from '@/components/lego_blocks/hooks/shared/useReadingMarkColorBlock'
import {
  locateReadingQuoteOrch,
  mintReadingMarkIdOrch,
  openReadingMarksOrch,
  readingQuoteContextOrch,
  type LiveReadingMarkBlock,
  type ReadingMarkSourceBlock,
  type ReadingMarksSessionOrch,
} from '@/services/orchestrators/readingMarksOrch'

/* Highlights on reflowing text: a markdown note, a feed article.

   The same store, bars and gestures as the PDF reader; what differs is where a
   mark lives. Here it is anchored by its words (docs/contracts/HIGHLIGHTS.md)
   and painted with the CSS Custom Highlight API — ranges registered with the
   browser, no element added to the page. That matters twice over: React owns
   this DOM and would fight any <mark> put into it, and the file on disk is
   never touched (the Editor contract's byte-identical rule), because nothing
   about a highlight is written into the document.

   Marks are re-anchored whenever the rendered text changes. One that can no
   longer be found is simply not painted; it stays in the store. */

const BLOCK_SELECTOR_BLOCK = 'p,li,h1,h2,h3,h4,h5,h6,blockquote,pre,td,th,dt,dd,figcaption'
const EMPTY_LIVE_BLOCK: readonly LiveReadingMarkBlock[] = []

interface TextIndexBlock {
  text: string
  chunks: { node: Text; start: number }[]
}

/* The container's text as one string, with a newline between blocks so a
   quote that runs across two paragraphs reads as two lines rather than as
   words jammed together. */
function buildTextIndexBlock(container: HTMLElement): TextIndexBlock {
  const chunks: TextIndexBlock['chunks'] = []
  let text = ''
  let previousBlock: Element | null = null
  for (const node of noteTextNodesBlock(container)) {
    const value = node.data
    const block = node.parentElement?.closest(BLOCK_SELECTOR_BLOCK) ?? null
    if (chunks.length > 0 && block !== previousBlock) text += '\n'
    previousBlock = block
    chunks.push({ node, start: text.length })
    text += value
  }
  return { text, chunks }
}

function offsetsOfRangeBlock(index: TextIndexBlock, range: Range): { start: number; end: number } | null {
  let start = -1
  let end = -1
  for (const chunk of index.chunks) {
    if (!range.intersectsNode(chunk.node)) continue
    const from = chunk.node === range.startContainer ? range.startOffset : 0
    const to = chunk.node === range.endContainer ? range.endOffset : chunk.node.length
    if (to <= from) continue
    if (start === -1) start = chunk.start + from
    end = chunk.start + to
  }
  return start !== -1 && end > start ? { start, end } : null
}

function rangeOfOffsetsBlock(index: TextIndexBlock, start: number, end: number): Range | null {
  let first: { node: Text; offset: number } | null = null
  let last: { node: Text; offset: number } | null = null
  for (const chunk of index.chunks) {
    const chunkEnd = chunk.start + chunk.node.length
    if (!first && start < chunkEnd) first = { node: chunk.node, offset: Math.max(0, start - chunk.start) }
    if (end > chunk.start) last = { node: chunk.node, offset: Math.min(chunk.node.length, end - chunk.start) }
  }
  if (!first || !last) return null
  const range = first.node.ownerDocument.createRange()
  try {
    range.setStart(first.node, first.offset)
    range.setEnd(last.node, last.offset)
  } catch {
    return null
  }
  return range
}

/* "Open at this mark", or at these words: brought into view once they are
   there, and asked for until then. */
function bringAskedIntoViewBlock(path: string, index: TextIndexBlock, painted: ReadonlyMap<string, Range>): void {
  const jump = peekReadingJumpOrch(path)
  const words = jump?.quote && !jump.markId ? locateReadingQuoteOrch(index.text, { quote: jump.quote }) : null
  const target = jump?.markId ? painted.get(jump.markId) : words && rangeOfOffsetsBlock(index, words.start, words.end)
  if (!target) return
  takeReadingJumpOrch(path)
  target.startContainer.parentElement?.scrollIntoView({ block: 'center' })
}

export default function ReadingTextMarksBlock({ containerRef, source, contentKey }: {
  /** The element whose text is being read. */
  containerRef: React.RefObject<HTMLElement | null>
  source: ReadingMarkSourceBlock
  /** Changes when the rendered text does. */
  contentKey: string
}) {
  const instance = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [session, setSession] = useState<ReadingMarksSessionOrch | null>(null)
  const { colorKey, rememberColor } = useReadingMarkColorBlock()
  const [activeMark, setActiveMark] = useState<{ id: string; x: number; y: number } | null>(null)
  const closeActiveMarkBlock = useCallback(() => setActiveMark(null), [])
  const thought = useMakeReadingThoughtBlock()
  /* The painted ranges, for telling which mark a tap landed on. */
  const paintedRef = useRef<Map<string, Range>>(new Map())
  const sourceRef = useRef(source)
  sourceRef.current = source

  useEffect(() => {
    const opened = openReadingMarksOrch(sourceRef.current)
    setSession(opened)
    return () => {
      opened.close()
      setSession((current) => (current === opened ? null : current))
    }
  }, [source.id])

  const subscribe = useCallback((listener: () => void) =>
    session ? session.subscribe(listener) : () => {}, [session])
  const marks = useSyncExternalStore(subscribe, () => session?.getLive() ?? EMPTY_LIVE_BLOCK)

  const { rect: selectionRect, text: selectionText, range: selectionRange, clearSelection, holdSelection } =
    useTextSelectionBlock({ containerRef, enabled: session !== null })

  const putHighlight = useShownHighlightsBlock()
  const highlightName = useCallback((key: string) => `tsmark-${instance}-${key}`, [instance])

  /* Paint. Runs when the marks change and whenever the rendered text does —
     including the re-renders React makes on its own, which is what the
     observer is for. */
  useEffect(() => {
    const container = containerRef.current
    if (!container || typeof Highlight === 'undefined') return

    let frame: number | null = null
    const paintBlock = () => {
      frame = null
      const index = buildTextIndexBlock(container)
      const byColor = new Map<string, Range[]>()
      const painted = new Map<string, Range>()
      for (const { id, mark } of marks) {
        if (mark.kind !== 'text') continue
        const found = locateReadingQuoteOrch(index.text, {
          quote: mark.quote, pre: mark.pre, post: mark.post, start: mark.loc.start, end: mark.loc.end,
        })
        const range = found ? rangeOfOffsetsBlock(index, found.start, found.end) : null
        if (!range) continue
        const key = READING_HIGHLIGHT_COLORS_BLOCK.some((color) => color.key === mark.color)
          ? mark.color
          : READING_HIGHLIGHT_COLORS_BLOCK[0].key
        const list = byColor.get(key)
        if (list) list.push(range)
        else byColor.set(key, [range])
        painted.set(id, range)
      }
      paintedRef.current = painted
      bringAskedIntoViewBlock(sourceRef.current.path, index, painted)
      for (const color of READING_HIGHLIGHT_COLORS_BLOCK) {
        const ranges = byColor.get(color.key)
        putHighlight(highlightName(color.key), ranges ? new Highlight(...ranges) : null)
      }
    }
    const scheduleBlock = () => {
      if (frame === null) frame = requestAnimationFrame(paintBlock)
    }

    paintBlock()
    const observer = new MutationObserver((changes) => { if (touchesNoteTextBlock(changes)) scheduleBlock() })
    observer.observe(container, { childList: true, subtree: true, characterData: true })
    return () => {
      observer.disconnect()
      if (frame !== null) cancelAnimationFrame(frame)
      for (const color of READING_HIGHLIGHT_COLORS_BLOCK) putHighlight(highlightName(color.key), null)
      paintedRef.current = new Map()
    }
  }, [containerRef, contentKey, highlightName, marks, putHighlight])

  /* A tap on painted words opens that mark's bar. */
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const handleClickBlock = (event: MouseEvent) => {
      const selection = window.getSelection()
      if (selection && !selection.isCollapsed) return
      let hit: string | null = null
      let smallest = Infinity
      for (const [id, range] of paintedRef.current) {
        let area = 0
        let inside = false
        for (const rect of Array.from(range.getClientRects())) {
          area += rect.width * rect.height
          if (event.clientX >= rect.left && event.clientX <= rect.right
            && event.clientY >= rect.top - 2 && event.clientY <= rect.bottom + 2) inside = true
        }
        /* Among overlapping marks the smaller one, so it stays reachable. */
        if (inside && area < smallest) {
          smallest = area
          hit = id
        }
      }
      if (!hit) return
      /* The view has taps of its own (links, edit-on-tap); this one is taken. */
      event.preventDefault()
      event.stopPropagation()
      setActiveMark({ id: hit, x: event.clientX, y: event.clientY })
    }
    container.addEventListener('click', handleClickBlock, true)
    return () => container.removeEventListener('click', handleClickBlock, true)
  }, [containerRef])

  const highlightBlock = useCallback((key: string) => {
    const container = containerRef.current
    if (!container || !session || !selectionRange) return
    const index = buildTextIndexBlock(container)
    const offsets = offsetsOfRangeBlock(index, selectionRange)
    if (!offsets) return
    const quote = index.text.slice(offsets.start, offsets.end)
    if (!quote.trim()) return
    const now = Date.now()
    session.put(mintReadingMarkIdOrch(now), {
      kind: 'text',
      style: 'highlight',
      at: now,
      upd: now,
      quote,
      ...readingQuoteContextOrch(index.text, offsets.start, offsets.end),
      loc: { start: offsets.start, end: offsets.end },
      pos: index.text.length > 0 ? Number((offsets.start / index.text.length).toFixed(5)) : 0,
      color: key,
      origin: 'app',
      del: 0,
    })
    rememberColor(key)
    clearSelection()
  }, [clearSelection, containerRef, rememberColor, selectionRange, session])

  const styleText = useMemo(() => READING_HIGHLIGHT_COLORS_BLOCK.map((color) =>
    `::highlight(${highlightName(color.key)}){background-color:rgb(${color.rgb.join(' ')} / 0.38);}`).join(''),
  [highlightName])

  const activeEntry = activeMark ? marks.find((entry) => entry.id === activeMark.id) ?? null : null
  const boundsTop = containerRef.current?.closest('[data-reading-bounds]')?.getBoundingClientRect().top ?? 0

  return (
    <>
      <style>{styleText}</style>
      {selectionRect && session && (
        <ReadingMarkSelectionBarBlock
          rect={selectionRect}
          boundsTop={boundsTop}
          boundsRight={containerRef.current?.getBoundingClientRect().right !== undefined
            ? Math.min(window.innerWidth, (containerRef.current?.getBoundingClientRect().right ?? window.innerWidth) + 64)
            : undefined}
          colors={READING_HIGHLIGHT_COLORS_BLOCK}
          colorKey={colorKey}
          onHighlight={highlightBlock}
          onInteract={holdSelection}
          onCopy={() => {
            void navigator.clipboard?.writeText(selectionText)
            clearSelection()
          }}
        />
      )}
      {activeMark && activeEntry && session && (
        <ReadingMarkActionBarBlock
          key={activeMark.id}
          anchor={activeMark}
          boundsTop={boundsTop}
          colors={READING_HIGHLIGHT_COLORS_BLOCK}
          colorKey={activeEntry.mark.color}
          quote={activeEntry.mark.quote}
          note={activeEntry.mark.note ?? ''}
          onColor={(key) => session.put(activeMark.id, { ...activeEntry.mark, color: key })}
          onNoteChange={(note) => {
            const current = session.get(activeMark.id)
            if (current && current.del === 0) session.put(activeMark.id, { ...current, note })
          }}
          onCopy={() => { void navigator.clipboard?.writeText(activeEntry.mark.quote) }}
          onMakeThought={() => void thought.makeThought(source, activeMark.id, activeEntry.mark)}
          onDelete={() => {
            session.remove(activeMark.id)
            setActiveMark(null)
          }}
          onClose={closeActiveMarkBlock}
        />
      )}
    </>
  )
}
