import type { CSSProperties, ReactNode } from 'react'
import { chartHatchBlock, type ChartColorBlock } from '@/components/lego_blocks/units/ui/ChartBlock'
import { ScienceAxisYBlock } from '@/components/lego_blocks/units/ui/ScienceAxesBlock'
import { chartColorBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { chartRoomBlock, chartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import '@/themes/science.css'
import { cn } from '@/lib/utils'

export interface NumberGridBarBlock {
  key: string
  value: number
  color: ChartColorBlock
  /** Hatched: expected, not in yet. */
  hatched?: boolean
  /** Where the bar starts: the part of an expected year that is in already stands under it. */
  from?: number
  /** A colour round it, for whose word it is. */
  edge?: ChartColorBlock
  /** The second of a pair, beside the first and a little narrower: profit beside revenue. */
  beside?: boolean
}

/** One place in a column: a pair of bars, each with what is expected on top of what is in. */
export interface NumberGridBarGroupBlock {
  key: string
  /** What it is, on hover. */
  title?: string
  bars: NumberGridBarBlock[]
  /** What others say, from the lowest to the highest, with their middle as a dot. */
  range?: { value: number; low: number | null; high: number | null; color: ChartColorBlock }
}

/** Bars over a grid's headings, each column's over its own figures and all on one scale. */
export interface NumberGridPictureBlock {
  /** For each column's key, its places from left to right. */
  groups: Record<string, NumberGridBarGroupBlock[]>
  /** How an amount is written on the scale. */
  format: (value: number) => string
  /** Pixels; 190 unless told. */
  height?: number
  /** What the scale measures, over it. */
  name?: string
}

const toned = (color: ChartColorBlock, style: CSSProperties, edge: ChartColorBlock = color) => ({
  style: { ...style, '--bar-light': chartColorBlock(color, false), '--bar-dark': chartColorBlock(color, true), '--edge-light': chartColorBlock(edge, false), '--edge-dark': chartColorBlock(edge, true) } as CSSProperties,
})
const TONE = '[--bar:var(--bar-light)] [--edge:var(--edge-light)] dark:[--bar:var(--bar-dark)] dark:[--edge:var(--edge-dark)]'
/** The ruler's own room, at the right of the labels' column. */
const RULER = 64
const HEAD = 26

/** One column's place: its pair of bars, and over the first what others say. */
function Place({ group: { title, bars, range }, at }: { group: NumberGridBarGroupBlock; at: (value: number) => number }) {
  const isPair = bars.some(bar => bar.beside)
  return (
    <div title={title} className="relative h-full min-w-0 max-w-[68px] flex-1">
      {bars.map((bar) => {
        const start = bar.from ?? 0
        const [from, to] = [at(Math.min(start, bar.value)), at(Math.max(start, bar.value))]
        const isLoss = bar.value < start
        return (
          <span
            key={bar.key}
            className={cn(TONE, 'absolute', bar.beside ? 'right-0 w-[40%]' : isPair ? 'left-0 w-[55%]' : 'inset-x-0', isLoss ? 'rounded-b-[3px]' : 'rounded-t-[3px]', bar.hatched && 'border border-[color:var(--edge)]')}
            {...toned(bar.color, { bottom: `${from}%`, height: `max(1.5px, ${to - from}%)`, background: bar.hatched ? chartHatchBlock('var(--bar)') : 'var(--bar)' }, bar.edge)}
          />
        )
      })}
      {range && (
        <span className={cn(TONE, 'absolute inset-y-0 w-2.5 -translate-x-1/2', isPair ? 'left-[27.5%]' : 'left-1/2')} {...toned(range.color, {})}>
          {range.low !== null && range.high !== null && (
            <span className="absolute inset-x-0 border-y-[1.5px] border-[color:var(--bar)]" style={{ bottom: `${at(range.low)}%`, height: `${at(range.high) - at(range.low)}%` }}>
              <span className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-[color:var(--bar)]" />
            </span>
          )}
          <span className="absolute left-1/2 h-2 w-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-[color:var(--bar)]" style={{ bottom: `${at(range.value)}%` }} />
        </span>
      )}
    </div>
  )
}

/**
 * The row of bars, drawn in the table itself: a column's bars are over it at every width, and go with it
 * when the table is scrolled. Its ruler is the scientific chart's. The same amounts stand in the rows, so it is hidden from a screen reader.
 */
export function NumberGridPictureRowBlock({ picture: { groups, format, height = 220, name = '' }, columnKeys, labelClassName }: { picture: NumberGridPictureBlock; columnKeys: string[]; labelClassName: string }): ReactNode {
  const shown = columnKeys.flatMap(key => groups[key] ?? [])
  const amounts = shown.flatMap(({ bars, range }) => [...bars.map(bar => bar.value), ...(range ? [range.value, range.low ?? range.value, range.high ?? range.value] : [])])
  const [low, high] = [Math.min(0, ...amounts), Math.max(0, ...amounts)]
  if (low === high) return null
  const air = (high - low) * 0.03
  const scale = chartScaleBlock([low < 0 ? low - air : 0, high > 0 ? high + air : 0], [HEAD + height, HEAD])
  const count = chartRoomBlock(scale, 44)
  const at = (value: number) => ((HEAD + height - scale(value)) / height) * 100
  const lines = scale.round(count).map(tick => <span key={tick} className={cn('absolute inset-x-0 h-px', tick === 0 ? 'bg-foreground/45' : 'bg-foreground/[0.08]')} style={{ bottom: `${at(tick)}%` }} />)
  return (
    <tr aria-hidden="true">
      <td className={cn(labelClassName, '!p-0')}>
        <div className="ltm-science relative" style={{ height: HEAD + height + 8 }}>
          <svg width={RULER} height={HEAD + height + 8} className="absolute right-0 top-0">
            <ScienceAxisYBlock scale={scale} axis={{ name: '', format }} place={{ left: RULER - 2, right: RULER - 2, top: HEAD, bottom: HEAD + height }} count={count} isLog={false} />
          </svg>
          {name && <span className="absolute left-2.5 top-0 whitespace-nowrap text-label font-semibold text-foreground">{name}</span>}
        </div>
      </td>
      {columnKeys.map(key => (
        <td key={key} className="p-0 align-bottom">
          <div className="relative mb-2 flex justify-center gap-1.5 px-2" style={{ height }}>
            {lines}
            {(groups[key] ?? []).map(group => <Place key={group.key} group={group} at={at} />)}
          </div>
        </td>
      ))}
    </tr>
  )
}
