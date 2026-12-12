// The maths of the training picture, as pure functions: where a size sits on a
// log scale, a long series thinned for a log step axis, and how the picture
// prints its numbers. Nothing here draws or reads a file.

// ── a size on a log scale ───────────────────────────────────────────────────

/** A size on a log scale between `low` and `high`, as 0..1 (for the brightness of the backward pulse). */
export function logLevelBlock(value: number, low: number, high: number): number {
  if (!(value > 0)) return 0
  const t = (Math.log10(value) - Math.log10(low)) / (Math.log10(high) - Math.log10(low))
  return Math.min(1, Math.max(0, t))
}

// ── the loss curve on a log step axis ───────────────────────────────────────

/** Where a step sits along a log axis from step 0 to `last`, 0..1. Step 0 sits at 0. */
const logStepXBlock = (step: number, last: number): number => Math.log10(step + 1) / Math.log10(last + 1)

/**
 * A long series thinned for drawing: on a log step axis the early points are
 * far apart and the late ones crowd, so it keeps one point (the mean) per
 * `buckets`-th of the axis.
 */
export function thinOnLogAxisBlock(points: [number, number][], last: number, buckets = 240): [number, number][] {
  const out: [number, number][] = []
  let bucket = -1
  let sumStep = 0, sumValue = 0, n = 0
  const flush = () => { if (n) out.push([sumStep / n, sumValue / n]); sumStep = 0; sumValue = 0; n = 0 }
  for (const [step, value] of points) {
    const b = Math.floor(logStepXBlock(step, last) * buckets)
    if (b !== bucket) { flush(); bucket = b }
    sumStep += step; sumValue += value; n++
  }
  flush()
  return out
}

// ── numbers as the picture prints them ──────────────────────────────────────

export function formatShareBlock(share: number): string {
  if (share >= 0.995) return share >= 0.99995 ? '100%' : `${(share * 100).toFixed(2)}%`
  if (share >= 0.1) return `${Math.round(share * 100)}%`
  if (share >= 0.001) return `${(share * 100).toFixed(1)}%`
  if (share <= 0) return '0%'
  return `1 in ${formatCountBlock(Math.round(1 / share))}`
}

export function formatCountBlock(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)}B`
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`
  if (n >= 1e4) return `${Math.round(n / 1e3)}k`
  return n.toLocaleString('en-US')
}

export function formatStepBlock(step: number): string {
  return step.toLocaleString('en-US')
}
