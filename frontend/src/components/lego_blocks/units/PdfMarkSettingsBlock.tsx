import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Eraser, Highlighter, Pencil } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import SegmentedToggleBlock, { type SegmentedToggleOption } from '@/components/lego_blocks/units/ui/SegmentedToggleBlock'
import {
  PDF_MARK_PALETTE_BLOCK,
  PDF_NIB_LABELS_BLOCK,
  resolvePdfMarkColorBlock,
  type PdfMarkColorBlock,
  type PdfMarkStyleBlock,
  type PdfNibBlock,
  type PdfPenToolBlock,
} from '@/services/lego_blocks/units/pdfMarkStyleBlock'
import { cn } from '@/lib/utils'

const PEN_TOOL_OPTIONS: SegmentedToggleOption<PdfPenToolBlock>[] = [
  { value: 'pen', label: 'Draw', icon: Pencil },
  { value: 'highlighter', label: 'Highlight', icon: Highlighter },
  { value: 'eraser', label: 'Erase', icon: Eraser },
]

/** Ink is the pen's own colour: a near-black highlight hides the words. */
const HIGHLIGHT_COLOURS = PDF_MARK_PALETTE_BLOCK.filter((color) => color.key !== 'ink')

const NIB_PREVIEW_PX: Record<PdfNibBlock, number> = { fine: 1.5, medium: 3, bold: 6 }
const PANEL_WIDTH_PX = 272

/* Pen and highlighter settings.

   A panel rather than a `ContextMenuBlock`, because these are colours: a list
   of colour *names* makes you read a word and imagine the result, while six
   swatches let you point at the one you want. That is the one place in this
   toolbar where matching the menu primitive would cost more than it buys.

   Pen and highlighter share one panel because they share one palette and one
   question ("what does this mark look like"), and because two more toolbar
   buttons is what this toolbar least needs. */
