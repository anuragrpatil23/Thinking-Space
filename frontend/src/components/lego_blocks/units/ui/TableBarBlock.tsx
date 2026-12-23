import { cn } from '@/lib/utils'

export interface TableBarPartBlock {
  key: string
  size: number
  /** A CSS colour: the one the same thing has elsewhere on the page. */
  color: string
  /** A lighter part of the same thing: 0.45. */
  opacity?: number
  /** Hover words, and what a screen reader says: "Basil · 12 kg". */
  title?: string
  onClick?: () => void
}

/**
 * A bar in a table's cell: its length says how the row compares with the
 * largest one, its colours what it is made of. `track` draws the whole length
 * quietly behind a thin bar; without it the bar is thicker, for parts that can
 * be pressed.
 */
export function TableBarBlock({ parts, most, track = false }: {
  parts: TableBarPartBlock[]
  /** The largest row's size: a bar of the full width. */
  most: number
  track?: boolean
}) {
  const share = (size: number, of: number) => `${of > 0 ? Math.min(100, Math.max(0, (size / of) * 100)) : 0}%`
  const total = parts.reduce((sum, part) => sum + part.size, 0)
  return (
    <span className={cn('block w-full', track && 'overflow-hidden rounded-full bg-muted')}>
      <span className={cn('flex overflow-hidden rounded-full', track ? 'h-1.5 rounded-r-none' : 'h-2.5')} style={{ width: share(total, most) }}>
        {parts.map(({ key, size, color, opacity, title, onClick }) => {
          const look = { width: share(size, total), backgroundColor: color, opacity }
          return onClick
            ? <button key={key} type="button" title={title} aria-label={title} onClick={(event) => { event.stopPropagation(); onClick() }} className="h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring" style={look} />
            : <span key={key} title={title} className="h-full" style={look} />
        })}
      </span>
    </span>
  )
}
