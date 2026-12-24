// Words beside or under a chart that would touch each other: which make way, and to where.
// Pure numbers, for ChartEdgeWordsBlock.tsx.

/**
 * Where each label's middle goes, between two edges. The first keeps its place and the others make way for
 * it, always in the order of their amounts: what is higher on the scale is never written lower. With no room
 * for all, the last in the list goes without one (null), then the one before it.
 */
export function chartEdgePlacesBlock(wanted: ReadonlyArray<{ at: number; height: number }>, from: number, to: number, gap = 2): Array<number | null> {
  for (let count = wanted.length; count > 0; count -= 1) {
    const order = wanted.slice(0, count).map((item, index) => ({ ...item, index, middle: item.at })).sort((a, b) => a.at - b.at || a.index - b.index)
    const first = order.findIndex(item => item.index === 0)
    const apart = (a: number, b: number) => (order[a].height + order[b].height) / 2 + gap
    const inside = (at: number) => Math.max(from + order[at].height / 2, Math.min(to - order[at].height / 2, order[at].middle))
    order[first].middle = inside(first)
    // Outward from the first, each clear of the one before; then back in from the edges, as far as there is room.
    for (let at = first - 1; at >= 0; at -= 1) order[at].middle = Math.min(order[at].middle, order[at + 1].middle - apart(at, at + 1))
    for (let at = first + 1; at < order.length; at += 1) order[at].middle = Math.max(order[at].middle, order[at - 1].middle + apart(at, at - 1))
    for (let at = 0; at < first; at += 1) order[at].middle = Math.max(inside(at), at > 0 ? order[at - 1].middle + apart(at, at - 1) : -Infinity)
    for (let at = order.length - 1; at > first; at -= 1) order[at].middle = Math.min(inside(at), at < order.length - 1 ? order[at + 1].middle - apart(at, at + 1) : Infinity)
    if (order.every((item, at) => at === 0 || item.middle - order[at - 1].middle >= apart(at, at - 1) - 0.01)) {
      const out: Array<number | null> = wanted.map(() => null)
      for (const { index, middle } of order) out[index] = middle
      return out
    }
  }
  return wanted.map(() => null)
}

/** Marks in a row: written in full, without their notes, or as dots, by how close the two closest stand. */
export function chartStripRoomBlock(places: readonly number[]): 'full' | 'marks' | 'dots' {
  const sorted = [...places].sort((a, b) => a - b)
  const least = Math.min(...sorted.slice(1).map((at, index) => at - sorted[index]), Infinity)
  return least >= 32 ? 'full' : least >= 19 ? 'marks' : 'dots'
}
