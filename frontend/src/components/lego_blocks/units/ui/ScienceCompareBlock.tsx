import { useMemo, useState, type KeyboardEvent } from 'react'
import { useSlidingScalesBlock } from '@/components/lego_blocks/hooks/units/useSlidingScalesBlock'
import { ScienceAxisXBlock, ScienceDotMarkBlock, ScienceNeedleBlock, scienceNumberBlock, SciencePillBlock, ScienceRiseBlock } from '@/components/lego_blocks/units/ui/ScienceAxesBlock'
import type { ScienceCompareBlock as Props } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartDecimalsBlock, chartScaleBlock, type ChartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import { chartHalfIntervalBlock, type ChartEstimateBlock } from '@/services/lego_blocks/units/chartStatsBlock'
import { SCIENCE_BASE_BLOCK, scienceDecimalsBlock, type ScienceComparedRowBlock } from '@/services/lego_blocks/units/scienceReadBlock'

export type ScienceSortBlock = 'given' | 'name' | 'amount'
export interface ScienceCompareStateBlock { base: string | null; isDifference: boolean; sort: ScienceSortBlock }

const ROW = 36
/** On a phone a long name stands over its marks. */
const STACKED = 54
const HEADING = 34
const TOP = 34
const HIGHER = 'var(--science-1)'
const LOWER = 'var(--science-2)'

/** How the amounts of a comparison are written: a share as a percentage, others with as many decimals as they take. */
export function scienceCompareWordsBlock(props: Props, amounts: ReadonlyArray<ChartEstimateBlock | null>) {
  const isShare = props.rows.some(row => row.of) && props.rows.every(row => row.of || row.none || row.value === null || row.value === undefined)
  const decimals = scienceDecimalsBlock(amounts)
  const fine = isShare && props.rows.every(row => !row.of || row.of >= 1000) ? 1 : 0
  const plain = (value: number) => (isShare ? scienceNumberBlock(value * 100, fine) : props.measure.format?.(value) ?? scienceNumberBlock(value, decimals))
  return {
    isShare,
    say: (value: number) => `${plain(value)}${isShare ? '%' : ''}`,
    /** Without the unit: beside a figure that has it, or a difference in points. */
    plain,
    signed: (value: number) => { const said = plain(Math.abs(value)); return /[1-9]/.test(said) ? `${value > 0 ? '+' : '−'}${said}` : said },
  }
}

const half = (amount: ChartEstimateBlock) => (amount.high - amount.low) / 2
/** Beside the amount: what a share is a share of, else how sure one is. */
const besideOf = ({ row, amount }: ScienceComparedRowBlock, words: Words) => (!amount ? '' : row.of ? `${row.value!.toLocaleString('en-US')} of ${row.of.toLocaleString('en-US')}` : half(amount) > 0 ? `±${words.plain(half(amount))}` : '')

type Words = ReturnType<typeof scienceCompareWordsBlock>
const pressed = (press: () => void) => ({
  role: 'button',
  tabIndex: 0,
  onClick: press,
  onKeyDown: (event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); press() } },
})

/** The rows under their groups, in the order asked for, and where each stands. */
function laidOut(rows: readonly ScienceComparedRowBlock[], sort: ScienceSortBlock, tall: number) {
  const tops = new Map<string, number>()
  let y = TOP
  const groups = [...new Set(rows.map(one => one.row.group ?? ''))].map((name) => {
    const own = rows.filter(one => (one.row.group ?? '') === name)
    if (sort === 'name') own.sort((a, b) => a.row.name.localeCompare(b.row.name, undefined, { numeric: true }))
    if (sort === 'amount') own.sort((a, b) => (b.amount?.value ?? -Infinity) - (a.amount?.value ?? -Infinity))
    const at = y
    if (name) y += HEADING
    const start = y
    for (const one of own) { tops.set(one.row.key, y); y += tall }
    const end = y
    if (name) y += 6
    return { name, rows: own, at, start, end }
  })
  return { tops, groups, bottom: y + 8 }
}

/** What a row draws: its amount, or its difference from the baseline. */
const drawnOf = (one: ScienceComparedRowBlock, isDifference: boolean): ChartEstimateBlock | null => (!isDifference ? one.amount : one.isBase ? { value: 0, low: 0, high: 0 } : one.difference)

