import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Eraser, Highlighter, Pencil, type LucideIcon } from 'lucide-react'
import {
  PDF_MARK_PALETTE_BLOCK,
  PDF_NIB_LABELS_BLOCK,
  resolvePdfMarkColorBlock,
  type PdfMarkStyleBlock,
  type PdfNibBlock,
  type PdfPenToolBlock,
} from '@/services/lego_blocks/units/pdfMarkStyleBlock'
import { cn } from '@/lib/utils'

/** Ink is the pen's own colour: a near-black highlight hides the words. */
const HIGHLIGHT_COLOURS = PDF_MARK_PALETTE_BLOCK.filter((color) => color.key !== 'ink')
const NIB_DOT_PX: Record<PdfNibBlock, number> = { fine: 4, medium: 6.5, bold: 9.5 }
const NIBS: readonly PdfNibBlock[] = ['fine', 'medium', 'bold']

const TOOLS: readonly { value: PdfPenToolBlock; label: string; icon: LucideIcon }[] = [
  { value: 'pen', label: 'Draw', icon: Pencil },
  { value: 'highlighter', label: 'Highlight', icon: Highlighter },
  { value: 'eraser', label: 'Erase', icon: Eraser },
]

const rgbOf = (key: string) => `rgb(${resolvePdfMarkColorBlock(key).rgb.join(' ')})`

/* What the Apple Pencil does, in the reader's toolbar (PDF and EPUB).

   The tools sit in the toolbar itself rather than in a panel, because the
   thing a reader does most is switch between drawing and highlighting, and
   that should be one tap (2026-12-16; the panel took two and a hunt). Each
   tool carries its own colour as a short bar under its glyph, so both colours
   are visible at once. The dot after them is the chosen tool's colour; it, or
   a second tap on the chosen tool, opens a slim capsule of colours (and, for
   the pen, widths). Choosing closes it: a colour is picked, not browsed.

   Kept quiet on purpose: no labels, no fills but the one chosen tool's soft
   ground, hairline rings. The page is what the reader is looking at. */
