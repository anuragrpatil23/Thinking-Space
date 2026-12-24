// The statistics a scientific chart draws and says: intervals, differences, a
// fit, a density. Each is the plain textbook one, named in the note under the
// chart, so that what is drawn can be checked (ScienceChartBlock).

export interface ChartEstimateBlock {
  value: number
  /** Its 95% interval. */
  low: number
  high: number
  /** Its 50% interval, where it is known; else worked out from the other (`chartHalfIntervalBlock`). */
  half?: readonly [number, number]
}

export const chartMeanBlock = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length

export function chartDeviationBlock(values: readonly number[]): number {
  const mean = chartMeanBlock(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1))
}

const Z = 1.959964
const T_95 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228]
/** Student's t for a 95% interval. */
export function chartTBlock(free: number): number {
  if (free < 1) return Number.NaN
  if (free <= T_95.length) return T_95[Math.round(free) - 1]
  return Z + (Z ** 3 + Z) / (4 * free) + (5 * Z ** 5 + 16 * Z ** 3 + 3 * Z) / (96 * free ** 2)
}

const T_50 = [1, 0.816, 0.765, 0.741, 0.727, 0.718, 0.711, 0.706, 0.703, 0.7]
const Z_50 = 0.67449
/** Student's t for a 50% interval. */
const t50 = (free: number) => (free <= T_50.length ? T_50[Math.max(1, Math.round(free)) - 1] : Z_50 + (Z_50 ** 3 + Z_50) / (4 * free))
/** A figure with both its intervals, from its standard error. */
const around = (value: number, error: number, free: number): ChartEstimateBlock => {
  const [wide, half] = [chartTBlock(free) * error, t50(free) * error]
  return { value, low: value - wide, high: value + wide, half: [value - half, value + half] }
}

/** The 50% interval of a figure: as likely in it as out of it. */
export function chartHalfIntervalBlock({ value, low, high, half }: ChartEstimateBlock): readonly [number, number] {
  return half ?? [value - (value - low) * (Z_50 / Z), value + (high - value) * (Z_50 / Z)]
}

/** The mean of some runs and its 95% interval; one run has none. */
export function chartMeanIntervalBlock(runs: readonly number[]): ChartEstimateBlock {
  const value = chartMeanBlock(runs)
  if (runs.length < 2) return { value, low: value, high: value }
  return around(value, chartDeviationBlock(runs) / Math.sqrt(runs.length), runs.length - 1)
}

/** A share, `hits` of `of`, and its 95% interval (Wilson): how far the true share could sit, given the count. */
export function chartShareIntervalBlock(hits: number, of: number): ChartEstimateBlock {
  const share = hits / of
  const wilson = (z: number): readonly [number, number] => {
    const under = 1 + z ** 2 / of
    const centre = (share + z ** 2 / (2 * of)) / under
    const half = (z * Math.sqrt((share * (1 - share)) / of + z ** 2 / (4 * of ** 2))) / under
    return [Math.min(share, Math.max(0, centre - half)), Math.max(share, Math.min(1, centre + half))]
  }
  const [low, high] = wilson(Z)
  return { value: share, low, high, half: wilson(Z_50) }
}

/**
 * How far one is from another, with a 95% interval. Runs with the same seeds in
 * the same order are taken one by one (`isPaired`); else the two intervals are
 * joined (Welch for means, Newcombe for shares and given intervals).
 */
export function chartDifferenceBlock(one: ChartEstimateBlock & { runs?: readonly number[] }, from: ChartEstimateBlock & { runs?: readonly number[] }, isPaired: boolean): ChartEstimateBlock {
  if (isPaired && one.runs && from.runs && one.runs.length === from.runs.length && one.runs.length > 1) {
    return chartMeanIntervalBlock(one.runs.map((run, at) => run - from.runs![at]))
  }
  const value = one.value - from.value
  if (one.runs && from.runs && one.runs.length > 1 && from.runs.length > 1) {
    const [a, b] = [one.runs, from.runs].map(runs => chartDeviationBlock(runs) ** 2 / runs.length)
    const free = (a + b) ** 2 / (a ** 2 / (one.runs.length - 1) + b ** 2 / (from.runs.length - 1))
    return a + b > 0 ? around(value, Math.sqrt(a + b), Math.max(1, Math.floor(free))) : { value, low: value, high: value }
  }
  return {
    value,
    low: value - Math.hypot(one.value - one.low, from.high - from.value),
    high: value + Math.hypot(one.high - one.value, from.value - from.low),
  }
}

