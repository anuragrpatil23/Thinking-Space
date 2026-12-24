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
 *  (caller passes it in world units); a single over-long word stays on its own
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
