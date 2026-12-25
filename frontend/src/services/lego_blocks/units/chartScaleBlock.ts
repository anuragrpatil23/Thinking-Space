// The scale of a scientific chart: from amounts to pixels, linear or log, with
// its round amounts, and the marks of the ruler drawn along it. Pure numbers,
// so that the charts and their tests share them (ScienceChartBlock).

export interface ChartScaleBlock {
  (value: number): number
  /** From a pixel back to its amount. */
  back: (at: number) => number
  domain: readonly [number, number]
  range: readonly [number, number]
  isLog: boolean
  /** The amounts written along it, for about this many. */
  round: (count: number) => number[]
  /** Its ruler's marks, where they do not follow from its round amounts. */
  marks?: () => ChartRulerMarkBlock[]
  /** While one scale slides into another: the one it ends as. */
  target?: ChartScaleBlock
}

/** 1, 2, 5 or 10 times a power of ten: the step that gives about `count` round amounts over `span`. */
export function chartStepBlock(span: number, count: number): number {
  const raw = span / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const unit = raw / power
  return power * (unit < 1.5 ? 1 : unit < 3.5 ? 2 : unit < 7.5 ? 5 : 10)
}

function roundSteps([from, to]: readonly [number, number], count: number): number[] {
  const step = chartStepBlock(to - from, count)
  const out: number[] = []
  for (let at = Math.ceil(from / step - 1e-6); at * step <= to + step * 1e-6; at += 1) out.push(Number((at * step).toPrecision(12)))
  return out
}

function roundLogs(domain: readonly [number, number], count: number): number[] {
  const [low, high] = [Math.log10(domain[0]), Math.log10(domain[1])]
  const wide = high - low
  const out: number[] = []
  for (let power = Math.floor(low); power <= Math.ceil(high); power += 1) {
    for (let digit = 1; digit < 10; digit += 1) {
      const value = Number((digit * 10 ** power).toPrecision(12))
      if (value < domain[0] * 0.999 || value > domain[1] * 1.001) continue
      if (digit === 1 || (wide < 2.2 && (digit === 2 || digit === 5)) || (wide < 0.75 && digit !== 7 && digit !== 9)) out.push(value)
    }
  }
  // Less than a power of ten has too few of its own.
  return out.length < 3 ? roundSteps(domain, count).filter(value => value > 0) : out
}

/** A log scale has no place for zero or less: asked for one there, it is linear. */
export function chartScaleBlock(domain: readonly [number, number], range: readonly [number, number], wantsLog = false): ChartScaleBlock {
  const isLog = wantsLog && domain[0] > 0 && domain[1] > domain[0]
  const into = isLog ? Math.log10 : (value: number) => value
  const [low, high] = [into(domain[0]), into(domain[1])]
  const span = high - low || 1
  const scale = (value: number) => range[0] + ((into(value) - low) / span) * (range[1] - range[0])
  return Object.assign(scale, {
    back: (at: number) => {
      const value = low + ((at - range[0]) / (range[1] - range[0] || 1)) * span
      return isLog ? 10 ** value : value
    },
    domain,
    range,
    isLog,
    round: (count: number) => (isLog ? roundLogs(domain, count) : roundSteps(domain, count)),
  })
}

/** A power of ten at or under an amount. */
const powerUnder = (value: number) => 10 ** Math.floor(Math.log10(value) + 1e-9)

/**
 * A log scale for bars, which stand on zero: zero is on it, and from the least amount up it is as good as a log scale.
 * `least` is the smallest amount above zero that is drawn.
 */
export function chartBarLogScaleBlock(most: number, least: number, range: readonly [number, number]): ChartScaleBlock {
  const first = powerUnder(least)
  const into = (value: number) => Math.log10(1 + Math.max(0, value) / first)
  const span = into(most) || 1
  const scale = (value: number) => range[0] + (into(value) / span) * (range[1] - range[0])
  const powers: number[] = []
  for (let power = first; power <= most * 1.001; power *= 10) powers.push(Number(power.toPrecision(12)))
  // Three powers of ten say enough by themselves; fewer have the halves between them
  const round = [0, ...powers.flatMap(power => (powers.length > 3 ? [power] : [power, power * 2, power * 5])).map(value => Number(value.toPrecision(12))).filter(value => value <= most * 1.001)]
  return Object.assign(scale, {
    back: (at: number) => first * (10 ** (((at - range[0]) / (range[1] - range[0] || 1)) * span) - 1),
    domain: [0, most] as const,
    range,
    isLog: true,
    round: () => round,
    marks: () => {
      const out: ChartRulerMarkBlock[] = round.map(value => ({ at: scale(value), size: 3 }))
      for (const power of powers) for (let digit = 2; digit < 10; digit += 1) {
        const value = Number((digit * power).toPrecision(12))
        if (value <= most && !round.includes(value) && out.every(mark => Math.abs(mark.at - scale(value)) >= 4)) out.push({ at: scale(value), size: 1 })
      }
      return out.sort((a, b) => a.at - b.at)
    },
  })
}

/** Between two scales: everything slides from its place on one to its place on the other. */
export function betweenChartScalesBlock(from: ChartScaleBlock, to: ChartScaleBlock, share: number): ChartScaleBlock {
  const [near, far] = [Math.min(...to.range) - 60, Math.max(...to.range) + 60]
  // Zero has no place on a log scale: it goes out at the low end.
  const out = to.range[0] < to.range[1] ? near : far
  const held = (at: number) => (Number.isFinite(at) ? Math.max(near, Math.min(far, at)) : out)
  const scale = (value: number) => held(from(value)) * (1 - share) + held(to(value)) * share
  return Object.assign(scale, { back: to.back, domain: to.domain, range: to.range, isLog: to.isLog, round: to.round, target: to })
}

