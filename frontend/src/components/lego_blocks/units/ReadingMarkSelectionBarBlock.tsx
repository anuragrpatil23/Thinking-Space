import { createPortal } from 'react-dom'
import { Copy, Highlighter } from 'lucide-react'

/* What a text selection offers: highlight it, in one tap.

   The bar this replaced was a row of five 24px colour dots and nothing else,
   so the main action — highlight this — was split across five small targets
   and could not be done without first choosing a colour. Here the highlight
   button is the control, it uses the colour used last, and the dots are the
   way to pick a different one.

   On a touch screen the bar sits *below* the selection. iOS puts its own
   Copy / Look Up / Translate menu above it, and two bars in the same place is
   most of what made highlighting on an iPad miserable. */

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
  colors,
  colorKey,
  onHighlight,
  onCopy,
}: {
  /** Selection bounds in client coordinates. */
  rect: DOMRect
  /** Top of the reading area, in client coordinates. */
  boundsTop: number
  colors: readonly ReadingMarkColorChoiceBlock[]
  /** The colour the highlight button uses. */
  colorKey: string
  onHighlight: (colorKey: string) => void
  onCopy: () => void
}) {
  const coarse = isCoarsePointerBlock()
  const target = coarse ? 44 : 30
  const height = target + 8
  const width = target * (colors.length + 1) + (coarse ? 126 : 104)
  const current = colors.find((color) => color.key === colorKey) ?? colors[0]

  /* Below on touch (clear of the selection handle and the system menu), above
     with a mouse — and whichever of the two has room. */
  const above = rect.top - height - 10
  const below = rect.bottom + (coarse ? 30 : 10)
  const fitsBelow = below + height < window.innerHeight - 8
  const fitsAbove = above > boundsTop + 8
  const top = coarse
    ? (fitsBelow ? below : Math.max(boundsTop + 8, above))
    : (fitsAbove ? above : below)
  const left = Math.max(8, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 8))

  return createPortal(
    <div
      role="toolbar"
      aria-label="Selection"
      className="fixed z-[95] flex items-center rounded-full border border-border/80 bg-background/95 px-1 shadow-lg backdrop-blur-xl"
      style={{ top, left, height }}
      /* Keep the selection alive: a pointerdown that reaches the document
         collapses it, and then there is nothing left to highlight. */
      onPointerDown={(event) => event.preventDefault()}
    >
      <button
        type="button"
        onClick={() => onHighlight(current.key)}
        className="flex items-center gap-2 rounded-full pl-3 pr-3.5 text-sm font-medium text-foreground transition-colors hover:bg-muted active:bg-muted"
        style={{ height: target }}
      >
        <span
          className="flex h-6 w-6 items-center justify-center rounded-full ring-1 ring-inset ring-black/10"
          style={{ background: `rgb(${current.rgb.join(' ')} / 0.55)` }}
        >
          <Highlighter className="h-3.5 w-3.5 text-black/75" strokeWidth={2} />
        </span>
        Highlight
      </button>

      <div className="mx-0.5 h-5 w-px shrink-0 bg-border/70" />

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
              width: coarse ? 26 : 20,
              height: coarse ? 26 : 20,
              background: `rgb(${color.rgb.join(' ')})`,
              boxShadow: color.key === current.key ? '0 0 0 2px var(--background), 0 0 0 3.5px currentColor' : undefined,
            }}
          />
        </button>
      ))}

      <div className="mx-0.5 h-5 w-px shrink-0 bg-border/70" />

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
