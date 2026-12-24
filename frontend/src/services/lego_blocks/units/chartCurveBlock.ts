// The shapes of a scientific chart as SVG paths, and where its names stand.
// Pure, beside chartScaleBlock (ScienceChartBlock).

const px = (value: number) => value.toFixed(1)

export const chartLineBlock = (xs: readonly number[], ys: readonly number[]): string => xs.map((x, at) => `${at ? 'L' : 'M'}${px(x)} ${px(ys[at])}`).join('')

/** A smooth line through every point that never swings past one: what is drawn is what was measured. */
export function chartCurveBlock(xs: readonly number[], ys: readonly number[]): string {
  const count = xs.length
  if (count < 3) return chartLineBlock(xs, ys)
  const wide: number[] = []
  const slope: number[] = []
  for (let at = 0; at < count - 1; at += 1) {
    wide[at] = xs[at + 1] - xs[at] || 1e-6
    slope[at] = (ys[at + 1] - ys[at]) / wide[at]
  }
  const lean = [slope[0]]
  for (let at = 1; at < count - 1; at += 1) {
    lean[at] = slope[at - 1] * slope[at] <= 0 ? 0
      : (3 * (wide[at - 1] + wide[at])) / ((2 * wide[at] + wide[at - 1]) / slope[at - 1] + (wide[at] + 2 * wide[at - 1]) / slope[at])
  }
  lean[count - 1] = slope[count - 2]
  let path = `M${px(xs[0])} ${px(ys[0])}`
  for (let at = 0; at < count - 1; at += 1) {
    const third = wide[at] / 3
    path += `C${px(xs[at] + third)} ${px(ys[at] + lean[at] * third)} ${px(xs[at + 1] - third)} ${px(ys[at + 1] - lean[at + 1] * third)} ${px(xs[at + 1])} ${px(ys[at + 1])}`
  }
  return path
}

/** The band between two lines. */
export const chartBandBlock = (xs: readonly number[], high: readonly number[], low: readonly number[]): string =>
  `${chartCurveBlock(xs, high)}${chartCurveBlock([...xs].reverse(), [...low].reverse()).replace('M', 'L')}Z`

/** Names beside line ends: each as near its own height as it can be, `gap` apart. */
export function chartNamesApartBlock(heights: readonly number[], gap: number, top: number, bottom: number): number[] {
  const order = heights.map((y, at) => ({ y, at })).sort((a, b) => a.y - b.y)
  order.forEach((one, place) => { if (place) one.y = Math.max(one.y, order[place - 1].y + gap) })
  if (order.length > 0 && order[order.length - 1].y > bottom) {
    for (let place = order.length - 1; place >= 0; place -= 1) order[place].y = Math.min(order[place].y, place === order.length - 1 ? bottom : order[place + 1].y - gap)
  }
  const out: number[] = []
  for (const { y, at } of order) out[at] = Math.max(top, y)
  return out
}

/** Points closer than the eye can part (the crowded end of a log scale) in groups, each drawn as its mean. */
export function chartCrowdsBlock(xs: readonly number[], least = 5): number[][] {
  const out: number[][] = []
  xs.forEach((x, at) => {
    const last = out[out.length - 1]
    if (last && out.length > 1 && x - xs[last[0]] < least && at !== xs.length - 1) last.push(at)
    else out.push([at])
  })
  return out
}
