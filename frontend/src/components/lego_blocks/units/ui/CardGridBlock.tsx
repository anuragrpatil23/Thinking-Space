import type { ReactNode } from 'react'
import { panelClassBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

/**
 * Cards in an even grid that fits as many columns as the width allows. For
 * things a person recognises by sight or browses rather than compares:
 * recipes, places, projects. Things compared by their numbers go in a table.
 */
export function CardGridBlock({ children, minCardWidth = 240, className }: { children: ReactNode; minCardWidth?: number; className?: string }) {
  return (
    <div className={cn('grid gap-3', className)} style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${minCardWidth}px), 1fr))` }}>
      {children}
    </div>
  )
}

/**
 * One thing as a card: a name, a line or two about it, small facts along the
 * bottom. Give `onClick` and the whole card opens the thing.
 */
export function InfoCardBlock({
  title,
  description,
  media,
  badge,
  footer,
  onClick,
  selected,
  className,
}: {
  title: ReactNode
  /** Up to three lines; the rest is cut with an ellipsis. */
  description?: ReactNode
  /** Across the top: an image, a colour, a big emoji. */
  media?: ReactNode
  /** Top right: a chip with the thing's state. */
  badge?: ReactNode
  /** Along the bottom, quiet: a date, a count, tags. */
  footer?: ReactNode
  onClick?: () => void
  selected?: boolean
  className?: string
}) {
  const body = (
    <>
      {media && <div className="overflow-hidden border-b border-border/60">{media}</div>}
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 text-reading font-medium leading-snug text-foreground">{title}</div>
          {badge && <div className="shrink-0">{badge}</div>}
        </div>
        {description && <div className="line-clamp-3 text-body leading-relaxed text-muted-foreground">{description}</div>}
        {footer && <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-label text-muted-foreground">{footer}</div>}
      </div>
    </>
  )
  const frame = cn(
    panelClassBlock({ press: Boolean(onClick), picked: selected }),
    'flex flex-col overflow-hidden text-left',
    className,
  )
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-current={selected || undefined} className={frame}>
        {body}
      </button>
    )
  }
  return <div className={frame}>{body}</div>
}

const MARK_TINTS = [
  'bg-info-vivid/15 text-link',
  'bg-success-vivid/10 text-success-strong',
  'bg-warning-vivid/10 text-warning-strong',
  'bg-destructive-vivid/10 text-destructive-strong',
  'bg-tone-violet-vivid/15 text-tone-violet',
  'bg-tone-teal-vivid/15 text-tone-teal',
]

/** Full colours with white letters, for who is speaking: `place` picks one, so that the first ten all differ. */
const SPEAKER_TONES = [
  'bg-tone-violet-solid', 'bg-tone-teal-solid', 'bg-tone-orange-solid', 'bg-tone-blue-solid', 'bg-tone-rose-solid',
  'bg-tone-cyan-solid', 'bg-tone-brown-solid', 'bg-tone-indigo-solid', 'bg-tone-fuchsia-solid', 'bg-tone-lime-solid',
]

const placeOf = (name: string): number => [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7)

/** "Rose garden" → "RG", "Dune" → "DU". */
function initialsOf(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const letters = words.length > 1 ? words[0].charAt(0) + words[1].charAt(0) : (words[0] ?? '?').slice(0, 2)
  return letters.toUpperCase()
}

/**
 * A small mark for a thing that has no picture. A thing (`kind` left out) is a
 * round one, its first letter on a soft tint. Who speaks (`kind="speaker"`) is
 * a rounded square with two letters on a full colour; the person themself
 * (`kind="self"`) is the dark one. The colour is worked out from the name, so
 * it is the same everywhere it appears (the sidebar, the month strip, its
 * page). `size` is in pixels: 16 in a sidebar row, 22 in a month strip or a
 * phone list, 20 and 36 for a speaker.
 */
export function InitialMarkBlock({ name, size = 16, kind = 'thing', place, lamp, className }: {
  name: string
  size?: number
  kind?: 'thing' | 'speaker' | 'self'
  /** A speaker's place among those who spoke, from 0: no two of the first ten share a colour. Without it, from the name. */
  place?: number
  /** A dot at its corner, and the words for it. */
  lamp?: { tone: 'good' | 'warn'; label: string } | null
  className?: string
}) {
  const trimmed = name.trim()
  const isThing = kind === 'thing'
  let look: string
  if (isThing) {
    let sum = 0
    for (const char of trimmed) sum = (sum + char.charCodeAt(0)) % 9973
    look = `rounded-full font-semibold leading-none ${MARK_TINTS[sum % MARK_TINTS.length]}`
  } else {
    look = cn('select-none font-bold leading-none tracking-tight', size < 28 ? 'rounded' : size < 44 ? 'rounded-lg' : 'rounded-xl',
      kind === 'self' ? 'bg-foreground text-background' : ['text-white', SPEAKER_TONES[(place ?? placeOf(trimmed)) % SPEAKER_TONES.length]])
  }
  const mark = (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: isThing ? Math.max(8, Math.round(size * 0.52)) : Math.max(9, Math.round(size * 0.34)) }}
      className={cn('flex shrink-0 items-center justify-center', look, className)}
    >
      {kind === 'speaker' ? initialsOf(trimmed) : (trimmed.charAt(0) || '?').toUpperCase()}
    </span>
  )
  if (!lamp) return mark
  return (
    <span className="relative inline-flex shrink-0">
      {mark}
      <span
        role="img"
        aria-label={lamp.label}
        title={lamp.label}
        className={cn('absolute -bottom-0.5 -right-0.5 rounded-full ring-2 ring-sheet', size < 28 ? 'h-2 w-2' : 'h-3 w-3', lamp.tone === 'good' ? 'bg-success-vivid' : 'bg-warning-vivid')}
      />
    </span>
  )
}