/** Its runs: as they are, or each less the same run of the baseline. */
function runsOf(one: ScienceComparedRowBlock, rows: readonly ScienceComparedRowBlock[], isDifference: boolean, isPaired: boolean): readonly number[] {
  if (!one.row.runs) return []
  if (!isDifference) return one.row.runs
  const from = rows.find(other => other.isBase && other.row.group === one.row.group)?.row.runs
  return !from || one.isBase || from.length !== one.row.runs.length || !isPaired ? [] : one.row.runs.map((run, at) => run - from[at])
}

interface Columns { /** A row's height, and where in it the marks stand. */ tall: number; middle: number; isStacked: boolean; left: number; amount: number; difference: number | null; width: number }

/** One thing compared: every run, both intervals, the amount in figures and how far it is from the baseline. */
function Row({ one, top, amount, runs, x, columns, words, hasDifference, isDifference, isNarrow, onPick, onOn }: { one: ScienceComparedRowBlock; top: number; amount: ChartEstimateBlock | null; runs: readonly number[]; x: ChartScaleBlock; columns: Columns; words: Words; hasDifference: boolean; isDifference: boolean; isNarrow: boolean; onPick: () => void; onOn: () => void }) {
  const { row, isBase, isDifferent, difference } = one
  const color = !hasDifference ? HIGHER : isBase || !isDifferent ? SCIENCE_BASE_BLOCK : difference!.value > 0 ? HIGHER : LOWER
  const { middle, tall } = columns
  const inner = amount && chartHalfIntervalBlock(amount)
  const ink = { fill: 'var(--science-ink)', fontSize: 12.5 }
  return (
    <g {...pressed(onPick)} className="science-press science-slides" style={{ transform: `translateY(${top}px)` }} onFocus={onOn} onPointerEnter={onOn} aria-label={`${row.name}${row.group ? `, ${row.group}` : ''}: ${one.amount ? `${words.say(one.amount.value)}, 95% interval ${words.say(one.amount.low)} to ${words.say(one.amount.high)}` : row.none ?? 'nothing'}`}>
      {row.isPicked && <rect x={0} y={2} width={columns.width} height={tall - 4} rx={8} style={{ fill: 'var(--science-1)', opacity: 0.09 }} />}
      <rect className="science-wash" x={0} y={0} width={columns.width} height={tall} rx={8} />
      <text className={columns.isStacked ? 'science-over' : undefined} x={columns.isStacked ? 0 : columns.left - 14} y={columns.isStacked ? 18 : middle + 4} textAnchor={columns.isStacked ? 'start' : 'end'} style={{ ...ink, fontWeight: isBase ? 700 : 500 }}>{row.name}</text>
      {!amount && <text x={columns.left + 12} y={middle + 4} style={{ fontStyle: 'italic' }}>{row.none ?? (isDifference ? 'nothing to compare with' : 'no amount')}</text>}
      {runs.map((run, at) => <circle key={at} cx={x(run)} cy={middle + ((at * 7) % 12) - 5.5} r={1.9} style={{ fill: color, opacity: 0.3 }} />)}
      {amount && inner && amount.high > amount.low && (
        <>
          <path className="science-line" d={`M${x(amount.low)} ${middle}H${x(amount.high)}`} style={{ stroke: color, strokeWidth: 2 }} />
          <path className="science-line" d={`M${x(inner[0])} ${middle}H${x(inner[1])}`} style={{ stroke: color, strokeWidth: 6 }} />
        </>
      )}
      {amount && <ScienceDotMarkBlock x={x(amount.value)} y={middle} color={color} size={5} isHollow={hasDifference && !isDifferent && !isBase} />}
      {one.amount && <text x={columns.amount} y={middle + 4} textAnchor="end" style={{ ...ink, fontWeight: 600 }}>{isNarrow && isDifference ? (difference ? words.signed(difference.value) : '–') : words.say(one.amount.value)}</text>}
      {!isNarrow && <text x={columns.amount + 6} y={middle + 4}>{besideOf(one, words)}</text>}
      {columns.difference !== null && isBase && <text x={columns.width - 4} y={middle + 4} textAnchor="end">compared with</text>}
      {columns.difference !== null && difference && (
        <>
          <text x={columns.difference} y={middle + 4} textAnchor="end" style={{ ...ink, fill: isDifferent ? ink.fill : undefined, fontWeight: isDifferent ? 600 : 400 }}>{words.signed(difference.value)}</text>
          {one.hasInterval && <text x={columns.difference + 6} y={middle + 4}>±{words.plain(half(difference))}</text>}
        </>
      )}
    </g>
  )
}

