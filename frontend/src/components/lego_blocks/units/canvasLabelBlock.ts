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

/** A neighbourhood's name and where it stands: over the middle of its notes, above their edge. */
export interface RegionLabel { label: string; x: number; bottom: number }

/** What a crowded spot is called: "Areas, 8 folders", or by its largest when they are of different projects. */
export function crowdNameBlock(labels: string[]): string {
  if (labels.length === 1) return labels[0]
  const homes = new Set(labels.map(label => label.split(' / ')[0]))
  return homes.size === 1 ? `${[...homes][0]}, ${labels.length} folders` : `${labels[0]} and ${labels.length - 1} more`
}

/** Names that would lie over each other become one. `regions`: the largest first. Never two on one spot. */
export function placeRegionLabelsBlock(regions: RegionLabel[], measure: (text: string) => { lines: string[]; width: number }, lineHeight: number, pad: number): Array<{ lines: string[]; x: number; rect: LabelRect }> {
  const place = (group: RegionLabel[]) => {
    const { lines, width } = measure(crowdNameBlock(group.map(({ label }) => label)))
    const x = group.reduce((sum, region) => sum + region.x, 0) / group.length
    const bottom = Math.min(...group.map(region => region.bottom))
    return { group, lines, x, rect: { x0: x - width / 2 - pad, x1: x + width / 2 + pad, y0: bottom - lines.length * lineHeight - pad, y1: bottom + pad } }
  }
  const placed = regions.map(region => place([region]))
  for (let i = 0; i < placed.length; i += 1) {
    const other = placed.findIndex((next, at) => at > i && rectsOverlap(placed[i].rect, next.rect))
    if (other < 0) continue
    placed[i] = place([...placed[i].group, ...placed[other].group])
    placed.splice(other, 1)
    i = -1 // the new name may reach another
  }
  return placed
}
