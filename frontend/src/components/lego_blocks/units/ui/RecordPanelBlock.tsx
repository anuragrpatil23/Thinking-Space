import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import { BOARD_FILL_BLOCK } from '@/components/lego_blocks/units/ui/boardPaletteBlock'
import { SheetCloseButtonBlock, SheetFrameBlock } from '@/components/lego_blocks/units/SheetFrameBlock'
import MarkdownTextBlock from '@/components/lego_blocks/units/ui/MarkdownTextBlock'

// The side panel for one record: the thing that was clicked (a box on a board,
// a row, a card), opened up to read, without leaving where you were. Its header keeps the box's colour, the title is set in
// the board's letter face and the date in its hand. The outline beside the
// text says where this sits, and goes anywhere else on the same path.
//
// For reading. To add or edit one thing in a form, the narrower SidePanelBlock fits better.

/** A fill by its name on the boards' palette ("mint"), or a class of the caller's own. */
function fillClass(fill: string): string {
  return (BOARD_FILL_BLOCK as Record<string, string>)[fill] ?? fill
}

/** Reading text: lines stay readable, and a table takes the whole column. */
const TEXT = 'text-[14.5px] leading-[1.65] [&_table]:text-[13px] [&_td]:py-1.5'

export function RecordPanelTextBlock({ text }: { text: string }) {
  return <div className={TEXT}><MarkdownTextBlock text={text} /></div>
}

/** The one thing to take away, first and in the letter face. */
export function RecordPanelLeadBlock({ text }: { text: string }) {
  return <div className="text-base font-medium leading-relaxed first-letter:uppercase"><MarkdownTextBlock text={text} /></div>
}

export function RecordPanelSectionBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-[15px] font-semibold">{title}</h3>
      {children}
    </section>
  )
}

export interface RecordPanelOutlineRowBlock {
  key: string
  /** How deep it sits: 0 the top (a project, an experiment), 1 what is inside it, and so on. */
  depth: number
  label: string
  /** The colour its box has on the board: a fill's name ("mint"), as LinkedBoardBlock takes, or a class. */
  fill: string
  /** Its number among its siblings (stage 3); none where numbering makes no sense. */
  number?: number | null
  /** What it is ("Stage"), when not the word the panel's `levelWords` give its depth. */
  level?: string
  current: boolean
  onOpen: () => void
}


/** The rows from the top down to the open one: each row's nearest shallower row before it. */
function pathOf(outline: RecordPanelOutlineRowBlock[]): RecordPanelOutlineRowBlock[] {
  const at = outline.findIndex(row => row.current)
  if (at < 0) return []
  const path = [outline[at]]
  for (let index = at - 1; index >= 0; index -= 1) if (outline[index].depth < path[0].depth) path.unshift(outline[index])
  return path
}

/** Where the open box sits, beside the panel on the page: the board's own boxes, top down, drawn as the board draws them. */
function RecordPanelPathBlock({ path, levelWords }: { path: RecordPanelOutlineRowBlock[]; levelWords: readonly string[] }) {
  return (
    <div className="relative flex flex-col gap-3">
      {path.map((row) => {
        const word = row.level ?? levelWords[row.depth] ?? ''
        const kicker = row.number !== null && row.number !== undefined ? `${word} ${row.number}`.trim() : word
        const box = (
          <div className="flex items-start gap-3 bg-white/35 px-4 py-3 dark:bg-white/5">
            {row.number !== null && row.number !== undefined && (
              <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-[13px] font-semibold tabular-nums text-white dark:bg-zinc-100 dark:text-zinc-900">{row.number}</span>
            )}
            <span className="min-w-0 flex-1 text-left">
              <span className="block text-[10.5px] uppercase tracking-wide text-foreground/55">{kicker}</span>
              <span className="mt-0.5 block break-words text-[14.5px] font-semibold leading-snug underline-offset-2 first-letter:uppercase group-hover:underline">{row.label.replace(/^\d+\.\s*/, '')}</span>
            </span>
          </div>
        )
        const look = 'block w-full overflow-hidden rounded-xl bg-white shadow-sm dark:bg-zinc-950'
        return row.current
          ? <div key={row.key} className={cn(look, 'ring-2 ring-foreground/40')}><div className={fillClass(row.fill)}>{box}</div></div>
          : <button key={row.key} type="button" onClick={row.onOpen} title={`Open ${row.label}`} className={cn(look, 'group transition-shadow hover:shadow-md')}><div className={fillClass(row.fill)}>{box}</div></button>
      })}
    </div>
  )
}

