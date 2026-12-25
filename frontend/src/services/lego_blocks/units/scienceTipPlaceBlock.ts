// Where the box with the figures stands: beside what it tells of, over as
// little as possible of what is drawn there. Pure numbers, in pixels.

export interface ScienceSpotBlock { x0: number; x1: number; y0: number; y1: number; /** How much it costs to cover it: 1 for a short stretch of a line, more for words. */ weight?: number }
export interface ScienceTipPlaceBlock { key: string; x: number; y: number }

const GAP = 18
const NEVER = 1000
/** How much better another place has to be before the box leaves the one it has. */
const CLEARLY = 5

const covers = (own: ScienceSpotBlock, other: ScienceSpotBlock) => own.x0 < other.x1 && own.x1 > other.x0 && own.y0 < other.y1 && own.y1 > other.y0

/**
 * From a few places round a point, the one that covers least. `never` is what
 * must stay in sight; the point itself always is. `was` is the place the box has
 * now: it stays there until another is clearly better, so that it does not hop.
 */
export function scienceTipPlaceBlock({ at, size, within, roof, way = [], never = [], was }: {
  at: { x: number; y: number }
  size: { width: number; height: number }
  within: ScienceSpotBlock
  /** Where the plot begins: over it the box stands clear of all that is drawn. */
  roof?: number
  way?: readonly ScienceSpotBlock[]
  never?: readonly ScienceSpotBlock[]
  was?: string | null
}): ScienceTipPlaceBlock {
  const { width, height } = size
  const xs = { right: at.x + GAP, left: at.x - GAP - width, middle: at.x - width / 2 }
  const ys = { above: at.y - 12 - height, below: at.y + GAP, level: at.y - height / 2, top: within.y0, over: (roof ?? within.y0 + height) - height, bottom: within.y1 - height }
  const places: Array<[keyof typeof xs, keyof typeof ys]> = [
    ['right', 'above'], ['left', 'above'], ['right', 'below'], ['left', 'below'], ['right', 'level'], ['left', 'level'], ['right', 'over'], ['left', 'over'],
    ['right', 'top'], ['left', 'top'], ['right', 'bottom'], ['left', 'bottom'], ['middle', 'above'], ['middle', 'below'], ['middle', 'over'], ['middle', 'top'], ['middle', 'bottom'],
  ]
  const inSight = [...never, { x0: at.x - 8, x1: at.x + 8, y0: at.y - 8, y1: at.y + 8 }]
  const found = places.map(([side, level], order) => {
    const x = Math.max(within.x0, Math.min(within.x1 - width, xs[side]))
    const y = Math.max(within.y0, Math.min(within.y1 - height, ys[level]))
    const own = { x0: x, x1: x + width, y0: y, y1: y + height }
    const away = Math.max(0, own.y0 - at.y - GAP, at.y - own.y1 - GAP)
    const cost = way.reduce((all, spot) => all + (covers(own, spot) ? spot.weight ?? 1 : 0), 0)
      + inSight.filter(spot => covers(own, spot)).length * NEVER
      // Over the line down from the point, and far from it: only where that covers less.
      + (own.x0 < at.x && own.x1 > at.x ? 8 : 0) + away / 40 + order / 100
    return { key: `${side} ${level}`, x, y, cost }
  })
  const best = found.reduce((a, b) => (b.cost < a.cost ? b : a))
  const now = found.find(one => one.key === was)
  const { key, x, y } = now && now.cost <= best.cost + CLEARLY ? now : best
  return { key, x, y }
}
