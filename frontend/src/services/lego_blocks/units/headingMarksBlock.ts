/** A heading, and how far down the document it stands (0 to 1). */
export interface HeadingMarkBlock {
  level: number
  ratio: number
  text: string
}

/** The headings of a markdown text, placed by their line. */
export function headingMarksOfTextBlock(markdown: string): HeadingMarkBlock[] {
  const lines = markdown.split('\n')
  const total = Math.max(lines.length - 1, 1)
  return lines.flatMap((line, i) => {
    const m = line.match(/^(#{1,6})\s+(.*)/)
    return m ? [{ level: m[1].length, ratio: i / total, text: m[2].trim() }] : []
  })
}

/** The last heading at or above the line being read; -1 above the first. */
export function headingAtRatioBlock(marks: readonly HeadingMarkBlock[], readingRatio: number): number {
  const next = marks.findIndex((mark) => !(mark.ratio <= readingRatio + 0.005))
  return next < 0 ? marks.length - 1 : next - 1
}
