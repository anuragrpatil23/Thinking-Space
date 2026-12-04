import { createPortal } from 'react-dom'
import { Copy, Highlighter } from 'lucide-react'

/* What a text selection offers: highlight it, in one tap.

   The bar this replaced was a row of five 24px colour dots and nothing else,
   so the main action — highlight this — was split across five small targets
   and could not be done without first choosing a colour. Here the highlight
   button is the control, it uses the colour used last, and the dots are the
   way to pick a different one.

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
   *  selection; the owner must keep its captured copy until the click. */
  onInteract?: () => void
}) {
  const coarse = isCoarsePointerBlock()
  const target = coarse ? 44 : 32
  const width = target + 8
  const height = target * (colors.length + 2) + 8 + 18
  const current = colors.find((color) => color.key === colorKey) ?? colors[0]

  /* Level with the selection, kept inside the reading area. */
  const top = Math.max(
    boundsTop + 8,
    Math.min(rect.top + rect.height / 2 - height / 2, window.innerHeight - height - 8),
  )
  /* Always against the right edge of the reading area, never beside the
     selection itself. Beside a short selection is the middle of a paragraph:
     the bar covered the words around the one selected and sat on top of the
     system menu it was made vertical to avoid. The edge is the page margin,
     and on an iPad it is where a thumb already is. */
  const left = Math.min(boundsRight ?? window.innerWidth, window.innerWidth) - width - 8

  return createPortal(
    <div
      role="toolbar"
      aria-label="Selection"
      aria-orientation="vertical"
      className="fixed z-[95] flex flex-col items-center rounded-full border border-border/80 bg-background/95 py-1 shadow-lg backdrop-blur-xl"
      style={{ top, left, width }}
      /* Keep the selection alive where that is possible (a mouse), and tell
         the owner where it is not (iOS collapses it on touch regardless). */
      onPointerDown={(event) => {
        event.preventDefault()
        onInteract?.()
      }}
      onTouchStart={() => onInteract?.()}
    >
      <button
        type="button"
        title="Highlight"
        aria-label="Highlight"
        onClick={() => onHighlight(current.key)}
        className="group flex shrink-0 items-center justify-center rounded-full"
        style={{ width: target, height: target }}
      >
        <span
          className="flex items-center justify-center rounded-full ring-1 ring-inset ring-black/10 transition-transform group-hover:scale-105 group-active:scale-95"
          style={{
            width: target - 8,
            height: target - 8,
            background: `rgb(${current.rgb.join(' ')})`,
          }}
        >
          <Highlighter className="h-[18px] w-[18px] text-black/80" strokeWidth={2} />
        </span>
      </button>

      <div className="my-1 h-px w-5 shrink-0 bg-border/70" />

      {colors.map((color) => (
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
            className="block rounded-full ring-1 ring-inset ring-black/15 transition-transform group-hover:scale-110 group-active:scale-95"
            style={{
              width: coarse ? 24 : 18,
              height: coarse ? 24 : 18,
              background: `rgb(${color.rgb.join(' ')})`,
              boxShadow: color.key === current.key ? '0 0 0 2px var(--background), 0 0 0 3.5px currentColor' : undefined,
            }}
          />
        </button>
      ))}

      <div className="my-1 h-px w-5 shrink-0 bg-border/70" />

      <button
        type="button"
        title="Copy"
        aria-label="Copy"
        onClick={onCopy}
        className="flex shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        style={{ width: target, height: target }}
      >
        <Copy className="h-4 w-4" strokeWidth={1.75} />
      </button>
    </div>,
    document.body,
  )
}
