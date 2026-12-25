import { useMemo } from 'react'
import { cn } from '@/lib/utils'
import {
  resolveReadingMarkRgbOrch,
  unpackReadingMarkStrokeOrch,
  type ReadingMarkBlock,
} from '@/services/orchestrators/readingLibraryOrch'

/* One mark, shown away from its document: the words it marks (or the
   handwriting itself), the reader's note, and where it is from.

   Everything here comes from the mark record. Nothing opens the book — on an
   iPad that would mean loading a 40 MB PDF to show one sentence
   (docs/contracts/HIGHLIGHTS.md, rule 3). */

function InkPreviewBlock({ mark, more }: { mark: ReadingMarkBlock; more?: readonly ReadingMarkBlock[] }) {
  const drawing = useMemo(() => {
    /* Handwriting made on the same page is one note written in several goes: it is drawn together, each
       stroke where it stands on the page. */
    const strokes = [mark, ...(more ?? [])].flatMap((one) => (one.strokes ?? []).map((stroke) =>
      unpackReadingMarkStrokeOrch(stroke, one.dims ?? 2, one.unit ?? 100)))
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const stroke of strokes) {
      for (const point of stroke) {
        minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x)
        minY = Math.min(minY, point.y); maxY = Math.max(maxY, point.y)
      }
    }
    if (!Number.isFinite(minX)) return null
    const pad = (mark.width ?? 1.6) * 2
    /* PDF space runs upward; a page-located mark is flipped to read right. */
    const flip = typeof mark.loc.page === 'number'
    const paths = strokes.map((stroke) => stroke.map((point, index) =>
      `${index === 0 ? 'M' : 'L'}${(point.x - minX + pad).toFixed(2)} ${((flip ? maxY - point.y : point.y - minY) + pad).toFixed(2)}`).join(' '))
    return { paths, width: maxX - minX + pad * 2, height: maxY - minY + pad * 2 }
  }, [mark, more])

  if (!drawing) return null
  const [r, g, b] = resolveReadingMarkRgbOrch(mark.color)
  return (
    <svg
      viewBox={`0 0 ${drawing.width} ${drawing.height}`}
      className="max-h-28 w-auto max-w-full"
      style={{ aspectRatio: `${drawing.width} / ${drawing.height}`, height: Math.min(112, Math.max(36, drawing.height * 2.4)) }}
      role="img"
      aria-label="Handwritten note"
    >
      {drawing.paths.map((d, index) => (
        <path
          key={index}
          d={d}
          fill="none"
          stroke={`rgb(${r} ${g} ${b})`}
          strokeWidth={mark.width ?? 1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  )
}

export function readingMarkWhereBlock(mark: ReadingMarkBlock): string {
  if (mark.where) return mark.where
  if (typeof mark.loc.page === 'number') return `Page ${mark.loc.page}`
  if (typeof mark.pos === 'number') return `${Math.round(mark.pos * 100)}% in`
  return ''
}

export default function ReadingMarkCardBlock({ mark, inkWith, size = 'row', className }: {
  mark: ReadingMarkBlock
  /** More handwriting from the same page, drawn with this mark's as one note. */
  inkWith?: readonly ReadingMarkBlock[]
  /** 'row' in a list; 'card' when the mark is the only thing on screen. */
  size?: 'row' | 'card'
  className?: string
}) {
  const [r, g, b] = resolveReadingMarkRgbOrch(mark.color)
  const large = size === 'card'
  return (
    <div className={cn('flex gap-3', className)}>
      <span
        aria-hidden="true"
        className="w-1 shrink-0 self-stretch rounded-full"
        style={{ background: `rgb(${r} ${g} ${b})` }}
      />
      <div className="min-w-0 flex-1">
        {mark.kind === 'ink' && <InkPreviewBlock mark={mark} more={inkWith} />}
        {mark.quote && (
          <p className={cn(
            'whitespace-pre-wrap font-serif text-foreground',
            large ? 'text-[length:calc(1.25rem*var(--grow-text,1))] leading-relaxed sm:text-[length:calc(1.5rem*var(--grow-text,1))] sm:leading-relaxed' : 'text-title leading-relaxed',
            mark.kind === 'ink' && 'mt-2 text-muted-foreground',
          )}>
            {mark.quote}
          </p>
        )}
        {mark.note && (
          <p className={cn('mt-2 whitespace-pre-wrap text-muted-foreground', large ? 'text-lead leading-6' : 'text-body')}>
            {mark.note}
          </p>
        )}
      </div>
    </div>
  )
}
