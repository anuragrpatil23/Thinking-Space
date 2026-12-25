import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { CircleDashed, Contrast } from 'lucide-react'
import { setScienceLookBlock, useScienceLookBlock, type ScienceLookBlock } from '@/components/lego_blocks/hooks/units/useScienceLookBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { DataTableBlock } from '@/components/lego_blocks/units/ui/DataTableBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { SCIENCE_ROUND_CLASS_BLOCK, SCIENCE_SUBTITLE_CLASS_BLOCK, SCIENCE_TITLE_CLASS_BLOCK, ScienceFootBlock, ScienceHeadBlock, SciencePictureOrRowsBlock } from '@/components/lego_blocks/units/ui/ScienceHeadBlock'
import type { ScienceTurnBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { copyTextToClipboardBlock } from '@/services/lego_blocks/units/clipboardBlock'
import { copyChartPictureBlock } from '@/services/lego_blocks/units/chartPictureBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { CARD_TAB_CLASS_BLOCK, WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { scienceTipPlaceBlock, type ScienceSpotBlock } from '@/services/lego_blocks/units/scienceTipPlaceBlock'
import { cn } from '@/lib/utils'
import '@/themes/science.css'

/** As the tabs over the shared table: part of the card, drawn before it. */
const TAB = 'flex h-[38px] min-w-0 items-center gap-0.5 px-2 text-muted-foreground'
const LOOKS: Array<{ key: ScienceLookBlock; label: string }> = [{ key: 'plain', label: 'Plain' }, { key: 'paper', label: 'Graph paper' }, { key: 'night', label: 'Night' }]

/** One choice in the chart's left tab, as the views over a table are. */
export function ScienceChoiceBlock({ on, menu = false, onClick, children }: { on?: boolean; menu?: boolean; onClick: (anchor: HTMLButtonElement) => void; children: ReactNode }) {
  return (
    <Button type="button" square size="sm" aria-pressed={on} aria-haspopup={menu ? 'menu' : undefined} onClick={event => onClick(event.currentTarget)} className="w-auto px-2.5 text-body font-normal aria-pressed:bg-foreground/[0.06] aria-pressed:font-medium aria-pressed:text-foreground">
      {children}
    </Button>
  )
}

export interface ScienceNumbersBlock { headings: readonly string[]; rows: ReadonlyArray<ReadonlyArray<string | number | null>> }

/** From this width the names stand beside the lines; narrower, under them. */
const NARROW = 560

/**
 * What stands round every scientific chart: its title, what the marks mean,
 * and two tabs that are part of its card: how it is drawn at the left; at the
 * right its picture or its numbers, what it is drawn on, and copying.
 */
export function ScienceFrameBlock({ title, subtitle, note, options, numbers, bare = false, choices, fills = false, turn, tall, className, children }: {
  title?: string
  subtitle?: string
  note: ReactNode
  options?: ReactNode
  /** Everything drawn, as a table: worked out only when asked for. */
  numbers: () => ScienceNumbersBlock
  bare?: boolean | 'titled'
  /** The page's own choices, in a row under the title and over the chart. */
  choices?: ReactNode
  /** The picture takes the height its parent has. */
  fills?: boolean
  /** On a page's own card: the picture turns into the page's own table. */
  turn?: ScienceTurnBlock
  /** The picture's height, which the table keeps. */
  tall?: number
  className?: string
  /** Draws at this width. Nothing is drawn before the width is known. */
  children: (width: number, isNarrow: boolean) => ReactNode
}) {
  const look = useScienceLookBlock()
  const [isTable, setIsTable] = useState(false)
  const [menu, setMenu] = useState<'look' | 'copy' | null>(null)
  const lookButton = useRef<HTMLButtonElement>(null)
  const copyButton = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const own = box.current
    if (!own) return
    const measure = () => setWidth(Math.floor(own.clientWidth - Number.parseFloat(getComputedStyle(own).paddingLeft || '0') * 2))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(own)
    return () => observer.disconnect()
  }, [isTable, turn?.isTable, look])
  const close = useCallback(() => setMenu(null), [])
  const copied = (what: Promise<void>, words: string) => { void what.then(() => showTabNoticeBlock({ text: words, tone: 'good' })).catch((error: unknown) => showTabErrorNoticeBlock('It could not be copied', error)) }
  const entries: ContextMenuEntryBlock[] = menu === 'look'
    ? LOOKS.map(one => ({ key: one.key, label: one.label, checked: one.key === look, onClick: () => setScienceLookBlock(one.key) }))
    : [
        { key: 'picture', label: 'Copy the picture', disabled: isTable, onClick: () => { const drawn = box.current?.querySelector('svg'); if (drawn) copied(copyChartPictureBlock(drawn, title, subtitle), 'Picture copied') } },
        { key: 'numbers', label: 'Copy the numbers', onClick: () => { const { headings, rows } = numbers(); copied(copyTextToClipboardBlock([headings, ...rows].map(row => row.map(cell => cell ?? '').join('\t')).join('\n')), 'Numbers copied') } },
      ]
  const hasLeft = Boolean(options) && !isTable
  // Narrow, there is no room for two tabs side by side: they are the head of the card.
  const isNarrow = width > 0 && width < NARROW
  const picture = <div ref={box} data-look={look} className={cn('ltm-science relative', fills && 'min-h-0 flex-1')}>{width > 0 && children(width, isNarrow)}</div>
  if (bare === 'titled') {
    return (
      <figure className={cn('min-w-0', fills && 'flex flex-col', className)}>
        {title && <ScienceHeadBlock title={title} subtitle={subtitle} choices={choices} turn={turn} className={choices || turn ? 'mb-2' : 'mb-3'} />}
        {turn?.isTable ? <div className="min-w-0 overflow-y-auto" style={{ height: tall }}>{turn.table}</div> : picture}
        {!turn?.isTable && <ScienceFootBlock notes={[note]} className="mt-3" />}
      </figure>
    )
  }
  if (bare) return <figure className={cn('min-w-0', fills && 'flex flex-col', className)}>{picture}</figure>
  return (
    <figure className={cn('min-w-0', className)}>
      <div data-not-text="" className={cn('flex flex-wrap items-end gap-x-4 text-body', isNarrow && [CARD_TAB_CLASS_BLOCK, 'pt-1'])}>
        {hasLeft && <div className={cn(TAB, 'overflow-x-auto [scrollbar-width:none]', !isNarrow && CARD_TAB_CLASS_BLOCK)}>{options}</div>}
        <div className={cn(TAB, 'ml-auto', !isNarrow && CARD_TAB_CLASS_BLOCK)}>
          <SciencePictureOrRowsBlock isRows={isTable} rows="Numbers" onTurn={setIsTable} />
          <span aria-hidden className="mx-1.5 h-4 w-px shrink-0 bg-border" />
          <IconButtonBlock ref={lookButton} icon={Contrast} label="Drawn on" aria-haspopup="menu" aria-expanded={menu === 'look'} onClick={() => setMenu(now => (now === 'look' ? null : 'look'))} className={SCIENCE_ROUND_CLASS_BLOCK} />
          <IconButtonBlock ref={copyButton} icon={APP_ICONS.copy} label="Copy" aria-haspopup="menu" aria-expanded={menu === 'copy'} onClick={() => setMenu(now => (now === 'copy' ? null : 'copy'))} className={SCIENCE_ROUND_CLASS_BLOCK} />
          {menu && <ContextMenuBlock entries={entries} position={menu === 'look' ? lookButton : copyButton} align="end" onClose={close} />}
        </div>
      </div>
      <div className={cn(WORKSPACE_PANEL_CLASS_BLOCK, 'relative rounded-tr-none px-5 pb-3 pt-4', (hasLeft || isNarrow) && 'rounded-tl-none')}>
        {(title || subtitle) && (
          <figcaption className="mb-4 text-balance text-center">
            {title && <p className={SCIENCE_TITLE_CLASS_BLOCK}>{title}</p>}
            {subtitle && <p className={SCIENCE_SUBTITLE_CLASS_BLOCK}>{subtitle}</p>}
          </figcaption>
        )}
        {choices && <div data-not-text="" className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">{choices}</div>}
        {isTable ? <Numbers of={numbers()} /> : picture}
        {!isTable && note && <p className="mt-2.5 max-w-[80ch] text-label leading-relaxed text-muted-foreground">{note}</p>}
      </div>
    </figure>
  )
}