/** About how many round amounts there is room for, one in `each` pixels. */
export const chartRoomBlock = ({ range }: ChartScaleBlock, each: number): number => Math.max(3, Math.round(Math.abs(range[1] - range[0]) / each))

/**
 * How many decimals an amount needs at most, where `usual` would do for one of 1 and more: a rate of 0.0004
 * is not "0".
 */
export const chartFineDecimalsBlock = (value: number, usual: number): number =>
  (value === 0 || Math.abs(value) >= 1 || !Number.isFinite(value) ? usual : Math.max(usual, Math.min(12, 1 - Math.floor(Math.log10(Math.abs(value))))))

/** The step Recharts takes over a scale whose ends are given: whole up to 10, then to the half of its power of ten. */
function lineStep(raw: number): number {
  if (raw <= 1) return raw <= 0.5 ? 0.5 : 1
  const half = raw < 10 ? 1 : 10 ** Math.floor(Math.log10(raw)) / 2
  return Math.ceil(raw / half - 1e-9) * half
}

/**
 * The ends of a line chart's own scale: about whole amounts with a little air, or, where all of it lies within less
 * than 1, the round amounts around it. The ends lie a whole number of steps apart: Recharts counts up from the low
 * one and writes the high one whatever is left, so 69 to 74 read 69, 71, 73, 74.
 */
export function chartLineEndsBlock([low, high]: readonly [number, number], count = 5): [number, number] {
  if (high > low && high - low < 1) {
    const step = chartStepBlock(high - low, 4)
    return [Number((Math.floor(low / step + 1e-6) * step).toPrecision(12)), Number((Math.ceil(high / step - 1e-6) * step).toPrecision(12))]
  }
  const air = (value: number) => Math.max(Math.abs(value) * 0.01, 0.5)
  // Amounts that are never below zero do not get a scale that is.
  const least = low >= 0 ? 0 : -Infinity
  const ends = [Math.max(least, Math.floor(low - air(low))), Math.ceil(high + air(high))]
  const span = ends[1] - ends[0]
  const step = lineStep(span / Math.max(1, count - 1))
  const over = Math.ceil(span / step - 1e-9) * step - span
  const under = Math.min(Math.floor(over / 2), ends[0] - least)
  return [ends[0] - under, ends[1] + over - under]
}

/** How many decimals it takes to tell these amounts apart. */
export function chartDecimalsBlock(values: readonly number[]): number {
  if (values.length < 2) return 3
  const least = Math.min(...values.slice(1).map((value, at) => Math.abs(value - values[at])).filter(gap => gap > 0))
  return Number.isFinite(least) ? Math.max(0, Math.min(12, Math.ceil(-Math.log10(least) - 1e-9))) : 0
}

export interface ChartRulerMarkBlock {
  at: number
  /** 3: a round amount that is written; 2: half way; 1: the rest. */
  size: 1 | 2 | 3
}

/** The marks along a scale, as on a slide rule: never closer than the eye can part. */
export function chartRulerBlock(scale: ChartScaleBlock, count: number): ChartRulerMarkBlock[] {
  if (scale.target) {
    const { target } = scale
    return chartRulerBlock(target, count).map(({ at, size }) => ({ at: scale(target.back(at)), size }))
  }
  if (scale.marks) return scale.marks()
  const { domain, isLog, range } = scale
  const out: ChartRulerMarkBlock[] = []
  const put = (value: number, size: 1 | 2 | 3) => {
    const slack = (domain[1] - domain[0]) * 1e-9
    if (value >= domain[0] - slack && value <= domain[1] + slack) out.push({ at: scale(value), size })
  }
  const round = scale.round(count)
  if (isLog && round.length > 1) {
    const written = new Set(round.map(value => Number(value.toPrecision(3))))
    for (let power = Math.floor(Math.log10(domain[0])); power <= Math.ceil(Math.log10(domain[1])); power += 1) {
      for (const [from, to] of [[1, 2], [2, 5], [5, 10]]) {
        const unit = 10 ** power
        // The marks stand closest at the end of each stretch.
        const each = Math.abs(scale(to * unit) - scale(to * unit * 0.999)) / (to * 0.001)
        const step = [0.1, 0.2, 0.5, 1].find(one => one * each >= 6) ?? ((to - from) * each >= 6 ? to - from : 0)
        if (step === 0) continue
        for (let at = 0; at < Math.round((to - from) / step); at += 1) {
          const digit = from + at * step
          const value = Number((digit * unit).toPrecision(4))
          put(value, written.has(Number(value.toPrecision(3))) ? 3 : Math.abs(digit % 1) < 1e-6 ? 2 : 1)
        }
      }
    }
    if (written.has(Number(domain[1].toPrecision(3))) && !out.some(mark => Math.abs(mark.at - range[1]) < 1)) put(domain[1], 3)
    return out
  }
  const step = round.length > 1 ? round[1] - round[0] : (domain[1] - domain[0]) / 2
  const wide = Math.abs(scale(domain[0] + step) - scale(domain[0]))
  const parts = [10, 5, 4, 2, 1].find(one => wide / one >= 6.5) ?? 1
  const unit = step / parts
  for (let at = Math.ceil(domain[0] / unit - 1e-6); at * unit <= domain[1] + unit * 1e-6; at += 1) {
    const place = ((at % parts) + parts) % parts
    put(at * unit, place === 0 ? 3 : parts % 2 === 0 && place === parts / 2 ? 2 : 1)
  }
  return out
}
