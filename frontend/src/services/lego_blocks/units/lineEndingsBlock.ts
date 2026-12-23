// The editor keeps every line end as `\n`. A file from Windows has `\r\n`, and some have both:
// written back as the editor has them, every line of the file would change on disk.

/** The text as the editor holds it. */
export function editorLineEndingsBlock(text: string): string {
  return text.includes('\r') ? text.replace(/\r\n?/g, '\n') : text
}

/** The editor's `next` with the line ends of `file`, the text it was opened from. Lines that were
 *  not touched keep theirs exactly; new ones take the one the file uses most. */
export function restoreLineEndingsBlock(file: string, next: string): string {
  if (!file.includes('\r')) return next
  const ends = file.match(/\r\n?|\n/g) ?? []
  const lines = file.split(/\r\n?|\n/)
  const nextLines = next.split('\n')
  const count = (end: string) => ends.filter(one => one === end).length
  const usual = ['\r\n', '\n', '\r'].reduce((best, end) => (count(end) > count(best) ? end : best))
  let top = 0
  while (top < ends.length && top < nextLines.length - 1 && lines[top] === nextLines[top]) top += 1
  let bottom = 0
  while (bottom < ends.length - top && bottom < nextLines.length - 1 - top && lines[lines.length - 1 - bottom] === nextLines[nextLines.length - 1 - bottom]) bottom += 1
  let out = nextLines[0]
  for (let i = 1; i < nextLines.length; i += 1) {
    const fromBottom = nextLines.length - 1 - i
    out += (i <= top ? ends[i - 1] : fromBottom < bottom ? ends[ends.length - 1 - fromBottom] : usual) + nextLines[i]
  }
  return out
}