interface NumberRow { key: string; cells: ReadonlyArray<string | number | null> }
function Numbers({ of: { headings, rows } }: { of: ScienceNumbersBlock }) {
  if (rows.length === 0) return <p className="flex items-center justify-center gap-2 py-10 text-body text-muted-foreground"><CircleDashed aria-hidden className="h-4 w-4" />No numbers yet</p>
  return (
    <DataTableBlock
      bare
      dense
      tools={false}
      layoutId={false}
      maxHeight={440}
      rows={rows.map((cells, at) => ({ key: String(at), cells }))}
      rowKey={row => row.key}
      columns={headings.map((heading, at) => ({ key: `${at}`, header: heading, align: at === 0 ? undefined : 'right' as const, value: (row: NumberRow) => row.cells[at], cell: (row: NumberRow) => row.cells[at] ?? '–', className: 'tabular-nums' }))}
    />
  )
}

export interface ScienceTipRowBlock { key: string; color?: string; name: string; value: string; more?: string; on?: boolean }

/**
 * What the pointer is over, beside it and never on it, where it covers least of
 * `way`: the lines, dots and names there. What is in `never` stays in sight. It
 * keeps the widest size it has had, so that it does not tremble as the figures
 * change, and its side until that is clearly the worse one. It may stand over the
 * chart's own title and choices, which nobody reads with the pointer in the plot;
 * on a phone it stands there across the whole width, and never over the plot.
 */
