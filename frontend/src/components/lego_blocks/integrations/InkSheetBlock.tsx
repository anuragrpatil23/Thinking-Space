import { lazy, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Eraser, Hand, PenLine, Undo2 } from 'lucide-react'
import type { InkOverlayMode, InkStrokeDraft } from '@/components/lego_blocks/integrations/InkOverlayBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { INK_SHEET_WIDTH_BLOCK, inkFromSheetBlock, inkSheetHeightBlock, inkToSheetBlock, type InkSheetStrokeBlock } from '@/services/lego_blocks/units/inkSheetBlock'
import { cn } from '@/lib/utils'

// A ruled sheet to write on by hand: the Pencil on an iPad, the mouse on a Mac, a finger when the
// person turns that on. It grows as it fills. It draws `strokes` and reports the new list after
// each one; the owner keeps them (in a note: `joinInkFencedBlock`), as with any field.
//
// Not for writing on a PDF's page: the PDF reader does that by itself. This is for writing that
// belongs to something of the tab's own, such as one attempt at one question.

const InkOverlayBlock = lazy(() => import('@/components/lego_blocks/integrations/InkOverlayBlock'))

const PEN_WIDTH = 2.4
const LEAST_HEIGHT = 620
const NO_STROKES: readonly InkSheetStrokeBlock[] = []

/** This sheet was written on with a finger or not: an iPad's finger scrolls until the person says otherwise. */
const startsWithFinger = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true && window.innerWidth < 700

export function InkSheetBlock({ strokes = NO_STROKES, onChange, label = 'Writing sheet', className }: {
  strokes?: readonly InkSheetStrokeBlock[]
  /** Every stroke, after one was written, rubbed out or taken back. Left out, the sheet is only read. */
  onChange?: (strokes: InkSheetStrokeBlock[]) => void
  /** What it is, for a screen reader. */
  label?: string
  className?: string
}) {
  const { hostRef, isDark } = useDarkModeClassBlock<HTMLDivElement>()
  const [width, setWidth] = useState(0)
  const [mode, setMode] = useState<InkOverlayMode>('pen')
  const [finger, setFinger] = useState(startsWithFinger)
  const [ink, setInk] = useState('')
  const colour = useRef<HTMLSpanElement | null>(null)
  const writes = Boolean(onChange)
  const latest = useRef(strokes)
  latest.current = strokes

  useLayoutEffect(() => {
    const element = hostRef.current
    if (!element) return
    const measure = () => setWidth(Math.round(element.getBoundingClientRect().width))
    measure()
    const watcher = new ResizeObserver(measure)
    watcher.observe(element)
    return () => watcher.disconnect()
  }, [hostRef])

  // A canvas cannot take a class: the theme's ink is read off an element that has it.
  useLayoutEffect(() => { if (colour.current) setInk(getComputedStyle(colour.current).color) }, [isDark])

  const change = useCallback((next: InkSheetStrokeBlock[]) => {
    latest.current = next
    onChange?.(next)
  }, [onChange])
  const sheet = useMemo(() => ({ left: 0, top: 0, width, height: 0 }), [width])
  const drawn = useMemo(() => (width ? strokes.map(stroke => ({ stroke: inkFromSheetBlock(stroke, width, ink), blockRect: sheet })) : []), [strokes, width, ink, sheet])
  const hit = useCallback(() => ({ blockIndex: 0, blockRect: sheet }), [sheet])
  const by = width / INK_SHEET_WIDTH_BLOCK
  const height = Math.round(inkSheetHeightBlock(strokes, LEAST_HEIGHT, !writes) * by)

  return (
    <div className={className}>
      {writes && (
        <div className="mb-2 flex items-center gap-1">
          <IconButtonBlock icon={PenLine} label="Write" active={mode === 'pen'} onClick={() => setMode('pen')} />
          <IconButtonBlock icon={Eraser} label="Rub out" active={mode === 'eraser'} onClick={() => setMode('eraser')} />
          <IconButtonBlock icon={Undo2} label="Take back the last stroke" disabled={strokes.length === 0} onClick={() => change(latest.current.slice(0, -1))} />
          <IconButtonBlock icon={Hand} label={finger ? 'A finger writes. Tap to scroll with it' : 'A finger scrolls. Tap to write with it'} active={finger} onClick={() => setFinger(now => !now)} className="[@media(pointer:fine)]:hidden" />
        </div>
      )}
      <div
        ref={hostRef}
        role="img"
        aria-label={strokes.length === 0 ? `${label}, empty` : label}
        className={cn('relative w-full overflow-hidden rounded-md bg-sheet shadow-page', writes && 'select-none')}
        style={{ height: height || undefined, backgroundImage: 'linear-gradient(to bottom, transparent calc(100% - 1px), hsl(var(--border) / 0.7) 0)', backgroundSize: `100% ${Math.max(20, 44 * by)}px` }}
      >
        <span ref={colour} aria-hidden className="hidden text-tone-blue-strong" />
        {width > 0 && (
          <Suspense fallback={null}><InkOverlayBlock
            enabled={writes}
            penOnly={!finger}
            mode={mode}
            renderableStrokes={drawn}
            hitTestBlock={hit}
            penColor={ink}
            penWidth={PEN_WIDTH * by}
            eraserRadius={16}
            onStrokeCommit={(draft: InkStrokeDraft) => change([...latest.current, inkToSheetBlock(draft, width, PEN_WIDTH)])}
            onStrokesErase={ids => change(latest.current.filter(stroke => !ids.includes(stroke.id)))}
          /></Suspense>
        )}
      </div>
    </div>
  )
}