export default function PdfMarkSettingsBlock({
  style,
  onChange,
  className,
}: {
  style: PdfMarkStyleBlock
  onChange: (next: PdfMarkStyleBlock) => void
  className?: string
}) {
  const dotRef = useRef<HTMLButtonElement | null>(null)
  const capsuleRef = useRef<HTMLDivElement | null>(null)
  const [open, setOpen] = useState<{ x: number; y: number } | null>(null)

  const tool = style.penTool
  const highlighting = tool === 'highlighter'
  const erasing = tool === 'eraser'
  const activeKey = highlighting ? style.highlightColorKey : style.penColorKey

  useEffect(() => {
    if (!open) return
    const onPointerDownBlock = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null
      if (target && (capsuleRef.current?.contains(target) || dotRef.current?.contains(target))) return
      setOpen(null)
    }
    const onKeyDownBlock = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(null)
    }
    const onResizeBlock = () => setOpen(null)
    window.addEventListener('pointerdown', onPointerDownBlock, true)
    window.addEventListener('keydown', onKeyDownBlock)
    window.addEventListener('resize', onResizeBlock)
    return () => {
      window.removeEventListener('pointerdown', onPointerDownBlock, true)
      window.removeEventListener('keydown', onKeyDownBlock)
      window.removeEventListener('resize', onResizeBlock)
    }
  }, [open])

  /* Centred under the dot, kept on screen. The capsule's width is known from
     what it holds, so it is placed without measuring after render. */
  const openCapsuleBlock = () => {
    if (erasing) return
    if (open) { setOpen(null); return }
    const rect = dotRef.current?.getBoundingClientRect()
    if (!rect) return
    const count = (highlighting ? HIGHLIGHT_COLOURS.length : PDF_MARK_PALETTE_BLOCK.length) + (highlighting ? 0 : NIBS.length)
    const width = count * 34 + (highlighting ? 0 : 17) + 12
    const x = Math.max(8, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 8))
    setOpen({ x, y: rect.bottom + 8 })
  }

  const chooseToolBlock = (next: PdfPenToolBlock) => {
    if (next === tool) { openCapsuleBlock(); return }
    setOpen(null)
    onChange({ ...style, penTool: next })
  }

  return (
    <div className={cn('flex items-center gap-0.5', className)} role="group" aria-label="Apple Pencil">
      {TOOLS.map(({ value, label, icon: Icon }) => {
        const chosen = tool === value
        const bar = value === 'pen' ? style.penColorKey : value === 'highlighter' ? style.highlightColorKey : null
        return (
          <button
            key={value}
            type="button"
            title={`Apple Pencil: ${label.toLowerCase()}`}
            aria-label={label}
            aria-pressed={chosen}
            onClick={() => chooseToolBlock(value)}
            className={cn(
              'relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-150',
              chosen ? 'bg-foreground/[0.07] text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="-mt-0.5 h-[17px] w-[17px]" strokeWidth={1.6} />
            {bar && (
              <span
                aria-hidden="true"
                className={cn('absolute bottom-[5px] h-[2.5px] w-3 rounded-full transition-opacity', !chosen && 'opacity-60')}
                style={{ background: rgbOf(bar) }}
              />
            )}
          </button>
        )
      })}

      <button
        ref={dotRef}
        type="button"
        title={erasing ? undefined : highlighting ? 'Highlight colour' : 'Pen colour and width'}
        aria-label={highlighting ? 'Highlight colour' : 'Pen colour and width'}
        aria-haspopup="dialog"
        aria-expanded={open !== null}
        disabled={erasing}
        onClick={openCapsuleBlock}
        className={cn(
          'flex h-8 w-7 shrink-0 items-center justify-center rounded-full transition-opacity duration-150',
          erasing && 'pointer-events-none opacity-25',
        )}
      >
        <span
          className="h-[15px] w-[15px] rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.14)] ring-[1.5px] ring-background outline outline-1 outline-offset-[1.5px] outline-foreground/15 transition-colors duration-150"
          style={{ background: rgbOf(activeKey) }}
        />
      </button>

      {open && createPortal(
        <div
          ref={capsuleRef}
          role="dialog"
          aria-label={highlighting ? 'Highlight colour' : 'Pen colour and width'}
          className="fixed z-[90] flex items-center rounded-full border border-border/60 bg-background/85 px-1.5 py-1 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.3)] backdrop-blur-xl animate-in fade-in-0 zoom-in-95 duration-150 dark:bg-[#2a2a2d]/85"
          style={{ left: open.x, top: open.y }}
        >
          {(highlighting ? HIGHLIGHT_COLOURS : PDF_MARK_PALETTE_BLOCK).map((color) => {
            const chosen = color.key === activeKey
            return (
              <button
                key={color.key}
                type="button"
                title={color.label}
                aria-label={color.label}
                aria-pressed={chosen}
                onClick={() => {
                  onChange(highlighting ? { ...style, highlightColorKey: color.key } : { ...style, penColorKey: color.key })
                  setOpen(null)
                }}
                className="flex h-[34px] w-[34px] items-center justify-center rounded-full"
              >
                {/* The chosen colour is ringed in itself, past a gap of paper:
                    a tick or a blue ring on top would fight the colour. */}
                <span
                  className={cn(
                    'h-[20px] w-[20px] rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)] transition-transform duration-150',
                    chosen ? 'scale-100 ring-[1.5px] ring-offset-2 ring-offset-background' : 'scale-90 hover:scale-100',
                  )}
                  style={{ background: rgbOf(color.key), '--tw-ring-color': rgbOf(color.key) } as CSSProperties}
                />
              </button>
            )
          })}

          {!highlighting && (
            <>
              <span aria-hidden="true" className="mx-2 h-4 w-px bg-border/80" />
              {NIBS.map((nib) => {
                const chosen = style.nib === nib
                return (
                  <button
                    key={nib}
                    type="button"
                    title={PDF_NIB_LABELS_BLOCK[nib]}
                    aria-label={`${PDF_NIB_LABELS_BLOCK[nib]} pen`}
                    aria-pressed={chosen}
                    onClick={() => {
                      onChange({ ...style, nib })
                      setOpen(null)
                    }}
                    className={cn(
                      'flex h-[34px] w-[34px] items-center justify-center rounded-full transition-colors duration-150',
                      chosen ? 'bg-foreground/[0.07]' : 'hover:bg-foreground/[0.04]',
                    )}
                  >
                    <span
                      className="rounded-full"
                      style={{
                        width: NIB_DOT_PX[nib],
                        height: NIB_DOT_PX[nib],
                        background: chosen ? rgbOf(style.penColorKey) : 'hsl(var(--muted-foreground))',
                      }}
                    />
                  </button>
                )
              })}
            </>
          )}
        </div>,
        document.body,
      )}
    </div>
  )
}