export function ScienceTipBlock({ x, y, edge, floor = Infinity, roof, spans = false, way, never, title, side, rows }: { x: number; y: number; /** How far right it may reach. */ edge: number; /** How far down. */ floor?: number; /** Where the plot begins. */ roof?: number; /** On a narrow picture: over the plot, as wide as the picture. */ spans?: boolean; way?: readonly ScienceSpotBlock[]; never?: readonly ScienceSpotBlock[]; title: ReactNode; side?: string; rows: readonly ScienceTipRowBlock[] }) {
  const own = useRef<HTMLDivElement>(null)
  const was = useRef<string | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  /** How far the chart's title and choices reach over the picture; the card has a little air over them. */
  const [head, setHead] = useState(0)
  useLayoutEffect(() => {
    const [figure, picture] = [own.current?.closest('figure'), own.current?.offsetParent]
    if (figure && picture) setHead(Math.max(0, picture.getBoundingClientRect().top - figure.getBoundingClientRect().top))
  }, [])
  useLayoutEffect(() => {
    const element = own.current
    if (element) setSize(was => (element.offsetWidth > was.width || element.offsetHeight !== was.height ? { width: Math.max(was.width, element.offsetWidth), height: element.offsetHeight } : was))
  }, [title, side, rows])
  const { key, x: left, y: top } = scienceTipPlaceBlock({ at: { x, y }, size, within: { x0: 0, x1: edge, y0: head > 0 ? -head - 16 : 0, y1: floor }, roof, way, never, was: was.current })
  // Before it has been measured it has no place yet.
  useLayoutEffect(() => { if (size.width > 0) was.current = key }, [key, size.width])
  const isOverHead = spans && roof !== undefined && head >= 40
  return (
    <div ref={own} aria-hidden style={isOverHead ? { transform: `translateY(${roof - size.height}px)`, width: '100%' } : { transform: `translate(${left}px, ${top}px)`, minWidth: Math.max(150, size.width) }} className="pointer-events-none absolute left-0 top-0 z-10 w-max rounded-panel bg-popover px-3 py-2 text-label tabular-nums text-popover-foreground shadow-lg">
      <div className="flex justify-between gap-4 text-muted-foreground"><span className="min-w-0 flex-1">{title}</span>{side && <span>{side}</span>}</div>
      {rows.length > 0 && (
        <div className="-mx-1.5 mt-1 grid grid-cols-[minmax(0,1fr)_auto_auto]">
          {rows.map(row => (
            <div key={row.key} className={cn('col-span-3 grid grid-cols-subgrid items-center rounded-control px-1.5 py-[3px]', row.on && 'bg-foreground/[0.06]')}>
              <span className="flex items-center gap-2 whitespace-nowrap pr-4">{row.color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: row.color }} />}{row.name}</span>
              <span className="text-right font-semibold">{row.value}</span>
              <span className="pl-1.5 text-right text-muted-foreground">{row.more}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
