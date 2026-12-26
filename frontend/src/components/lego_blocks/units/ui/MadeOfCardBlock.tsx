import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { cn } from '@/lib/utils'
import { madeOfSumBlock, madeOfWordsBlock, type MadeOfBlock, type MadeOfRowBlock } from '@/services/lego_blocks/units/madeOfBlock'
import { formatTabCountBlock, formatTabDayBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import type { OverlayAnchorBlock } from '@/services/lego_blocks/units/placeOverlayBlock'

/** The thin dotted line under a figure that can say what it is made of. */
export const MADE_OF_LINE_CLASS_BLOCK = 'underline decoration-muted-foreground/70 decoration-dotted decoration-1 underline-offset-4'

/** So many rows are drawn; the others are one press away, and counted in the sum all the same. */
const ROWS_AT_FIRST = 200

function Row({ row, words, onPress }: { row: MadeOfRowBlock; words: string; onPress?: () => void }) {
  const inner = (
    <>
      {row.day && <span className="w-14 shrink-0 text-muted-foreground">{formatTabDayBlock(row.day)}</span>}
      <span className="min-w-0 flex-1 break-words">
        {row.label}
        {row.detail && <span className="block text-label text-muted-foreground">{row.detail}</span>}
      </span>
      <span className="shrink-0 tabular-nums">{words}</span>
      {onPress && <ChevronRight aria-hidden className="mt-1 h-3 w-3 shrink-0 text-muted-foreground" />}
    </>
  )
  const look = 'flex w-full items-start gap-3 border-t border-border/60 px-4 py-2 text-left text-body [@media(pointer:coarse)]:py-3'
  return onPress
    ? <button type="button" onClick={onPress} className={cn(look, 'transition-colors hover:bg-muted/50', FOCUS_RING_CLASS_BLOCK, 'focus-visible:ring-inset')}>{inner}</button>
    : <div className={look}>{inner}</div>
}

/** The last line: how many rows, and whether they come to the figure. */
function Sum({ made }: { made: MadeOfBlock }) {
  const added = madeOfSumBlock(made)
  const count = formatTabCountBlock(made.rows.length, 'row')
  const say = (amount: number) => madeOfWordsBlock(made, amount)
  const isOff = added !== null && added.left !== 0
  return (
    <div className={cn('flex shrink-0 items-baseline justify-between gap-3 border-t border-border/60 px-4 py-2.5 text-label', isOff ? 'bg-warning-solid/10 text-warning' : 'text-muted-foreground')}>
      <span>{isOff ? `${count}, ${say(added.sum)}` : count}</span>
      {added && (isOff
        ? <span className="text-right font-semibold">{added.left > 0 ? `${say(added.left)} not in these rows` : `The rows come to ${say(-added.left)} more`}</span>
        : <span className="flex items-center gap-1 text-success"><Check aria-hidden strokeWidth={2.5} className="h-3 w-3" />They come to {say(made.amount)}</span>)}
    </div>
  )
}

/**
 * What a figure is made of, in a card beside it: the figure, its rows, and whether they come to it. A row goes to its
 * thing, or one step further in, with a way back. On the iPhone it comes from the bottom.
 */
export function MadeOfCardBlock({ of, anchor, onClose }: { of: MadeOfBlock; anchor: RefObject<Element | null> | OverlayAnchorBlock; onClose: () => void }) {
  const { isPhone } = useTabLayoutBlock()
  const [path, setPath] = useState([of])
  const [showsAll, setShowsAll] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const go = (next: MadeOfBlock[]) => { setPath(next); setShowsAll(false); body.current?.scrollTo?.({ top: 0 }) }
  const made = path[path.length - 1]
  const before = path[path.length - 2]
  const pressOf = ({ madeOf, onOpen }: MadeOfRowBlock) => (madeOf ? () => go([...path, madeOf()]) : onOpen && (() => { onClose(); onOpen() }))
  const shown = showsAll ? made.rows : made.rows.slice(0, ROWS_AT_FIRST)
  return (
    <PopoverBlock anchor={anchor} onClose={onClose} label={`What makes up ${made.title}`} width={Math.min(360, window.innerWidth - 24)} align="end" asSheet={isPhone} scroll={false} maxHeight={() => Math.min(480, window.innerHeight * 0.7)} className="rounded-panel">
      <div className="flex min-h-0 flex-col">
        <div className="shrink-0 px-4 pb-3 pt-3.5">
          {before && (
            <button type="button" onClick={() => go(path.slice(0, -1))} className={cn('-ml-1 mb-1.5 flex max-w-full items-center gap-0.5 rounded-control text-label text-muted-foreground hover:text-foreground', FOCUS_RING_CLASS_BLOCK)}>
              <ChevronLeft aria-hidden className="h-3.5 w-3.5 shrink-0" /><span className="truncate">Back to {before.title}</span>
            </button>
          )}
          <p className="text-body text-muted-foreground">{made.title}</p>
          <p className="text-heading font-bold leading-tight tracking-tight tabular-nums">{made.words ?? madeOfWordsBlock(made, made.amount)}</p>
          {made.note && <p className="mt-0.5 text-label text-muted-foreground">{made.note}</p>}
        </div>
        <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {shown.map(row => <Row key={row.id} row={row} words={row.amount === null ? '—' : madeOfWordsBlock(made, row.amount)} onPress={pressOf(row)} />)}
          {shown.length < made.rows.length && <button type="button" onClick={() => setShowsAll(true)} className="w-full border-t border-border/60 px-4 py-2 text-left text-body font-medium text-muted-foreground hover:text-foreground">Show {made.rows.length - shown.length} more</button>}
        </div>
        <Sum made={made} />
      </div>
    </PopoverBlock>
  )
}

/** A figure outside a table's cells (a page's strip of figures) that opens what it is made of with a click. */
export function MadeOfFigureBlock({ madeOf, children }: { madeOf: () => MadeOfBlock; children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null)
  const [made, setMade] = useState<MadeOfBlock | null>(null)
  return (
    <>
      <button ref={button} type="button" aria-haspopup="dialog" aria-expanded={made !== null} title="What makes this up" onClick={(event) => { event.stopPropagation(); setMade(now => (now ? null : madeOf())) }} className={cn('ltm-touch-reach rounded text-left [font:inherit] [letter-spacing:inherit]', MADE_OF_LINE_CLASS_BLOCK, 'hover:decoration-foreground', FOCUS_RING_CLASS_BLOCK)}>{children}</button>
      {made && <MadeOfCardBlock of={made} anchor={button} onClose={() => setMade(null)} />}
    </>
  )
}
