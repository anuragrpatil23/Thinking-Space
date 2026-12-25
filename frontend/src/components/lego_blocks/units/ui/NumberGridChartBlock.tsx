import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { useTabChoiceBlock } from '@/components/lego_blocks/hooks/useTabChoiceBlock'
import { useElementSizeBlock } from '@/components/lego_blocks/hooks/shared/useElementSizeBlock'
import { useScienceLookBlock } from '@/components/lego_blocks/hooks/units/useScienceLookBlock'
import ContextMenuBlock from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { ScienceChartBlock } from '@/components/lego_blocks/units/ui/ScienceChartBlock'
import { SCIENCE_ROUND_CLASS_BLOCK, SCIENCE_TITLE_CLASS_BLOCK, ScienceFootBlock, SciencePictureOrRowsBlock } from '@/components/lego_blocks/units/ui/ScienceHeadBlock'
import { ScienceToolsBlock } from '@/components/lego_blocks/units/ui/ScienceToolsBlock'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { chartColorBlock, chartPieceBlock, chartPieceLineBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import {
  numberGridChangeBlock, numberGridComparedBlock, numberGridEndedBlock, whyNotNumberGridChartBlock,
  type NumberGridChartKindBlock, type NumberGridChartPlaceBlock, type NumberGridChartRowBlock, type NumberGridChartSectionBlock,
} from '@/services/lego_blocks/units/numberGridChartBlock'
import { cn } from '@/lib/utils'

/** How many rows have a colour of their own; from there on they come again, broken. */
const HUES = 8
const INK = { light: '#3a3a3c', dark: '#e5e5ea' }

const drawing = (path: ReactNode) => function KindIcon({ className }: { className?: string }) {
  return <svg aria-hidden viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">{path}</svg>
}
const KINDS: Array<{ kind: NumberGridChartKindBlock; label: string; icon: ReturnType<typeof drawing> }> = [
  { kind: 'lines', label: 'Lines', icon: drawing(<path d="M2.5 14.5 7.5 8l4 3.5 6-7" />) },
  { kind: 'compare', label: 'Comparison', icon: drawing(<path d="M3 5h9M3 10h14M3 15h6" strokeWidth={2.4} />) },
  { kind: 'many', label: 'Many small', icon: drawing(<path d="m2.5 7 2.5-3 3 1.5M12 7l2.5-1L17.5 3.5M2.5 16l2.5-1 3-2.5M12 13l2.5 2.5 3 .5" />) },
  { kind: 'stack', label: 'Stacked', icon: drawing(<path d="M4 16.5v-6M4 7.5v-2M10 16.5v-8M10 5.5v-2M16 16.5V12M16 9V7" strokeWidth={2.6} strokeLinecap="butt" />) },
]

export interface NumberGridChartBlock {
  /** This table's own name, such as `f9-statements`: how its chart is drawn is kept under it, on this device. */
  id: string
  /** How an amount is written, on the axis and beside a mark. */
  format: (value: number) => string
  /** What is measured, over the axis: "US dollars", "Accuracy". */
  measure?: string
  /** What the columns are: "Year". */
  across?: string
  /** The page's own controls. They stand in one row with the chart's. */
  choices?: ReactNode
  /** The columns run from new to old; a chart runs from old to new. */
  isNewestFirst?: boolean
}

interface PictureProps { kind: NumberGridChartKindBlock; section: NumberGridChartSectionBlock; places: NumberGridChartPlaceBlock[]; chart: NumberGridChartBlock; isDark: boolean; /** No room for long words beside a bar. */ isNarrow: boolean }

const hueOf = (at: number, isDark: boolean) => ({ color: chartColorBlock(chartPieceLineBlock(at % HUES), isDark), dash: at < HUES ? undefined : '7 4' })

function linesOf({ section, places, isDark }: PictureProps, isWhole: boolean) {
  return section.rows.map((row, at) => ({
    row,
    line: { name: row.name, hue: hueOf(at, isDark), points: row.values.flatMap((value, x) => (value === null || (isWhole && places[x].part) ? [] : [{ x, value, ...(places[x].part ? { apart: `${places[x].part}, not a whole one` } : {}) }])) },
  }))
}

/** In a pile only as many pieces as there are colours; what is past them stands on top, together. */
function pileOf(rows: NumberGridChartRowBlock[]): NumberGridChartRowBlock[] {
  if (rows.length <= HUES) return rows
  const rest = rows.slice(HUES - 1)
  return [...rows.slice(0, HUES - 1), { key: '#rest', name: `${rest.length} others`, values: rest[0].values.map((_, at) => (rest.every(row => row.values[at] === null) ? null : rest.reduce((sum, row) => sum + (row.values[at] ?? 0), 0))) }]
}

function Picture(own: PictureProps) {
  const { kind, section, places, chart, isDark, isNarrow } = own
  const say = chart.format
  // On an axis "$40B", where a cell says "$40.0B"
  const measure = { name: chart.measure ?? 'Amount', format: (value: number) => say(value).replace(/\.0+(?=\D*$)/, '') }
  const title = section.name
  if (kind === 'lines') {
    const lastPart = places.findIndex(place => place.part)
    const x = { name: chart.across ?? 'Column', isWhole: true, places: places.map((place, at) => ({ at, label: place.name, under: place.part, afterBreak: at === lastPart && at > 0 })) }
    return <ScienceChartBlock kind="lines" bare title={title} x={x} y={measure} lines={linesOf(own, false).map(one => one.line)} />
  }
  if (kind === 'many') {
    const whole = places.reduce((found, place, at) => (place.part ? found : at), 0)
    const charts = linesOf(own, true).filter(({ line }) => line.points.length > 0).map(({ row, line }) => { const ended = numberGridEndedBlock(row, places); return { name: row.name, note: ended ? `to ${ended}` : undefined, lines: [line] } })
    // From the first year that any of them has: before it all of them would be empty
    const first = Math.min(whole, ...charts.map(one => one.lines[0].points[0].x))
    const x = { name: chart.across ?? 'Column', isWhole: true, range: [first, whole] as const, format: (at: number) => places[at]?.name ?? '' }
    return <ScienceChartBlock kind="many" bare title={title} x={x} y={measure} charts={charts} />
  }
  if (kind === 'stack') {
    const pile = pileOf(section.rows)
    return <ScienceChartBlock kind="bars" bare layout="stack" isTime title={title} measure={measure} say={say} series={pile.map((row, at) => ({ key: row.key, name: row.name, color: chartPieceBlock(at) }))} rows={places.map((place, at) => ({ key: place.key, name: place.part ? `${place.name}, ${place.part}` : place.name, values: pile.map(row => row.values[at]) }))} />
  }
  const two = numberGridComparedBlock(places)!
  return (
    <ScienceChartBlock
      kind="bars" bare layout="stack" isLying title={title} measure={measure} say={say}
      marks={{ color: chartColorBlock(INK, isDark), words: places[two.then].name }}
      series={[{ key: 'now', name: places[two.now].name }]}
      rows={section.rows.flatMap((row, at) => {
        const [now, then] = [row.values[two.now], row.values[two.then]]
        return now === null && then === null ? [] : [{ key: row.key, name: row.name, color: chartPieceBlock(at % HUES), values: [now], ...(then === null ? {} : { mark: { value: then, words: `${places[two.then].name}: ${say(then)}` } }), // New is what no column before it has; one that was only left out there is not
          note: then === null && row.values.slice(0, two.then).some(value => value !== null) ? `none in ${places[two.then].name}` : numberGridChangeBlock(then, now, say, isNarrow) }]
      })}
    />
  )
}

/** What the marks mean, for what is really drawn. */
function wordsOf({ kind, section, places }: PictureProps): string {
  const part = places.find(place => place.part)
  const ended = section.rows.flatMap((row) => { const last = numberGridEndedBlock(row, places); return last ? [`${row.name} ends in ${last}`] : [] })
  const two = kind === 'compare' ? numberGridComparedBlock(places) : null
  return [
    two && `Bar: ${places[two.now].name}. Upright mark: ${places[two.then].name}.`,
    kind === 'many' && 'All on the same scale, so heights compare.',
    part && (kind === 'lines' ? `Rings: ${part.name} so far, ${part.part}, so they are not joined to the lines.` : kind === 'stack' ? `${part.name} has only ${part.part} so far.` : `${part.name} is left out: it has only ${part.part} so far.`),
    ended.length > 0 && ended.length < 4 && kind !== 'stack' && `${ended.join('; ')}: it was not reported after that.`,
  ].filter(Boolean).join(' ')
}

/** The chart's title. Where the grid has more than one section it is a menu of them. */
function Title({ sections, section, onSection }: { sections: NumberGridChartSectionBlock[]; section: NumberGridChartSectionBlock; onSection: (key: string) => void }) {
  const [isOpen, setIsOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => setIsOpen(false), [])
  if (sections.length < 2) return <h3 className={cn(SCIENCE_TITLE_CLASS_BLOCK, 'text-balance text-center')}>{section.name}</h3>
  return (
    <h3 className="text-center">
      <button ref={button} type="button" aria-haspopup="menu" aria-expanded={isOpen} title="Show other rows of the table" onClick={() => setIsOpen(now => !now)} className={cn(SCIENCE_TITLE_CLASS_BLOCK, FOCUS_RING_CLASS_BLOCK, 'ltm-touch-reach inline-flex max-w-full items-center gap-1 rounded-control px-2 py-0.5 hover:bg-foreground/[0.04]')}>
        <span className="text-balance">{section.name}</span><ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      {isOpen && <ContextMenuBlock position={button} onClose={close} entries={sections.map(one => ({ key: one.key, label: one.name, checked: one.key === section.key, onClick: () => onSection(one.key) }))} />}
    </h3>
  )
}

/**
 * A grid of figures with its chart: one row over both, the page's own controls at the left; at the right how it is
 * drawn, the table or the chart, and the chart's own two buttons. One section of the grid is drawn at a time.
 */
export function NumberGridTurnedBlock({ chart, sections, places, children }: { chart: NumberGridChartBlock; sections: NumberGridChartSectionBlock[]; places: NumberGridChartPlaceBlock[]; /** The grid itself. */ children: ReactNode }) {
  const [isChart, setIsChart] = useState(false)
  const [asked, setAsked] = useState<string | null>(null)
  const [liked, setLiked] = useTabChoiceBlock<NumberGridChartKindBlock>(`ltm-grid-chart:${chart.id}`, 'lines', KINDS.map(one => one.kind))
  const { hostRef, isDark: isNight } = useDarkModeClassBlock<HTMLDivElement>()
  const isDark = useScienceLookBlock() === 'night' || isNight
  const box = useRef<HTMLDivElement>(null)
  const { width } = useElementSizeBlock(hostRef)
  const section = sections.find(one => one.key === asked) ?? sections[0]
  const whyNot = useMemo(() => new Map(KINDS.map(({ kind }) => [kind, section ? whyNotNumberGridChartBlock(kind, section, places) : 'No amounts to draw'])), [section, places])
  const kind = whyNot.get(liked) ? KINDS.find(one => !whyNot.get(one.kind))?.kind : liked
  const shows = isChart && section && kind
  const own = shows ? { kind, section, places, chart, isDark, isNarrow: width > 0 && width < 560 } : null
  const numbers = () => ({
    headings: [section?.name ?? '', ...places.map(place => (place.part ? `${place.name} (${place.part})` : place.name))],
    rows: (section?.rows ?? []).map(row => [row.name, ...row.values]),
  })
  const tools = section && kind && (
    <>
      {KINDS.map(({ kind: one, label, icon }) => {
        const why = whyNot.get(one)
        return <IconButtonBlock key={one} icon={icon} label={why ? `${label}: ${why}` : label} aria-pressed={Boolean(shows) && one === kind} aria-disabled={why ? true : undefined} onClick={() => { if (why) return; setLiked(one); setIsChart(true) }} className={cn(SCIENCE_ROUND_CLASS_BLOCK, why && 'opacity-35')} />
      })}
      <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-border max-sm:mx-0" />
      {/* On a phone the row is full: there a kind that is pressed is the way to the chart */}
      <span className="flex items-center gap-0.5 max-sm:gap-0 max-sm:[&>*:last-child]:hidden"><SciencePictureOrRowsBlock isRows={!shows} rows="Table" onTurn={rows => setIsChart(!rows)} /></span>
      <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-border max-sm:mx-0" />
      <ScienceToolsBlock box={box} title={section.name} numbers={numbers} noPicture={shows ? undefined : 'The table is shown, not the chart'} />
    </>
  )
  return (
    <div ref={hostRef} className="min-w-0">
      {/* Breaks once at most: the page's controls slide sideways where they alone are too wide. */}
      <div data-not-text="" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {chart.choices && <div className="-m-1 flex min-w-0 max-w-full items-center gap-2.5 overflow-x-auto p-1 [scrollbar-width:none] [&>*]:shrink-0">{chart.choices}</div>}
        {tools && <div className="-mr-2 ml-auto flex shrink-0 items-center gap-0.5 text-muted-foreground max-sm:-ml-2 max-sm:w-[calc(100%+1rem)] max-sm:shrink max-sm:justify-between max-sm:gap-0 max-sm:[&_button]:aspect-square max-sm:[&_button]:h-auto max-sm:[&_button]:min-w-0 max-sm:[&_button]:shrink">{tools}</div>}
      </div>
      {own ? (
        <figure className="min-w-0">
          <Title sections={sections} section={own.section} onSection={setAsked} />
          <div ref={box} className="mt-3"><Picture key={`${own.kind}|${own.section.key}`} {...own} /></div>
          <ScienceFootBlock notes={[wordsOf(own)]} className="mt-3" />
        </figure>
      ) : children}
    </div>
  )
}
