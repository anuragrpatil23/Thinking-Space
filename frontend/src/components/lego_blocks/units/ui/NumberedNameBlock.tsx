import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

/** The line that joins something set in to what it sits under, drawn from the row above. */
export const TreeElbowBlock = () => <span aria-hidden className="-ml-4 -mt-2 h-6 w-3 shrink-0 rounded-bl border-b-2 border-l-2 border-border" />

/** A number in a dark pill, the same wherever the thing it stands for is named. */
export const NumberMarkBlock = ({ number, isFaded = false }: { number: string; isFaded?: boolean }) => (
  <span aria-hidden className={cn('flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-micro font-semibold tabular-nums text-background', isFaded ? 'bg-muted-foreground' : 'bg-foreground')}>{number}</span>
)

/** In a number's place, and as wide: this one is done, and has none. */
const DoneMarkBlock = () => (
  <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"><Check strokeWidth={2.75} className="h-3 w-3" /></span>
)

/**
 * One thing of a numbered tree (2, 2.1, 2.1.3) in a table's name column: its number in a dark pill, a quiet line
 * saying what it is and how it stands, and its name. Set in under what it belongs to and joined to it by a line.
 * In a list it is the `numbered` of a ReadingListRowBlock.
 */
export function NumberedNameBlock({ number, over, name, indent = 0 }: {
  number: string
  /** What it is and how it stands: "Sub-goal 2.1 · stands alone". Colour only the word that asks for a look. */
  over?: ReactNode
  name: ReactNode
  /** Pixels from the left; anything but 0 joins it to the row above by a line. */
  indent?: number
}) {
  return (
    <span className="flex items-start gap-2" style={indent > 0 ? { paddingLeft: indent } : undefined}>
      {indent > 0 && <TreeElbowBlock />}
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <NumberMarkBlock number={number} />
        <span className="block min-w-0">
          {over && <span className="block text-label font-normal text-muted-foreground">{over}</span>}
          <span className="block break-words font-semibold text-foreground first-letter:uppercase">{name}</span>
        </span>
      </span>
    </span>
  )
}

/** How far each level is set in: half the smallest pill more than the elbow, so that this one comes out of the middle of the pill above. */
export const NUMBERED_STEP_PX = 20

/** The same in the narrow list of a ReadingListRowBlock: the pill, the end of the elbow and the title's first line at one height. The dot is at that height too, at the right end, in one column for all rows; without one the title is no wider. */
export function NumberedRowNameBlock({ number, depth, over, title, meta, dot, isFaded, isDone }: {
  number: string | null
  depth: number
  over: ReactNode
  title: ReactNode
  meta?: ReactNode
  dot: { look: string; label: string } | null
  isFaded?: boolean
  /** A check stands where its number was. */
  isDone?: boolean
}) {
  return (
    <span className="block" style={{ paddingLeft: depth * NUMBERED_STEP_PX }}>
      <span className="grid grid-cols-[auto_minmax(0,1fr)_0.5rem] gap-x-2.5">
        {/* As high as the title's first line, however large the text. */}
        <span className="relative col-start-1 row-start-2 flex h-[1lh] items-center">
          {depth > 0 && <span aria-hidden className="absolute -top-7 bottom-1/2 right-full mr-0.5 w-2 rounded-bl border-b-2 border-l-2 border-border" />}
          {number ? <NumberMarkBlock number={number} isFaded={isFaded} /> : isDone && <DoneMarkBlock />}
        </span>
        <span className="col-span-2 col-start-2 row-start-1 flex items-baseline justify-between gap-2 text-label font-normal leading-5 text-muted-foreground">
          <span className="min-w-0 flex-1">{over}</span>
          {meta && <span className="shrink-0">{meta}</span>}
        </span>
        <span className={cn('col-start-2 row-start-2 block min-w-0 break-words first-letter:uppercase', isFaded ? 'text-muted-foreground' : 'text-foreground')}>{title}</span>
        {dot && <span className="col-start-3 row-start-2 flex h-[1lh] items-center"><span role="img" aria-label={dot.label} title={dot.label} className={cn('h-2 w-2 rounded-full', dot.look)} /></span>}
      </span>
    </span>
  )
}