export default function RecordPanelBlock({ panelKey, viewKey, fill, kind, title, date, state, outline = [], levelWords = [], aside, tabs, subtitle, scrolls, onBack = null, onClose, children }: {
  /** Names where the dragged width is remembered: one per kind of panel, such as "books-record". */
  panelKey: string
  /** Which record is open: its scroll position is kept under this. */
  viewKey: string
  /** The colour of the thing on its board: a fill's name ("mint"), as LinkedBoardBlock takes, or a class. */
  fill: string
  kind: string
  title: string
  date?: string | null
  state?: ReactNode
  /** Everything on the open record's board or tree: the panel draws only the path down to the open one, as board boxes. */
  outline?: RecordPanelOutlineRowBlock[]
  /** The word for each depth of `outline`, top first: `['Experiment', 'Stage', 'Result']`. */
  levelWords?: readonly string[]
  /** The board's own boxes for where this sits, drawn beside the panel; in their place, a drawing of the path. */
  aside?: ReactNode
  /** Tabs along the header's bottom edge, sitting on its rule. */
  tabs?: ReactNode
  /** A line under the title, saying what the record is when its name alone does not. */
  subtitle?: string | null
  /** Scroll positions by `viewKey`, kept by the page so that going into something and back lands where you were. Leave out when the panel shows one thing only. */
  scrolls?: Map<string, number>
  /** Shows Back, for a record opened from another record. Null or left out when nothing was open before this. */
  onBack?: (() => void) | null
  onClose: () => void
  children: ReactNode
}) {
  const body = useRef<HTMLDivElement>(null)
  const ownScrolls = useRef(new Map<string, number>())
  const scrollMemory = scrolls ?? ownScrolls.current
  const path = pathOf(outline)
  // As on Apple's pages: once the body scrolls, the big title folds into the top bar, one line, and opens
  // again back at the top. Apart thresholds, so a scroll resting near one doesn't flicker.
  const [folded, setFolded] = useState(false)
  useLayoutEffect(() => {
    if (!body.current) return
    body.current.scrollTop = scrollMemory.get(viewKey) ?? 0
    setFolded(body.current.scrollTop > 48)
  }, [viewKey, scrollMemory])
  const onScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget
    const top = el.scrollTop
    scrollMemory.set(viewKey, top)
    // Only a body with room to spare folds: else folding (which gives the body more room) could pull it
    // back to the top and open the title again, over and over.
    const spare = el.scrollHeight - el.clientHeight
    setFolded(was => (was ? top > 8 : top > 48 && spare > 200))
  }
  return (
    <SheetFrameBlock sheetKey={panelKey} defaultWidth={1180} minWidth={520} onClose={onClose} ariaLabel={title} aside={aside ?? (path.length > 1 ? <RecordPanelPathBlock path={path} levelWords={levelWords} /> : undefined)}>
      {/* The app's own sheet header: plain, on the page's background, no colour band and no letter face. */}
      <header className={cn('shrink-0 border-b border-border/40 px-8 pt-3 transition-[padding] duration-200 ease-out sm:px-14', folded ? 'pb-3' : 'pb-5')}>
        <div className="-mx-1.5 flex min-h-8 items-center gap-3">
          {onBack
            ? <button type="button" onClick={onBack} className="flex shrink-0 items-center gap-0.5 rounded-md py-1 pl-0.5 pr-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><ChevronLeft aria-hidden className="h-4 w-4" />Back</button>
            : null}
          {/* The folded title: the box's colour and its name, on one line. */}
          <div aria-hidden={!folded} className={cn('flex min-w-0 flex-1 items-center gap-2 px-1.5 transition-opacity duration-200', folded ? 'opacity-100' : 'pointer-events-none opacity-0')}>
            <span aria-hidden className={cn('h-2.5 w-2.5 shrink-0 rounded-[3px] ring-1 ring-foreground/15', fillClass(fill))} />
            <span className="truncate text-[14px] font-semibold tracking-tight first-letter:uppercase">{title}</span>
            {subtitle && <span className="hidden shrink-0 text-[12px] text-muted-foreground sm:inline">{subtitle}</span>}
          </div>
          <SheetCloseButtonBlock onClose={onClose} className="shrink-0 hover:bg-muted" />
        </div>
        {/* The open title folds away (height and fade together) once the body scrolls. */}
        <div className={cn('grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out', folded ? 'mt-0 grid-rows-[0fr] opacity-0' : 'mt-2 grid-rows-[1fr] opacity-100')}>
          <div className="min-h-0 overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
              <span aria-hidden className={cn('h-2.5 w-2.5 rounded-[3px] ring-1 ring-foreground/15', fillClass(fill))} />
              <span>{kind}</span>
              {state}
              {date && <span className="ml-auto">{date}</span>}
            </div>
            <h2 className="mt-1 max-w-[60ch] text-balance break-words text-2xl font-semibold leading-tight tracking-tight first-letter:uppercase">{title}</h2>
            {subtitle && <p className="mt-1 max-w-[70ch] text-[14px] text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        {tabs && <div className={cn('mt-5', folded ? '-mb-3' : '-mb-5')}>{tabs}</div>}
      </header>
      <div ref={body} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1200px] space-y-8 px-8 pb-16 pt-8 sm:px-14">{children}</div>
      </div>
    </SheetFrameBlock>
  )
}
