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

/** Of notes in a row, which have room: the first always, then each that clears the last one written. */
export function chartNotesShownBlock(notes: ReadonlyArray<{ at: number; width: number }>, gap = 4): boolean[] {
  let end = -Infinity
  return notes.map(({ at, width }) => {
    if (at - width / 2 < end + gap) return false
    end = at + width / 2
    return true
  })
}

export interface ChartBoxBlock { left: number; top: number; width: number; height: number }

const meet = (a: ChartBoxBlock, b: ChartBoxBlock) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height

const holds = (box: ChartBoxBlock, x: number, y: number) => x > box.left && x < box.left + box.width && y > box.top && y < box.top + box.height
const along = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]

/**
 * Where the words of each dot stand: at one of its four corners, else further off with a line to it
 * (`isFar`), clear of the chart's own line (`avoid`), what is `written` already, the other dots and their words. The first in the
 * list choose first; one without room has none.
 */
export function chartCalloutPlacesBlock(dots: ReadonlyArray<{ x: number; y: number; width: number; height: number }>, plot: ChartBoxBlock, avoid: ReadonlyArray<{ x: number; y: number }> = [], written: readonly ChartBoxBlock[] = [], gap = 9): Array<(ChartBoxBlock & { side: 'left' | 'right'; isFar: boolean }) | null> {
  const others: ChartBoxBlock[] = dots.map(({ x, y }) => ({ left: x - 6, top: y - 6, width: 12, height: 12 }))
  const words: ChartBoxBlock[] = [...written]
  return dots.map(({ x, y, width, height }) => {
    const corners = [0, 24, 48, 72].flatMap((off) => {
      const [left, right, above, below, isFar] = [x - gap - width - off * 0.7, x + gap + off * 0.7, y - height - off, y + 2 + off, off > 0]
      return [
        { left, top: above, side: 'left' as const, isFar }, { left: right, top: below, side: 'right' as const, isFar },
        { left: right, top: above, side: 'right' as const, isFar }, { left, top: below, side: 'left' as const, isFar },
      ]
    })
    const found = corners.map(corner => ({ ...corner, width, height })).find((box) => {
      if (box.left < plot.left || box.left + width > plot.left + plot.width || box.top < plot.top || box.top + height > plot.top + plot.height) return false
      if ([...others, ...words].some(other => meet(box, other)) || avoid.some(point => holds(box, point.x, point.y))) return false
      const [toX, toY] = [box.side === 'left' ? box.left + width : box.left, box.top > y ? box.top : box.top + height]
      return !box.isFar || along.every(share => words.every(other => !holds(other, x + (toX - x) * share, y + (toY - y) * share)))
    })
    if (!found) return null
    words.push(found)
    return found
  })
}

/**
 * Words on or over a block: at its left, else at its right, else (a title) a line or two higher, where the
 * chart's line does not run through them. With no such place a title keeps its first one, a name goes.
 */
export function chartSpanWordsPlaceBlock(block: { left: number; right: number }, words: { top: number; width: number; height: number }, avoid: ReadonlyArray<{ x: number; y: number }>, written: readonly ChartBoxBlock[], { isTitle, top }: { isTitle: boolean; top: number }): ChartBoxBlock | null {
  const boxes = (isTitle ? [0, 1, 2] : [0]).flatMap(up => [block.left, block.right - words.width].map(left => ({ left, top: words.top - up * (words.height + 2), width: words.width, height: words.height })))
  const free = boxes.find(box => box.top >= top && avoid.every(point => !holds(box, point.x, point.y)) && written.every(other => !meet(box, other)))
  return free ?? (isTitle ? boxes[0] : null)
}
