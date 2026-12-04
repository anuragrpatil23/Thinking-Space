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

function InkPreviewBlock({ mark }: { mark: ReadingMarkBlock }) {
  const drawing = useMemo(() => {
    const strokes = (mark.strokes ?? []).map((stroke) =>
      unpackReadingMarkStrokeOrch(stroke, mark.dims ?? 2, mark.unit ?? 100))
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
  }, [mark])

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

export default function ReadingMarkCardBlock({ mark, size = 'row', className }: {
  mark: ReadingMarkBlock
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
        {mark.kind === 'ink' && <InkPreviewBlock mark={mark} />}
        {mark.quote && (
          <p className={cn(
            'whitespace-pre-wrap font-serif text-foreground',
            large ? 'text-xl leading-relaxed sm:text-2xl sm:leading-relaxed' : 'text-[15px] leading-relaxed',
            mark.kind === 'ink' && 'mt-2 text-muted-foreground',
          )}>
            {mark.quote}
          </p>
        )}
        {mark.note && (
          <p className={cn('mt-2 whitespace-pre-wrap text-muted-foreground', large ? 'text-base' : 'text-[13px]')}>
            {mark.note}
          </p>
        )}
      </div>
    </div>
  )
}
