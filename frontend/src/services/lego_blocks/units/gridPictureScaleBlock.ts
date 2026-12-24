// The one scale of the bars over a grid's columns (NumberGridPictureBlock.tsx): round steps, zero always on it.
import { chartStepBlock } from '@/services/lego_blocks/units/chartScaleBlock'

export interface GridPictureScaleBlock {
  low: number
  high: number
  ticks: number[]
  /** How far up an amount stands, in percent of the height. */
  at: (value: number) => number
}

export function gridPictureScaleBlock(values: readonly number[]): GridPictureScaleBlock | null {
  const [least, most] = [Math.min(0, ...values), Math.max(0, ...values)]
  if (!Number.isFinite(least) || !Number.isFinite(most) || least === most) return null
  const step = chartStepBlock(most - least, 4)
  const room = (most - least) * 0.03
  const [low, high] = [least < 0 ? least - room : 0, most + room]
  const ticks: number[] = []
  for (let at = Math.ceil(low / step); at * step <= high; at += 1) ticks.push(at === 0 ? 0 : Number((at * step).toPrecision(12)))
  return { low, high, ticks, at: value => ((value - low) / (high - low)) * 100 }
}