/** Smoothed over the neighbours on both sides along a straight line, so it neither lags nor bends the ends. `amount` 0 to 10. */
export function chartSmoothBlock(values: readonly number[], amount: number): number[] {
  if (amount <= 0) return [...values]
  const width = 0.5 + amount * amount * 0.09
  const reach = Math.ceil(width * 3)
  return values.map((_, at) => {
    let [w, x, y, xx, xy] = [0, 0, 0, 0, 0]
    for (let one = Math.max(0, at - reach); one <= Math.min(values.length - 1, at + reach); one += 1) {
      const away = one - at
      const weight = Math.exp(-0.5 * (away / width) ** 2)
      w += weight
      x += weight * away
      y += weight * values[one]
      xx += weight * away * away
      xy += weight * away * values[one]
    }
    const under = w * xx - x * x
    return Math.abs(under) < 1e-12 ? y / w : (xx * y - x * xy) / under
  })
}

export interface ChartFitBlock {
  count: number
  /** For each one of `x`, or each ten times of it on a log scale, with half its 95% interval. */
  slope: number
  slopeHalf: number
  r: number
  at: (x: number) => ChartEstimateBlock
  from: number
  to: number
}

/** Least squares, on the log of `x` where the scale is log. Fewer than four points have no fit. */
export function chartFitBlock(points: ReadonlyArray<{ x: number; y: number }>, isLog: boolean): ChartFitBlock | null {
  if (points.length < 4) return null
  const xs = points.map(point => (isLog ? Math.log10(point.x) : point.x))
  const ys = points.map(point => point.y)
  const [mx, my] = [chartMeanBlock(xs), chartMeanBlock(ys)]
  let [sxx, sxy, syy] = [0, 0, 0]
  xs.forEach((x, at) => { sxx += (x - mx) ** 2; sxy += (x - mx) * (ys[at] - my); syy += (ys[at] - my) ** 2 })
  if (sxx === 0) return null
  const slope = sxy / sxx
  const free = points.length - 2
  const error = Math.sqrt(Math.max(0, syy - slope * sxy) / free)
  const t = chartTBlock(free)
  return {
    count: points.length,
    slope,
    slopeHalf: (t * error) / Math.sqrt(sxx),
    r: syy === 0 ? 0 : sxy / Math.sqrt(sxx * syy),
    at: (x) => {
      const place = isLog ? Math.log10(x) : x
      const value = my + slope * (place - mx)
      const half = t * error * Math.sqrt(1 / points.length + (place - mx) ** 2 / sxx)
      return { value, low: value - half, high: value + half }
    },
    from: Math.min(...points.map(point => point.x)),
    to: Math.max(...points.map(point => point.x)),
  }
}

/** The amount a share of the sorted values is below. */
export function chartQuantileBlock(sorted: readonly number[], share: number): number {
  const place = (sorted.length - 1) * share
  const at = Math.floor(place)
  return sorted[at] + (place - at) * ((sorted[at + 1] ?? sorted[at]) - sorted[at])
}

/** How closely values stand around each place: a hill over where they gather. `width` left out is worked out from them. */
export function chartDensityBlock(values: readonly number[], places: readonly number[], width?: number): number[] {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = (chartQuantileBlock(sorted, 0.75) - chartQuantileBlock(sorted, 0.25)) / 1.34
  const spread = values.length > 1 ? chartDeviationBlock(values) : 0
  const own = width ?? 0.9 * (middle > 0 ? Math.min(spread, middle) : spread) * values.length ** -0.2
  const wide = own > 0 ? own : Math.abs(places[places.length - 1] - places[0]) / 100 || 1
  return places.map(place => values.reduce((sum, value) => sum + Math.exp(-0.5 * ((place - value) / wide) ** 2), 0) / (values.length * wide))
}