export default function PdfMarkSettingsBlock({
  style,
  onChange,
  className,
}: {
  style: PdfMarkStyleBlock
  onChange: (next: PdfMarkStyleBlock) => void
  className?: string
}) {
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const suppressReopenRef = useRef(false)
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (!position) return
    const onPointerDownBlock = (event: MouseEvent) => {
      if (!(event.target instanceof Node)) { setPosition(null); return }
      if (!panelRef.current?.contains(event.target)) setPosition(null)
    }
    const onKeyDownBlock = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPosition(null)
    }
    window.addEventListener('pointerdown', onPointerDownBlock)
    window.addEventListener('keydown', onKeyDownBlock)
    return () => {
      window.removeEventListener('pointerdown', onPointerDownBlock)
      window.removeEventListener('keydown', onKeyDownBlock)
    }
  }, [position])

  const highlighting = style.penTool === 'highlighter'
  const activeColor = resolvePdfMarkColorBlock(
    highlighting ? style.highlightColorKey : style.penColorKey,
  )

  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        /* Chromeless, with a transparent border holding the box constant —
           see PdfToolbarMenuBlock. */
        variant="ghost"
        size="sm"
        className={cn(
          'w-8 border border-transparent px-0',
          '[&[aria-expanded=true]]:ring-0 [&[aria-expanded=true]]:ring-offset-0 [&[aria-expanded=true]]:outline-none',
          position && 'bg-muted text-foreground',
          className,
        )}
        title="Pen and highlighter"
        aria-haspopup="dialog"
        aria-expanded={position !== null}
        onPointerDown={() => { suppressReopenRef.current = position !== null }}
        onClick={() => {
          if (suppressReopenRef.current) {
            suppressReopenRef.current = false
            return
          }
          const rect = buttonRef.current?.getBoundingClientRect()
          if (!rect) return
          setPosition({ x: Math.max(8, Math.min(rect.left, window.innerWidth - PANEL_WIDTH_PX - 8)), y: rect.bottom + 6 })
        }}
      >
        {/* The active tool's own glyph over a bar of its colour — the
            font-colour pattern from every word processor. It answers "what
            will this draw" in one shape; an icon with a loose dot beside it
            read as two unrelated things. */}
        <span className="relative flex h-5 w-5 items-start justify-center">
          {style.penTool === 'eraser'
            ? <Eraser className="h-4 w-4" strokeWidth={1.75} />
            : style.penTool === 'highlighter'
              ? <Highlighter className="h-4 w-4" strokeWidth={1.75} />
              : <Pencil className="h-4 w-4" strokeWidth={1.75} />}
          <span
            aria-hidden="true"
            className="absolute inset-x-0.5 bottom-0 h-[3px] rounded-full ring-1 ring-inset ring-black/10 dark:ring-white/15"
            style={{ background: `rgb(${activeColor.rgb.join(' ')})` }}
          />
        </span>
      </Button>

      {position && createPortal(
        <div
          ref={panelRef}
          /* Same surface as ContextMenuBlock. `bg-popover` is not a token in
             this app's theme, so it resolved to nothing and the panel rendered
             transparent over the page. */
          className="fixed z-[90] rounded-xl border border-border/80 bg-background/95 p-3 shadow-lg backdrop-blur-xl"
          style={{ left: position.x, top: position.y, width: PANEL_WIDTH_PX }}
        >
          {/* What the Pencil does. There was no such control at first, on the
              reasoning that a stylus touching the page is unambiguous — it is
              not, and without this there was no way to highlight with the
              Pencil at all. */}
          <SegmentedToggleBlock<PdfPenToolBlock>
            value={style.penTool}
            onChange={(penTool) => onChange({ ...style, penTool })}
            options={PEN_TOOL_OPTIONS}
            ariaLabel="Apple Pencil tool"
            size="md"
            className="flex w-full [&>button]:flex-auto [&>button]:justify-center [&>button]:px-2"
          />

          {style.penTool !== 'eraser' && (
            <PdfSwatchRowBlock
              colors={highlighting ? HIGHLIGHT_COLOURS : PDF_MARK_PALETTE_BLOCK}
              selectedKey={highlighting ? style.highlightColorKey : style.penColorKey}
              onSelect={(key) => onChange(highlighting
                ? { ...style, highlightColorKey: key }
                : { ...style, penColorKey: key })}
            />
          )}

          {/* Widths drawn rather than named: the line is the answer. */}
          {style.penTool === 'pen' && (
            <div className="mt-3 grid grid-cols-3 gap-1" role="group" aria-label="Pen width">
              {(Object.keys(PDF_NIB_LABELS_BLOCK) as PdfNibBlock[]).map((nib) => (
                <button
                  key={nib}
                  type="button"
                  title={PDF_NIB_LABELS_BLOCK[nib]}
                  aria-label={PDF_NIB_LABELS_BLOCK[nib]}
                  aria-pressed={style.nib === nib}
                  onClick={() => onChange({ ...style, nib })}
                  className={cn(
                    'flex h-9 items-center justify-center rounded-lg transition-colors',
                    style.nib === nib ? 'bg-foreground/10 text-foreground' : 'text-muted-foreground hover:bg-muted',
                  )}
                >
                  <span className="w-9 rounded-full bg-current" style={{ height: NIB_PREVIEW_PX[nib] }} />
                </button>
              ))}
            </div>
          )}

          <p className="mt-3 text-[11px] leading-snug text-muted-foreground">
            {window.matchMedia?.('(pointer: coarse)').matches
              ? 'For the Apple Pencil. A finger scrolls and selects.'
              : 'For the Apple Pencil on an iPad. Here, select text to highlight it.'}
          </p>
        </div>,
        document.body,
      )}
    </>
  )
}

function PdfSwatchRowBlock({
  colors,
  selectedKey,
  onSelect,
}: {
  colors: readonly PdfMarkColorBlock[]
  selectedKey: string
  onSelect: (key: string) => void
}) {
  return (
    <div className="mt-3 flex items-center justify-between px-1">
      {colors.map((color) => (
        <button
          key={color.key}
          type="button"
          title={color.label}
          aria-label={color.label}
          aria-pressed={selectedKey === color.key}
          onClick={() => onSelect(color.key)}
          className={cn(
            'h-7 w-7 rounded-full ring-1 ring-inset ring-black/15 transition-transform',
            'hover:scale-110',
            /* Selection is an outer ring, not a checkmark: a tick on top of a
               swatch obscures the colour it is confirming. */
            selectedKey === color.key && 'ring-2 ring-offset-2 ring-offset-background ring-primary',
          )}
          style={{ background: `rgb(${color.rgb.join(' ')})` }}
        />
      ))}
    </div>
  )
}
