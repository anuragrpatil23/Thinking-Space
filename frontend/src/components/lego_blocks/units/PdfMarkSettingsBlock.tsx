import { useRef, useState, type CSSProperties } from 'react'
import { Eraser, Highlighter, type LucideIcon } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import {
  PDF_MARK_PALETTE_BLOCK,
  PDF_NIB_LABELS_BLOCK,
  resolvePdfMarkColorBlock,
  type PdfMarkStyleBlock,
  type PdfNibBlock,
  type PdfPenToolBlock,
} from '@/services/lego_blocks/units/pdfMarkStyleBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { cn } from '@/lib/utils'

/** Ink is the pen's own colour: a near-black highlight hides the words. */
const HIGHLIGHT_COLOURS = PDF_MARK_PALETTE_BLOCK.filter((color) => color.key !== 'ink')
const NIB_DOT_PX: Record<PdfNibBlock, number> = { fine: 4, medium: 6.5, bold: 9.5 }
const NIBS: readonly PdfNibBlock[] = ['fine', 'medium', 'bold']

const TOOLS: readonly { value: PdfPenToolBlock; label: string; icon: LucideIcon }[] = [
  { value: 'pen', label: 'Draw', icon: APP_ICONS.edit },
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
  const [open, setOpen] = useState(false)

  const tool = style.penTool
  const highlighting = tool === 'highlighter'
  const erasing = tool === 'eraser'
  const activeKey = highlighting ? style.highlightColorKey : style.penColorKey

  const openCapsuleBlock = () => { if (!erasing) setOpen((was) => !was) }

  const chooseToolBlock = (next: PdfPenToolBlock) => {
    if (next === tool) { openCapsuleBlock(); return }
    setOpen(false)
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
        aria-expanded={open}
        disabled={erasing}
        onClick={openCapsuleBlock}
        className={cn(
          'flex h-8 w-7 shrink-0 items-center justify-center rounded-full transition-opacity duration-150',
          erasing && 'pointer-events-none opacity-25',
        )}
      >
        <span
          className="h-[15px] w-[15px] rounded-full shadow-swatch ring-[1.5px] ring-background outline outline-1 outline-offset-[1.5px] outline-foreground/15 transition-colors duration-150"
          style={{ background: rgbOf(activeKey) }}
        />
      </button>

      {open && (
        <PopoverBlock
          anchor={dotRef}
          onClose={() => setOpen(false)}
          label={highlighting ? 'Highlight colour' : 'Pen colour and width'}
          align="center"
          gap={8}
          className="flex items-center !rounded-full border border-border/60 !bg-glass/85 px-1.5 py-1 !shadow-float backdrop-blur-xl"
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
                  setOpen(false)
                }}
                className="flex h-[34px] w-[34px] items-center justify-center rounded-full"
              >
                {/* The chosen colour is ringed in itself, past a gap of paper:
                    a tick or a blue ring on top would fight the colour. */}
                <span
                  className={cn(
                    'h-[20px] w-[20px] rounded-full shadow-swatch transition-transform duration-150',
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
                      setOpen(false)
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
        </PopoverBlock>
      )}
    </div>
  )
}
