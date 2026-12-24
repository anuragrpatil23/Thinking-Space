import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { cn } from '@/lib/utils'
import { useDocumentHeadingsBlock } from '@/components/lego_blocks/hooks/shared/useDocumentHeadingsBlock'
import { assignSectionOutlineLabelsBlock } from '@/services/lego_blocks/units/outlineCounterBlock'
import DocumentOutlinePanelBlock, {
  type DocumentOutlineRowBlock,
} from '@/components/lego_blocks/units/DocumentOutlinePanelBlock'

/** Latest-AI-session provenance for the open file (file-level — the pipeline
 *  has no line ranges). Colors mirror the explorer's telemetry dots. */
export interface MiniNavAiTouch {
  kind: 'created' | 'edited'
  topic: string
}

interface MarkdownMiniNavBlockProps {
  content: string
  container: HTMLDivElement | null
  className?: string
  useRenderedHeadings?: boolean
  renderRootSelector?: string
  aiTouch?: MiniNavAiTouch | null
}

const MAX_TICKS = 120
const MAX_PANEL_ROWS = 80
const IDLE_FADE_DELAY_MS = 1200

function tickWidthForLevel(level: number): number {
  if (level <= 1) return 14
  if (level === 2) return 9
  return 5
}

/** True while the document scrolls, and a little after. */
function useScrollPulse() {
  const [isScrolling, setIsScrolling] = useState(false)
  const scrollIdleTimerRef = useRef<number | null>(null)
  const onScroll = useCallback(() => {
    setIsScrolling(true)
    if (scrollIdleTimerRef.current !== null) window.clearTimeout(scrollIdleTimerRef.current)
    scrollIdleTimerRef.current = window.setTimeout(() => {
      scrollIdleTimerRef.current = null
      setIsScrolling(false)
    }, IDLE_FADE_DELAY_MS)
  }, [])

  useEffect(() => () => {
    if (scrollIdleTimerRef.current !== null) window.clearTimeout(scrollIdleTimerRef.current)
  }, [])

  return { isScrolling, onScroll }
}

/** Whether the pointer is at the rail. */
function useRailHover() {
  const [hovering, setHovering] = useState(false)
  const hoverLeaveTimerRef = useRef<number | null>(null)
  // Hover-intent: keep the panel open while the pointer crosses the gap
  // between the track and the panel.
  const enter = useCallback(() => {
    if (hoverLeaveTimerRef.current !== null) {
      window.clearTimeout(hoverLeaveTimerRef.current)
      hoverLeaveTimerRef.current = null
    }
    setHovering(true)
  }, [])
  const leave = useCallback(() => {
    if (hoverLeaveTimerRef.current !== null) window.clearTimeout(hoverLeaveTimerRef.current)
    hoverLeaveTimerRef.current = window.setTimeout(() => {
      hoverLeaveTimerRef.current = null
      setHovering(false)
    }, 250)
  }, [])
  useEffect(() => () => {
    if (hoverLeaveTimerRef.current !== null) window.clearTimeout(hoverLeaveTimerRef.current)
  }, [])

  return { hovering, enter, leave }
}

/** Dragging along the track scrolls with the pointer; a click goes there. */
function useTrackScrub(scrollToRatio: (ratio: number, behavior: ScrollBehavior) => void) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const dragMovedRef = useRef(false)
  const dragStartYRef = useRef(0)

  const ratioFromPointer = useCallback((clientY: number): number => {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect) return 0
    return Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(rect.height, 1)))
  }, [])

  const onPointerDown = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragMovedRef.current = false
    dragStartYRef.current = e.clientY
    setDragging(true)
  }, [])

  const onPointerMove = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    if (!dragMovedRef.current && Math.abs(e.clientY - dragStartYRef.current) < 3) return
    dragMovedRef.current = true
    scrollToRatio(ratioFromPointer(e.clientY), 'auto')
  }, [dragging, ratioFromPointer, scrollToRatio])

  const onPointerUp = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    setDragging(false)
    if (!dragMovedRef.current) {
      scrollToRatio(ratioFromPointer(e.clientY), 'smooth')
    }
  }, [dragging, ratioFromPointer, scrollToRatio])

  const onPointerCancel = useCallback(() => setDragging(false), [])

  return { dragging, trackProps: { ref: trackRef, onPointerDown, onPointerMove, onPointerUp, onPointerCancel } }
}

/**
 * Structure rail for long markdown documents. Deliberately NOT a scrollbar —
 * the native one stays; this is a quiet column of heading ticks beside it.
 * The tick for the section currently in view is highlighted; hovering opens a
 * solid outline panel (rows, not floating pills — always readable over any
 * content) with click-to-jump; the tick track itself is click/drag scrubbable.
 */
