// Names drawn on a canvas: whether two would lie over each other, and a long one put on several lines.

export interface LabelRect {
  x0: number
  y0: number
  x1: number
  y1: number
}

export function rectsOverlap(a: LabelRect, b: LabelRect): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0
}

/** Region labels widen out of hand ("F9 / THOUGHTS, PREDICTIONS, LAUNCHES AND
 *  POSTMORTEM") and smear across neighbors. Greedy word-wrap to a max width
 *  (in the units of the font that is set); a single over-long word stays on its own
 *  line rather than getting chopped. Assumes ctx.font / letterSpacing are set. */
export function wrapLabelLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): { lines: string[]; width: number } {
  const words = text.split(' ').filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (current && ctx.measureText(candidate).width > maxWidth) {
      lines.push(current)
      current = word
    } else {
      current = candidate
    }
  }
  if (current) lines.push(current)
  let width = 0
  for (const line of lines) width = Math.max(width, ctx.measureText(line).width)
  return { lines: lines.length ? lines : [text], width }
}

/** The middle of something `half` wide to either side, moved so that it lies between two edges; what does not fit stands in their middle. */
export function insideBlock(middle: number, half: number, from: number, to: number): number {
  return to - from < 2 * half ? (from + to) / 2 : Math.min(to - half, Math.max(from + half, middle))
}

/** The edges of one cluster a name may stand at: above it, below it, or beside it. */
export interface NameSpot { left: number; right: number; top: number; bottom: number }

/** Puts each name once, at the first of its own spots where it lies on no dot: above, else below, else beside.
 *  With no such spot it takes the one with the fewest dots. A name that would cross another at every
 *  spot is left out, so give the most important name, and each name's best spot, first. `within`: what is in
 *  sight; a name by its edge moves in rather than being cut off. */
export function placeNamesBlock(
  names: Array<{ name: string; spots: NameSpot[] }>,
  measure: (text: string) => { lines: string[]; width: number },
  lineHeight: number,
  pad: number,
  dotsUnder: (rect: LabelRect) => number,
  within?: { from: { x: number; y: number }; to: { x: number; y: number } },
): Array<{ lines: string[]; x: number; rect: LabelRect }> {
  const placed: Array<{ lines: string[]; x: number; rect: LabelRect }> = []
  for (const { name, spots } of names) {
    const { lines, width } = measure(name)
    const height = lines.length * lineHeight + 2 * pad
    const half = width / 2 + pad
    const middle = ({ left, right }: NameSpot) => (left + right) / 2
    const beside = ({ top, bottom }: NameSpot) => (top + bottom - height) / 2
    const places = [
      ...spots.map(spot => ({ x: middle(spot), y0: spot.top - height })),
      ...spots.map(spot => ({ x: middle(spot), y0: spot.bottom })),
      ...spots.map(spot => ({ x: spot.right + half, y0: beside(spot) })),
      ...spots.map(spot => ({ x: spot.left - half, y0: beside(spot) })),
    ]
    let best: { x: number; rect: LabelRect; dots: number } | null = null
    for (const place of places) {
      const x = within ? insideBlock(place.x, half, within.from.x, within.to.x) : place.x
      const y0 = within ? insideBlock(place.y0 + height / 2, height / 2, within.from.y, within.to.y) - height / 2 : place.y0
      const rect = { x0: x - half, x1: x + half, y0, y1: y0 + height }
      if (placed.some(other => rectsOverlap(rect, other.rect))) continue
      const dots = dotsUnder(rect)
      if (!best || dots < best.dots) best = { x, rect, dots }
      if (dots === 0) break
    }
    if (best) placed.push({ lines, x: best.x, rect: best.rect })
  }
  return placed
}
