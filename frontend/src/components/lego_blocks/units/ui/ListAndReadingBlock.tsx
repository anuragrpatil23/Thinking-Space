// A page in two parts, as a mail app has it: a list at the left, and at the
// right the whole of what is picked in it, so that going through the list never
// leaves the page. Where there is no room for both, it is the list, then what
// was picked, with a way back. The line between them is the person's to drag,
// and every list of this kind has the width they gave it.
//
// Not for a thing with many properties to compare (a table), and not for a
// thing opened beside a page now and then (ResizablePaneBlock).
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { keepOneTabStopBlock } from '@/components/lego_blocks/hooks/units/useOneTabStopBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { NUMBERED_STEP_PX, NumberedRowNameBlock } from '@/components/lego_blocks/units/ui/NumberedNameBlock'
import { FOCUS_RING_CLASS_BLOCK, SELECTED_ITEM_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import WorkspacePaneFillBlock from '@/components/lego_blocks/units/ui/WorkspacePaneFillBlock'
import SheetResizeHandleBlock from '@/components/lego_blocks/units/SheetResizeHandleBlock'
import { useResizableSheetBlock } from '@/components/lego_blocks/hooks/useResizableSheetBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { cn } from '@/lib/utils'

/** Narrower than this, the list and what is read take turns. */
const BOTH_NEED_PX = 720
const LIST_PX = 336
const LIST_MIN_PX = 240
/** What stays for the reading, however wide the list is dragged. */
const READING_MIN_PX = 400

/** Whether the row being picked was reached with an arrow key, perhaps on the way to another. */
const PassingContext = createContext<{ current: boolean }>({ current: false })

export function ListAndReadingBlock({ title, titleBox, action, under, list, isReading, onBack, onBackInside, bar, children }: {
  title: string
  /** Shown in place of its words: a title with a control in it (DayTitleBlock). It then stays in sight, with what is `under` it, as the list scrolls. */
  titleBox?: ReactNode
  /** The one main thing to do here, at the right of the title. */
  action?: ReactNode
  /** A line under the title: what the list shows (DayViewSwitchBlock). */
  under?: ReactNode
  /** ReadingListGroupBlocks holding ReadingListRowBlocks. */
  list: ReactNode
  /** On a narrow window: whether the person opened something, so it shows in place of the list. */
  isReading: boolean
  /** Back to the list, on a narrow window. */
  onBack: () => void
  /** Something was opened from inside what is read, in its place: the way back to that. It stands where the way back to the list does. */
  onBackInside?: () => void
  /** The line over what is read: where it is kept, what can be done with it. */
  bar?: ReactNode
  /**
   * What is picked, scrolling by itself; an EmptyStateBlock with `fill` when nothing is. As a function it has a
   * PageHeaderBlock of its own in place of `bar`, and is given the way back that has to stand in it, if any.
   */
  children: ReactNode | ((back: { label: string; onClick: () => void } | null) => ReactNode)
}) {
  const { isPhone } = useTabLayoutBlock()
  // Held as state: the pane draws it a moment after this does.
  const [frame, setFrame] = useState<HTMLDivElement | null>(null)
  const [isNarrow, setNarrow] = useState(isPhone)
  // Measured as it is drawn, and nothing is read before that: what is only shown for want of a width must not count as read.
  const hold = useCallback((element: HTMLDivElement | null) => {
    if (element) setNarrow(element.clientWidth < BOTH_NEED_PX)
    setFrame(element)
  }, [])
  useLayoutEffect(() => {
    if (!frame) return
    const measure = () => setNarrow(frame.clientWidth < BOTH_NEED_PX)
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [frame])

  const back = isNarrow || onBackInside ? { label: onBackInside ? 'Back' : `Back to ${title}`, onClick: onBackInside ?? onBack } : null
  return (
    <WorkspacePaneFillBlock>
      <div ref={hold} className="flex min-h-0 min-w-0 flex-1">
        {!(isNarrow && isReading) && (
          <ListPaneBlock title={title} titleBox={titleBox} action={action} under={under} isNarrow={isNarrow} isPhone={isPhone}>{list}</ListPaneBlock>
        )}
        {frame && (!isNarrow || isReading) && (
          <section aria-label="Reading" className="flex min-w-0 flex-1 flex-col">
            {typeof children !== 'function' && (bar || back) && (
              <div className={cn('flex h-[52px] shrink-0 items-center gap-3 pr-3 text-body text-muted-foreground', back ? 'pl-2' : 'pl-11')}>
                {back && <IconButtonBlock icon={APP_ICONS.back} label={back.label} onClick={back.onClick} />}
                {bar}
              </div>
            )}
            <div className="flex min-h-0 flex-1 flex-col">{typeof children === 'function' ? children(back) : children}</div>
          </section>
        )}
      </div>
    </WorkspacePaneFillBlock>
  )
}

function ListPaneBlock({ title, titleBox, action, under, isNarrow, isPhone, children }: { title: string; titleBox?: ReactNode; action?: ReactNode; under?: ReactNode; isNarrow: boolean; isPhone: boolean; children: ReactNode }) {
  const pane = useRef<HTMLElement | null>(null)
  const isPassing = useRef(false)
  const { width, handle } = useResizableSheetBlock('reading-list', LIST_PX, { minWidth: LIST_MIN_PX, edge: 'right' })

  // The arrow keys start from what is picked, unless the keyboard is in use somewhere else.
  useEffect(() => {
    const { activeElement } = document
    const isElsewhere = activeElement !== null && activeElement !== document.body && activeElement.matches('textarea, input, [contenteditable], :focus-visible')
    if (!isElsewhere) pane.current?.querySelector<HTMLElement>('[data-reading-row][aria-current]')?.focus({ preventScroll: true })
  }, [])

  // Tab goes into the list once and then out of it, as on a Mac: through every row it would leave the ring on one and the pick on another.
  const keepOneStop = () => { keepOneTabStopBlock(pane.current, '[data-reading-row]') }
  useLayoutEffect(keepOneStop)

  const step = (event: KeyboardEvent<HTMLElement>) => {
    const by = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (by === 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-reading-row]')]
    const at = rows.findIndex(row => row.parentElement?.contains(event.target as Node))
    const next = rows[at < 0 ? 0 : at + by]
    event.preventDefault()
    // The row under a pointer at rest is not lit beside the one the keys are on.
    event.currentTarget.dataset.byKeys = ''
    if (!next) return
    next.focus()
    // Beside what is read, going to a row shows it; a row that folds waits for Enter, and so does one that would take the list away.
    if (!isNarrow && next.dataset.readingRow === 'opens') {
      isPassing.current = true
      next.click()
      isPassing.current = false
    }
  }

  const listed = (
    <section
      ref={pane}
      aria-label={title}
      onKeyDown={step}
      onFocus={keepOneStop}
      onPointerMove={event => { delete event.currentTarget.dataset.byKeys }}
      className={cn(
        'flex w-full flex-col overflow-y-auto overscroll-contain px-3 py-5',
        // As high as the head that stays: a row reached with the keys, or a day gone to, comes to stand under it.
        titleBox && (isPhone ? 'scroll-pt-28' : 'scroll-pt-24'),
        !isNarrow && 'h-full border-r border-border/60',
        // The phone's dock floats over the end of the list.
        isPhone && 'pb-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]',
      )}
    >
      <div className={titleBox ? 'sticky -top-5 z-10 -mx-3 -mt-5 shrink-0 bg-sheet px-3 pb-1 pt-5' : undefined}>
        <div className="flex items-center justify-between gap-3 pl-2.5 pr-1">
          <h1 className={cn('min-w-0 text-page font-bold leading-8 tracking-tight text-foreground', !titleBox && 'truncate')} title={titleBox ? undefined : title}>{titleBox ?? title}</h1>
          {action}
        </div>
        {under && <div className="mt-2 flex items-center justify-between gap-3 pl-2.5 pr-1">{under}</div>}
      </div>
      <PassingContext.Provider value={isPassing}>{children}</PassingContext.Provider>
    </section>
  )
  if (isNarrow) return listed
  return (
    <div data-resizable-pane className="relative shrink-0" style={{ width, maxWidth: `calc(100% - ${READING_MIN_PX}px)` }}>
      {listed}
      <SheetResizeHandleBlock inPane edge="right" {...handle} />
    </div>
  )
}

/** Rows that belong together, under a heading that may be a control, or carry one or a count beside it. */
export function ReadingListGroupBlock({ heading, trailing, children }: { heading: ReactNode; trailing?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-5">
      <div className="mb-1 flex min-h-7 items-center justify-between gap-2 pl-2.5 pr-1.5 text-body">
        <h2 className="min-w-0 flex-1 font-semibold text-foreground">{heading}</h2>
        {trailing}
      </div>
      {children}
    </section>
  )
}

/** A thin line between two rows, in the middle of the room between them. Not beside the picked one, which has an edge of its own. */
const LINE_CLASS = "[[data-list-row]+&]:mt-2 [[data-list-row]+&]:before:absolute before:inset-x-2.5 before:-top-1 before:h-px before:bg-border/70 before:content-[''] [[data-list-row=picked]+&]:before:hidden"

const DOTS = { waiting: 'bg-warning-vivid', new: 'bg-info-vivid', done: 'bg-muted-foreground/35', busy: 'bg-success-vivid', quiet: 'border-2 border-muted-foreground/70', none: '' }
const DOT_SAYS = { waiting: 'Waiting for you', new: 'New', done: 'Done', busy: 'Being worked on', quiet: 'At rest' }

/**
 * One thing to read: what it is, in as many lines as it takes, and a quiet line
 * under it. Give `expanded` when a click unfolds rows under it instead; `inset`
 * is for those rows.
 */
export function ReadingListRowBlock({ dot = 'none', title, detail, hint, numbered, meta, trailing, isPicked = false, isStrong = false, inset = false, depth = 0, expanded, onClick }: {
  /** Amber for what waits for the person, blue for what is new, a grey tick for what is dealt with, green for what is being worked on, a ring for what rests. Say it in words too. */
  dot?: keyof typeof DOTS
  title: ReactNode
  detail?: ReactNode
  /** Shown when the pointer rests on it. */
  hint?: string
  /** One of a numbered tree: its number, how deep it sits, and the quiet line that then stands over the title. Grey when it is dealt with; `isDone` with no number has a check there. The dot then stands at the right end. */
  numbered?: { number: string | null; depth: number; over: ReactNode; isFaded?: boolean; isDone?: boolean }
  /** At the right of the title: when. */
  meta?: ReactNode
  /** A control beside the row; clicking it does not pick the row. */
  trailing?: ReactNode
  isPicked?: boolean
  isStrong?: boolean
  inset?: boolean
  /** With `expanded`: how deep in a numbered tree what it folds sits. */
  depth?: number
  expanded?: boolean
  /** `isPassing`: reached with an arrow key, so it may be on the way to another; a click and Enter are meant. */
  onClick: (isPassing: boolean) => void
}) {
  const passing = useContext(PassingContext)
  // What sits inside another stays close to it.
  const isInside = inset || (numbered?.depth ?? depth) > 0
  return (
    <div data-list-row={isPicked ? 'picked' : ''} className={cn('relative flex items-start rounded-control', !isInside && LINE_CLASS, isPicked && 'before:hidden', isPicked ? SELECTED_ITEM_CLASS_BLOCK : 'hover:bg-muted/60 [[data-by-keys]_&]:hover:bg-transparent')}>
      <button
        type="button"
        tabIndex={-1}
        data-reading-row={expanded === undefined ? 'opens' : 'folds'}
        aria-current={isPicked || undefined}
        aria-expanded={expanded}
        title={hint}
        onClick={() => onClick(passing.current)}
        style={depth > 0 ? { paddingLeft: depth * NUMBERED_STEP_PX + 13 } : undefined}
        className={cn('flex min-w-0 flex-1 rounded-control text-left', FOCUS_RING_CLASS_BLOCK, 'focus-visible:ring-inset', inset ? 'gap-2.5 py-1.5 pl-6 pr-2.5 [@media(pointer:coarse)]:py-3' : expanded === undefined ? 'gap-2.5 px-2.5 py-3' : 'gap-1.5 py-2 pl-1.5 [@media(pointer:coarse)]:py-3')}
      >
        {expanded === undefined
          ? !numbered && (dot === 'done' ? <Check aria-hidden strokeWidth={2.5} className="-mx-0.5 mt-1 h-3 w-3 shrink-0 text-muted-foreground/70" /> : <span className={cn('mt-1.5 shrink-0 rounded-full', inset ? 'h-1.5 w-1.5' : 'h-2 w-2', DOTS[dot])} />)
          : <ChevronRight className={cn('mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform', expanded && 'rotate-90')} />}
        <span className="min-w-0 flex-1">
          <span className={cn('flex items-baseline justify-between gap-2 leading-snug text-foreground', inset ? 'text-body' : 'text-reading', isStrong && 'font-semibold')}>
            <span className={cn('min-w-0 [overflow-wrap:anywhere]', numbered && 'flex-1')}>{numbered ? <NumberedRowNameBlock {...numbered} title={title} meta={meta} dot={dot === 'none' ? null : { look: DOTS[dot], label: DOT_SAYS[dot] }} /> : title}</span>
            {meta && !numbered && <span className="shrink-0 text-label font-normal text-muted-foreground">{meta}</span>}
          </span>
          {detail && <span className="mt-0.5 block text-label leading-4 text-muted-foreground">{detail}</span>}
        </span>
      </button>
      {trailing}
    </div>
  )
}