const isReachApart = (x: ChartScaleBlock, { low, high }: ChartEstimateBlock) => x(high) - x(low) > 64

/** The row under the pointer, down to the axis: where its interval begins and ends. */
function Reach({ amount, x, count, from, bottom, words, isDifference }: { amount: ChartEstimateBlock; x: ChartScaleBlock; count: number; from: number; bottom: number; words: Words; isDifference: boolean }) {
  if (amount.high <= amount.low) return null
  const say = isDifference ? words.signed : words.say
  const ends = [amount.low, amount.high]
  return (
    <g pointerEvents="none">
      {ends.map(value => (
        <g key={value}>
          <ScienceNeedleBlock x={x(value)} top={from} bottom={bottom} />
          <ScienceRiseBlock scale={x} axis="x" count={count} at={x(value)} edge={bottom} />
        </g>
      ))}
      {isReachApart(x, amount) ? ends.map(value => <SciencePillBlock key={value} x={x(value)} y={bottom + 27} words={say(value)} />) : <SciencePillBlock x={x(amount.value)} y={bottom + 27} words={`${isDifference ? say(amount.low) : words.plain(amount.low)} to ${say(amount.high)}`} />}
    </g>
  )
}

/** A heading that sorts, and says so. */
function SortHeading({ label, x, isOn, onClick }: { label: string; x: number; isOn: boolean; onClick: () => void }) {
  return (
    <g className="science-press" {...pressed(onClick)} aria-pressed={isOn} aria-label={`Sort by ${label}`}>
      <rect className="science-wash" x={x - label.length * 6.4 - 22} y={4} width={label.length * 6.4 + 30} height={24} rx={7} />
      <text x={x} y={20} textAnchor="end" style={{ fontWeight: 500 }}>{label}{isOn ? ' ↓' : ''}</text>
    </g>
  )
}

