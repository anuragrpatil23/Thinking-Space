import { Fragment, lazy, Suspense, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, PanelRightOpen } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { PathBlock } from '@/components/lego_blocks/units/ui/PathBlock'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { cn } from '@/lib/utils'
import { madeOfGroupsBlock, madeOfSumBlock, madeOfTrailBlock, madeOfWordsBlock, type MadeOfBlock, type MadeOfFactBlock, type MadeOfPaperBlock, type MadeOfPressBlock, type MadeOfRowBlock, type MadeOfStepBlock } from '@/services/lego_blocks/units/madeOfBlock'
import { LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { formatTabCountBlock, formatTabDayBlock } from '@/services/lego_blocks/units/tabFormatBlock'

// Not before it is opened: a page with a few figures has no table to load.
const MadeOfRowsTableBlock = lazy(() => import('@/components/lego_blocks/units/ui/MadeOfRowsTableBlock'))

/** The thin dotted line under a figure that can say what it is made of. */
export const MADE_OF_LINE_CLASS_BLOCK = 'ltm-leads underline decoration-muted-foreground/70 decoration-dotted decoration-1 underline-offset-4'

/**
 * Such a figure in a table: a click on the number itself opens what makes it up, and one beside it is the cell's. No
 * button to a screen reader, which has one for each row; the quick look has them. A drag may begin on it as anywhere.
 */
export function MadeOfNumberBlock({ onOpen, children }: { onOpen: (anchor: Element) => void; children: ReactNode }) {
  return <span onClick={(event) => { event.stopPropagation(); onOpen(event.currentTarget.closest('td') ?? event.currentTarget) }} className={cn('ltm-touch-reach', MADE_OF_LINE_CLASS_BLOCK, 'hover:decoration-foreground')}>{children}</span>
}

/** So many rows of a split are drawn first, so that what is under them is in reach; then so many more with each press. All are counted in the sum. */
const ROWS_AT_FIRST = 8
const ROWS_MORE = 200

const LINE = 'border-t border-border/60'
const PRESS = cn('text-left transition-colors', FOCUS_RING_CLASS_BLOCK, 'focus-visible:ring-inset')

function Row({ row, words, onPress }: { row: MadeOfRowBlock; words: string; onPress?: () => void }) {
  const inner = (
    <>
      {row.day && <span className="min-w-14 shrink-0 text-muted-foreground">{formatTabDayBlock(row.day)}</span>}
      <span className="min-w-0 flex-1 break-words">
        {row.label}
        {row.detail && <span className="block text-label text-muted-foreground">{row.detail}</span>}
      </span>
      <span className="shrink-0 tabular-nums">{words}</span>
      {onPress && <ChevronRight aria-hidden className="mt-1 h-3 w-3 shrink-0 text-muted-foreground" />}
    </>
  )
  const look = cn('flex w-full items-start gap-3 px-4 py-2 text-left text-body [@media(pointer:coarse)]:py-3', LINE)
  return onPress ? <button type="button" onClick={onPress} className={cn(look, PRESS, 'hover:bg-muted/50')}>{inner}</button> : <div className={look}>{inner}</div>
}

/** The line under the rows: how many, and whether they come to the figure. */
function Sum({ made }: { made: MadeOfBlock }) {
  const added = madeOfSumBlock(made)
  const count = formatTabCountBlock(made.rows.length, 'row')
  const say = (amount: number) => madeOfWordsBlock(made, amount)
  const isOff = added !== null && added.left !== 0
  return (
    <div className={cn('flex items-baseline justify-between gap-3 px-4 py-2.5 text-label', LINE, isOff ? 'bg-warning-solid/10 text-warning' : 'text-muted-foreground')}>
      <span>{isOff ? `${count}, ${say(added.sum)}` : count}</span>
      {added && (isOff
        ? <span className="text-right font-semibold">{added.left > 0 ? `${say(added.left)} not in these rows` : `The rows come to ${say(-added.left)} more`}</span>
        : <span className="flex items-center gap-1 text-success"><Check aria-hidden strokeWidth={2.5} className="h-3 w-3" />They come to {say(made.amount)}</span>)}
    </div>
  )
}

function Split({ made, onRow }: { made: MadeOfBlock; onRow: (row: MadeOfRowBlock) => (() => void) | undefined }) {
  const [count, setCount] = useState(ROWS_AT_FIRST)
  // One or two more are no longer than the line that would offer them.
  const all = madeOfGroupsBlock(made.rows)
  const hasHeads = made.rows.some(row => row.group)
  const inOrder = all.flatMap(group => group.rows)
  const shown = inOrder.length <= count + 2 ? inOrder : inOrder.slice(0, count)
  const shownIds = new Set(shown)
  const groups = all.filter(group => group.rows.some(row => shownIds.has(row)))
  const left = made.rows.length - shown.length
  return (
    <>
      {groups.map(group => (
        <Fragment key={group.name}>
          {hasHeads && <div className={cn('flex items-baseline justify-between gap-3 px-4 pb-1.5 pt-3 text-label font-semibold', LINE)}><span className="min-w-0 break-words">{group.name || 'Other'}</span>{made.addsUp !== false && <span className="tabular-nums">{madeOfWordsBlock(made, group.sum)}</span>}</div>}
          {group.rows.filter(row => shownIds.has(row)).map(row => <Row key={row.id} row={row} words={row.amount === null ? '—' : madeOfWordsBlock(made, row.amount)} onPress={onRow(row)} />)}
        </Fragment>
      ))}
      {left > 0 && <button type="button" onClick={() => setCount(count + ROWS_MORE)} className={cn('w-full px-4 py-2 text-body font-medium text-muted-foreground hover:text-foreground', LINE, PRESS)}>Show {Math.min(left, ROWS_MORE)} more</button>}
      <Sum made={made} />
    </>
  )
}

function Facts({ facts, onFact }: { facts: MadeOfFactBlock[]; onFact: (fact: MadeOfFactBlock) => void }) {
  return (
    <dl className={cn('grid grid-cols-[minmax(0,120px)_minmax(0,1fr)] gap-x-3 gap-y-2 px-4 py-3 text-body', LINE)}>
      {facts.map(fact => (
        <div key={fact.label} className="contents">
          <dt className="break-words text-muted-foreground">{fact.label}</dt>
          <dd className="min-w-0 break-words">
            {fact.madeOf ? <button type="button" title="What makes this up" onClick={() => onFact(fact)} className={cn('ltm-touch-reach rounded text-left [font:inherit]', MADE_OF_LINE_CLASS_BLOCK, 'hover:decoration-foreground', FOCUS_RING_CLASS_BLOCK)}>{fact.value}</button> : fact.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function Papers({ papers, draw, onOpen }: { papers: MadeOfPaperBlock[]; draw?: (papers: MadeOfPaperBlock[]) => ReactNode; onOpen?: () => void }) {
  return (
    <section className={cn('px-4 py-3', LINE)}>
      <h3 className="mb-1.5 text-body font-semibold">Behind it</h3>
      {draw ? draw(papers) : papers.map(paper => <button key={paper.id} type="button" onClick={onOpen} className={cn('flex w-full items-center gap-2 rounded-control py-1 text-body hover:underline', PRESS)}><APP_ICONS.note aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span className="min-w-0 truncate">{paper.label}</span></button>)}
    </section>
  )
}

/**
 * What a figure is made of, or a thing with all there is to say of it: the figure and its rows, whether they come to
 * it, the thing's other figures, and the papers behind it. The same in the card beside a figure and, with `drawPapers`,
 * in the panel over the page, where its rows are a table. A row leads one step further in, another figure takes the place of this one.
 */
export function MadeOfStepsBlock({ root, startAt = [], drawPapers, onPanel, onClose }: {
  root: () => MadeOfStepBlock
  startAt?: MadeOfPressBlock[]
  /** In the panel: its papers as they are. A card only names them. */
  drawPapers?: (papers: MadeOfPaperBlock[]) => ReactNode
  /** In a card: takes the way down so far to the panel. */
  onPanel?: (path: MadeOfPressBlock[]) => void
  onClose: () => void
}) {
  const [path, setPath] = useState(startAt)
  const body = useRef<HTMLDivElement>(null)
  const isPanel = Boolean(drawPapers)
  const trail = madeOfTrailBlock(root, path)
  const { step, path: here } = trail[trail.length - 1]
  const before = trail[trail.length - 2]
  const go = (next: MadeOfPressBlock[]) => { setPath(next); body.current?.scrollTo?.({ top: 0 }) }
  const leave = (open: () => void) => () => { if (!isPanel) onClose(); open() }
  const onRow = (row: MadeOfRowBlock) => (row.madeOf ? () => go([...here, { row: row.id }]) : row.onOpen && leave(row.onOpen))
  const { facts = [], papers = [], onOpen } = step
  const toPanel = onPanel && (() => onPanel(here))
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {isPanel && (
        <div className="flex shrink-0 items-center gap-2 border-b border-border/60 py-1.5 pl-4 pr-2">
          <div className="min-w-0 flex-1">
            {/* One step is no way: its name stands right below. */}
            {trail.length === 1 ? <p className="text-label text-muted-foreground">What makes this up</p> : (
              <PathBlock steps={trail.map(({ step: one, path: to }, at) => ({ key: at, label: one.title, detail: one.rows && (one.words ?? madeOfWordsBlock(one, one.amount)), onOpen: one === step ? undefined : () => go(to) }))} />
            )}
          </div>
          <IconButtonBlock size="sm" icon={APP_ICONS.close} label="Close" onClick={onClose} />
        </div>
      )}
      <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="px-4 pb-3 pt-3.5">
          {!isPanel && before && (
            <button type="button" onClick={() => go(before.path)} className={cn('-ml-1 mb-1.5 flex max-w-full items-center gap-0.5 rounded-control text-label text-muted-foreground hover:text-foreground', FOCUS_RING_CLASS_BLOCK)}>
              <ChevronLeft aria-hidden className="h-3.5 w-3.5 shrink-0" /><span className="truncate">Back to {before.step.title}</span>
            </button>
          )}
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              {step.rows
                ? <><p className="text-body text-muted-foreground">{step.title}</p><p className="text-heading font-bold leading-tight tracking-tight tabular-nums">{step.words ?? madeOfWordsBlock(step, step.amount)}</p></>
                : <div className="text-title font-semibold">{step.heading ?? step.title}</div>}
              {step.rows && step.note && <p className="mt-0.5 text-label text-muted-foreground">{step.note}</p>}
            </div>
            {onOpen && <Button variant="outline" size="sm" onClick={leave(onOpen)}>Open</Button>}
            {toPanel && <IconButtonBlock size="sm" icon={PanelRightOpen} label="Open as a panel" onClick={toPanel} />}
          </div>
        </div>
        {step.rows && (isPanel && step.rows.length > 0
          ? <div className="px-4 pb-3"><Suspense fallback={<LoadingStateBlock />}><MadeOfRowsTableBlock key={JSON.stringify(here)} made={step} onRow={onRow} /></Suspense></div>
          : <Split key={JSON.stringify(here)} made={step} onRow={onRow} />)}
        {step.draw && <div className={cn('px-4 py-3', LINE)}>{step.draw(before ? () => go(before.path) : onClose)}</div>}
        {facts.length > 0 && <Facts facts={facts} onFact={fact => go([...here, { fact: fact.label }])} />}
        {papers.length > 0 && (drawPapers || toPanel) && <Papers key={`papers ${JSON.stringify(here)}`} papers={papers} draw={drawPapers} onOpen={toPanel} />}
      </div>
      {/* In sight however long the table is: above all when something is not in it. */}
      {isPanel && step.rows && step.rows.length > 0 && <div className="shrink-0 pb-[var(--ltm-safe-bottom,0px)]"><Sum made={step} /></div>}
    </div>
  )
}