export default function MarkdownMiniNavBlock({
  content,
  container,
  className,
  useRenderedHeadings = true,
  renderRootSelector,
  aiTouch = null,
}: MarkdownMiniNavBlockProps) {
  const { isScrolling, onScroll } = useScrollPulse()
  const { hovering, enter, leave } = useRailHover()
  const { marks, activeIndex, isLong, scrollToRatio, scrollToHeading } = useDocumentHeadingsBlock({
    content, container, measured: useRenderedHeadings, rootSelector: renderRootSelector, onScroll,
  })
  const { dragging, trackProps } = useTrackScrub(scrollToRatio)

  const panelRows = useMemo<DocumentOutlineRowBlock[]>(() => {
    const shown = marks.slice(0, MAX_PANEL_ROWS)
    const { titleIndex, labels } = assignSectionOutlineLabelsBlock(shown.map((m) => m.level))
    return shown.map((mark, i) => ({
      key: `row-${i}-${mark.text}`,
      label: labels[i],
      text: mark.text,
      level: mark.level,
      isTitle: i === titleIndex,
      active: i === activeIndex,
      onSelect: i === titleIndex
        ? () => scrollToRatio(0, 'smooth')
        : () => scrollToHeading(mark.ratio),
    }))
  }, [activeIndex, marks, scrollToHeading, scrollToRatio])

  // Non-intrusive gating: no rail on short documents or docs without structure.
  if (!isLong || marks.length === 0) return null

  const peeking = hovering || dragging
  const engaged = peeking || isScrolling

  return (
    <div
      // Widen the hover trigger leftward with transparent padding so the panel
      // opens without pinpointing the thin tick track — the visual rail stays
      // pinned to the right edge (track is right-aligned inside), only the
      // hit-zone grows. The panel anchors to the track, so it's unaffected.
      className={cn('select-none pl-8', className)}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') enter() }}
      onPointerLeave={leave}
    >
      <div
        className={cn(
          'relative h-full transition-opacity duration-300',
          engaged ? 'opacity-100' : 'opacity-30',
        )}
      >
        {aiTouch && <AiTouchDot touch={aiTouch} />}

        {peeking && (
          <div className="ltm-popover absolute right-full top-0 mr-2 flex max-h-full flex-col overflow-hidden rounded-lg">
            {aiTouch && <AiTouchLine touch={aiTouch} />}
            <DocumentOutlinePanelBlock rows={panelRows} size="compact" />
          </div>
        )}

        <div
          {...trackProps}
          className="relative h-full w-4 touch-none"
          aria-hidden="true"
        >
          {marks.slice(0, MAX_TICKS).map((mark, i) => (
            <div
              key={`tick-${mark.level}-${i}`}
              className={cn(
                'pointer-events-none absolute right-0.5 rounded-full transition-colors duration-200',
                i === activeIndex
                  ? 'bg-primary/80'
                  : mark.level <= 1
                    ? 'bg-muted-foreground/50'
                    : mark.level === 2
                      ? 'bg-muted-foreground/35'
                      : 'bg-muted-foreground/25',
              )}
              style={{
                top: `${mark.ratio * 100}%`,
                height: 2,
                width: tickWidthForLevel(mark.level) + (i === activeIndex ? 2 : 0),
              }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

/** An AI session made or changed this file: a dot over the rail. */
function AiTouchDot({ touch }: { touch: MiniNavAiTouch }) {
  return (
    <div
      className={cn(
        'pointer-events-none absolute -top-3 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full',
        touch.kind === 'created' ? 'bg-success-vivid' : 'bg-warning-vivid',
      )}
      style={{
        boxShadow: touch.kind === 'created'
          ? '0 0 8px 1px rgba(16, 185, 129, 0.55)'
          : '0 0 8px 1px rgba(245, 158, 11, 0.55)',
      }}
      title={`AI ${touch.kind} this file — ${touch.topic}`}
    />
  )
}

/** The same in words, at the head of the open panel. */
function AiTouchLine({ touch }: { touch: MiniNavAiTouch }) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center gap-1.5 border-b border-border/60 px-2.5 py-1.5 text-micro font-medium',
        touch.kind === 'created' ? 'text-success' : 'text-warning',
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 shrink-0 rounded-full',
          touch.kind === 'created' ? 'bg-success-vivid' : 'bg-warning-vivid',
        )}
      />
      <span className="truncate">AI {touch.kind} · {touch.topic}</span>
    </div>
  )
}