/** A row for each thing compared: every run, the interval, and how far it is from the baseline of its group. */
export function ScienceComparePictureBlock({ width, isNarrow, props, rows, state, change }: {
  width: number
  isNarrow: boolean
  props: Props
  rows: readonly ScienceComparedRowBlock[]
  state: ScienceCompareStateBlock
  change: (patch: Partial<ScienceCompareStateBlock>) => void
}) {
  const { measure, rowWord = 'Name', isPaired = false, onPick } = props
  const { base, isDifference, sort } = state
  const [on, setOn] = useState<string | null>(null)
  const words = useMemo(() => scienceCompareWordsBlock(props, rows.map(one => one.amount)), [props, rows])
  const longest = Math.max(...rows.map(one => one.row.name.length), rowWord.length) * 7 + 26
  const isStacked = isNarrow && longest > width * 0.34
  const tall = isStacked ? STACKED : ROW
  const middle = isStacked ? 36 : ROW / 2
  const { tops, groups, bottom } = useMemo(() => laidOut(rows, sort, tall), [rows, sort, tall])
  const hasDifference = rows.some(one => one.difference)
  const left = isStacked ? 0 : Math.min(longest, width * 0.4)
  const beside = Math.max(44, ...rows.map(one => besideOf(one, words).length * 6.2 + 6))
  const right = width - (isNarrow ? 66 : hasDifference ? 196 + beside : 80 + beside)
  const columns: Columns = { tall, middle, isStacked, left, width, amount: right + (isNarrow ? 60 : 78), difference: !isNarrow && hasDifference ? width - 54 : null }

  const ends = useMemo((): [number, number] => {
    if (measure.range && !isDifference) return [measure.range[0], measure.range[1]]
    const all = rows.flatMap((one) => { const amount = drawnOf(one, isDifference); return amount ? [amount.low, amount.high, ...runsOf(one, rows, isDifference, isPaired)] : [] })
    if (!all.length) return [0, 1]
    const [low, high] = [Math.min(...all), Math.max(...all)]
    const air = (high - low || 1) * 0.04
    return words.isShare && !isDifference ? [Math.max(0, low - air), Math.min(1, high + air)] : [low - air, high + air]
  }, [rows, isDifference, isPaired, measure.range, words.isShare])
  const scales = useMemo(() => ({ x: chartScaleBlock(ends, [left + 12, right - 12]) }), [ends, left, right])
  const { x } = useSlidingScalesBlock(scales, `${isDifference}|${base}`)
  const count = isNarrow ? 3 : Math.max(3, Math.min(8, Math.round((right - left) / 90)))
  const decimals = chartDecimalsBlock(x.round(count).map(value => (words.isShare ? value * 100 : value)))
  const axis = {
    ...measure,
    name: isDifference ? `${measure.name} minus ${base}` : measure.name,
    unit: isDifference && words.isShare ? 'points' : measure.unit,
    format: (value: number) => (words.isShare ? `${scienceNumberBlock(value * 100, decimals)}${isDifference ? '' : '%'}` : measure.format?.(value) ?? scienceNumberBlock(value, decimals)),
  }
  const sortBy = (key: ScienceSortBlock) => ({ isOn: sort === key, onClick: () => change({ sort: sort === key ? 'given' : key }) })
  const amountName = isNarrow && isDifference ? 'Difference' : measure.name.length > (words.isShare ? 18 : 12) ? 'Amount' : measure.name
  const pointed = on === null ? undefined : rows.find(one => one.row.key === on)
  const reach = pointed && x.target === undefined ? drawnOf(pointed, isDifference) : null
  return (
    <svg width={width} height={bottom + 58} viewBox={`0 0 ${width} ${bottom + 58}`} role="group" aria-label={`${props.title ?? measure.name}. ${rows.length} compared.`} style={{ cursor: 'default' }} onPointerLeave={() => setOn(null)}>
      <ScienceAxisXBlock scale={x} axis={axis} place={{ left, right, top: TOP - 2, bottom }} count={count} hasLines isLog={false} read={!reach || reach.high <= reach.low ? undefined : isReachApart(x, reach) ? [x(reach.low), x(reach.high)] : [x(reach.value) - 18, x(reach.value) + 18]} />
      <SortHeading label={rowWord} x={isStacked ? rowWord.length * 7.4 + 2 : left - 14} {...sortBy('name')} />
      <SortHeading label={amountName} x={columns.amount} {...sortBy('amount')} />
      {columns.difference !== null && <text x={columns.difference} y={20} textAnchor="end" style={{ fontWeight: 500 }}>{words.isShare ? 'Points' : 'Difference'}</text>}
      {groups.map((group) => {
        const from = group.rows.find(one => one.isBase)
        const amount = from && drawnOf(from, isDifference)
        return (
          <g key={group.name} pointerEvents="none">
            {group.name && <text className="science-key" x={0} y={group.at + 22}>{group.name}</text>}
            {amount && !isDifference && <rect x={x(amount.low)} y={group.start} width={Math.max(0, x(amount.high) - x(amount.low))} height={group.end - group.start} rx={3} style={{ fill: SCIENCE_BASE_BLOCK, opacity: 0.13 }} />}
            {amount && <path d={`M${x(amount.value)} ${group.start}V${group.end}`} style={{ stroke: 'var(--science-quiet)', strokeWidth: 1.5, strokeDasharray: '6 4' }} />}
          </g>
        )
      })}
      {rows.map(one => (
        <Row key={one.row.key} top={tops.get(one.row.key)!} one={one} amount={drawnOf(one, isDifference)} runs={runsOf(one, rows, isDifference, isPaired)} x={x} columns={columns} words={words} hasDifference={hasDifference} isDifference={isDifference} isNarrow={isNarrow} onPick={() => (onPick ? onPick(one.row) : change({ base: one.row.name }))} onOn={() => setOn(one.row.key)} />
      ))}
      {pointed && reach && <Reach amount={reach} x={x} count={count} from={tops.get(pointed.row.key)! + middle} bottom={bottom} words={words} isDifference={isDifference} />}
    </svg>
  )
}
