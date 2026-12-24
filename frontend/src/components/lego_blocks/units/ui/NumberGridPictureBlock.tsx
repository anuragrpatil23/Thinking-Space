import type { CSSProperties, ReactNode } from 'react'
import { chartHatchBlock, type ChartColorBlock } from '@/components/lego_blocks/units/ui/ChartBlock'
import { gridPictureScaleBlock } from '@/services/lego_blocks/units/gridPictureScaleBlock'
import { cn } from '@/lib/utils'

export interface NumberGridBarBlock {
  key: string
  value: number
  color: ChartColorBlock
  /** Hatched: expected, not in yet. */
  hatched?: boolean
  /** A narrow bar in front of a wide one: a part of it, such as profit in revenue. */
  thin?: boolean
}

/** One place in a column: its bars stand in front of each other, the first at the back. */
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
}

const toned = (color: ChartColorBlock, style: CSSProperties) => ({
  style: { ...style, '--bar-light': typeof color === 'string' ? color : color.light, '--bar-dark': typeof color === 'string' ? color : color.dark } as CSSProperties,
})
const TONE = '[--bar:var(--bar-light)] dark:[--bar:var(--bar-dark)]'

/**
 * The row of bars, drawn in the table itself: a column's bars are over it at every width, and go with it
 * when the table is scrolled. The same amounts stand in the rows, so it is hidden from a screen reader.
 */
export function NumberGridPictureRowBlock({ picture: { groups, format, height = 190 }, columnKeys, labelClassName }: { picture: NumberGridPictureBlock; columnKeys: string[]; labelClassName: string }): ReactNode {
  const shown = columnKeys.flatMap(key => groups[key] ?? [])
  const scale = gridPictureScaleBlock(shown.flatMap(({ bars, range }) => [...bars.map(bar => bar.value), ...(range ? [range.value, range.low ?? range.value, range.high ?? range.value] : [])]))
  if (!scale) return null
  const lines = scale.ticks.map(tick => <span key={tick} className={cn('absolute inset-x-0 h-px', tick === 0 ? 'bg-border' : 'bg-border/50')} style={{ bottom: `${scale.at(tick)}%` }} />)
  return (
    <tr aria-hidden="true">
      <td className={cn(labelClassName, '!p-0')}>
        <div className="relative mb-2 mt-3 text-caption text-muted-foreground" style={{ height }}>
          {scale.ticks.map(tick => <span key={tick} className="absolute right-2 translate-y-1/2" style={{ bottom: `${scale.at(tick)}%` }}>{format(tick)}</span>)}
        </div>
      </td>
      {columnKeys.map(key => (
        <td key={key} className="p-0">
          <div className="relative mb-2 mt-3 flex justify-end gap-[3px] px-2.5" style={{ height }}>
            {lines}
            {(groups[key] ?? []).map(({ key: place, title, bars, range }) => (
              <div key={place} title={title} className="relative h-full min-w-0 max-w-11 flex-1">
                {bars.map((bar) => {
                  const [from, to] = [scale.at(Math.min(0, bar.value)), scale.at(Math.max(0, bar.value))]
                  return (
                    <span
                      key={bar.key}
                      className={cn(TONE, 'absolute', bar.thin ? 'right-[12%] w-[44%] rounded-[3px]' : 'inset-x-0 rounded-[4px]', bar.hatched && 'border border-[color:var(--bar)]')}
                      {...toned(bar.color, { bottom: `${from}%`, height: `max(1.5px, ${to - from}%)`, background: bar.hatched ? chartHatchBlock('var(--bar)') : 'var(--bar)' })}
                    />
                  )
                })}
                {range && (
                  <span className={cn(TONE, 'absolute inset-y-0 w-2.5 -translate-x-1/2', bars.length > 0 ? 'left-[24%]' : 'left-1/2')} {...toned(range.color, {})}>
                    {range.low !== null && range.high !== null && (
                      <span className="absolute inset-x-0 border-y-[1.5px] border-[color:var(--bar)]" style={{ bottom: `${scale.at(range.low)}%`, height: `${scale.at(range.high) - scale.at(range.low)}%` }}>
                        <span className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-[color:var(--bar)]" />
                      </span>
                    )}
                    <span className="absolute left-1/2 h-2 w-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-[color:var(--bar)] ring-[1.5px] ring-card" style={{ bottom: `${scale.at(range.value)}%` }} />
                  </span>
                )}
              </div>
            ))}
          </div>
        </td>
      ))}
    </tr>
  )
}
