import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Highlighter } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'

/* What a text selection offers: highlight it, in one tap.

   Three colours, always in the same places, and the rest behind one tap
   (2026-12-13). The colour used last is the large one carrying the
   highlighter, so the everyday action needs no choosing. It used to be a
   highlight button above all five colours, which said one colour twice and
   made a column tall enough to cover the margin.

   **Vertical, at the edge of the reading area, on purpose.** iOS and macOS put their own
   horizontal menu (Copy / Look Up / Translate) above or below a selection, and
   that menu is worth having — it is how a reader looks up a word. A horizontal
   bar of ours competes with it for the same strip of screen whichever side it
   picks. A column against the edge of the reading area never does. */

export interface ReadingMarkColorChoiceBlock {
  key: string
  label: string
  rgb: readonly [number, number, number]
}

const SHOWN_COLOURS = 3
/* How long "More colours" keeps the captured selection while one is picked. */
const MORE_COLOURS_HOLD_MS = 8000

/** The colours on the bar before "More": the first three, and the one used
 *  last takes the third place when it is not among them. */
export function shownHighlightColorsBlock<T extends { key: string }>(colors: readonly T[], currentKey: string): T[] {
  const first = colors.slice(0, SHOWN_COLOURS)
  const current = colors.find((color) => color.key === currentKey)
  if (!current || first.includes(current)) return first
  return [...first.slice(0, SHOWN_COLOURS - 1), current]
}

function isCoarsePointerBlock(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true
}

export default function ReadingMarkSelectionBarBlock({
  rect,
  boundsTop,
  boundsRight,
  colors,
  colorKey,
  onHighlight,
  onCopy,
  onInteract,
}: {
  /** Selection bounds in client coordinates. */
  rect: DOMRect
  /** Top of the reading area, in client coordinates. */
  boundsTop: number
  /** Right edge of the reading area, in client coordinates. Defaults to the window's. */
  boundsRight?: number
  colors: readonly ReadingMarkColorChoiceBlock[]
  /** The colour the highlight button uses. */
  colorKey: string
  onHighlight: (colorKey: string) => void
  onCopy: () => void
  /** A touch has landed on the bar. On iOS it is about to collapse the live
   *  selection; the owner must keep its captured copy until the click, or
   *  for `holdMs` when given (0: let go now). */
  onInteract?: (holdMs?: number) => void
}) {
  const coarse = isCoarsePointerBlock()
  const target = coarse ? 44 : 32
  const width = target + 8
  const dot = coarse ? 26 : 18
  const current = colors.find((color) => color.key === colorKey) ?? colors[0]
  const [expanded, setExpanded] = useState(false)
  const first = shownHighlightColorsBlock(colors, current.key)
  /* Opening adds below: the colours already on screen stay under the finger. */
  const shown = expanded ? [...first, ...colors.filter((color) => !first.includes(color))] : first
  /* Colours, "More" and Copy, plus the bar's padding, rule and border. */
  const heightOf = (rows: number) => target * rows + 8 + 9 + 2
  const closedHeight = heightOf(first.length + (first.length < colors.length ? 1 : 0) + 1)
  const height = expanded ? heightOf(colors.length + 1) : closedHeight

  /* A tap anywhere else is the reader moving on: let go of the selection
     rather than leave the bar up until the long hold runs out. */
  const rootRef = useRef<HTMLDivElement | null>(null)
  const onInteractRef = useRef(onInteract)
  onInteractRef.current = onInteract
  useEffect(() => {
    if (!expanded) return
    const onPointerDownBlock = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onInteractRef.current?.(0)
    }
    document.addEventListener('pointerdown', onPointerDownBlock, true)
    return () => document.removeEventListener('pointerdown', onPointerDownBlock, true)
  }, [expanded])

  /* Level with the selection, kept inside the reading area. */
  const top = Math.max(
    boundsTop + 8,
    Math.min(rect.top + rect.height / 2 - closedHeight / 2, window.innerHeight - height - 8),
  )
  /* Always against the right edge of the reading area, never beside the
     selection itself. Beside a short selection is the middle of a paragraph:
     the bar covered the words around the one selected and sat on top of the
     system menu it was made vertical to avoid. The edge is the page margin,
     and on an iPad it is where a thumb already is. */
  const left = Math.min(boundsRight ?? window.innerWidth, window.innerWidth) - width - 8

  return createPortal(
    <div
      ref={rootRef}
      role="toolbar"
      aria-label="Selection"
      aria-orientation="vertical"
      className="ltm-popover fixed z-[95] flex flex-col items-center rounded-full py-1"
      style={{ top, left, width }}
      /* Keep the selection alive where that is possible (a mouse), and tell
         the owner where it is not (iOS collapses it on touch regardless). */
      onPointerDown={(event) => {
        event.preventDefault()
        onInteract?.()
      }}
      onTouchStart={() => onInteract?.()}
    >
      {shown.map((color) => (
        <button
          key={color.key}
          type="button"
          title={`Highlight ${color.label.toLowerCase()}`}
          aria-label={`Highlight ${color.label.toLowerCase()}`}
          onClick={() => onHighlight(color.key)}
          className="group flex shrink-0 items-center justify-center rounded-full"
          style={{ width: target, height: target }}
        >
          <span
            className="flex items-center justify-center rounded-full ring-1 ring-inset ring-black/10 transition-transform group-hover:scale-105 group-active:scale-95"
            style={{
              width: color.key === current.key ? target - 6 : dot,
              height: color.key === current.key ? target - 6 : dot,
              background: `rgb(${color.rgb.join(' ')})`,
            }}
          >
            {color.key === current.key && (
              <Highlighter className="h-4 w-4 text-black/80" strokeWidth={2} />
            )}
          </span>
        </button>
      ))}

      {shown.length < colors.length && (
        <button
          type="button"
          title="More colours"
          aria-label="More colours"
          aria-expanded={false}
          onClick={() => {
            setExpanded(true)
            /* Choosing takes a second tap, and on iOS the first one has
               already collapsed the live selection. */
            onInteract?.(MORE_COLOURS_HOLD_MS)
          }}
          className="flex shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          style={{ width: target, height: target }}
        >
          <APP_ICONS.more className="h-4 w-4" strokeWidth={1.75} />
        </button>
      )}

      <div className="my-1 h-px w-5 shrink-0 bg-border/70" />

      <button
        type="button"
        title="Copy"
        aria-label="Copy"
        onClick={onCopy}
        className="flex shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        style={{ width: target, height: target }}
      >
        <APP_ICONS.copy className="h-4 w-4" strokeWidth={1.75} />
      </button>
    </div>,
    document.body,
  )
}
