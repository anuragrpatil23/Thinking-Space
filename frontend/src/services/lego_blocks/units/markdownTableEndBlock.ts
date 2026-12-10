// Markdown reads a line of plain text right under a table as one more row, so
// a missing blank line puts whole paragraphs in the table's first column. A
// line with no "|" is never a row anyone meant, so the table ends before it.
// Only what is shown changes; the file does not.

const DELIMITER = /^ {0,3}\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/

export function endMarkdownTablesBlock(text: string): string {
  const out: string[] = []
  let fence: string | null = null
  let table = false
  for (const line of text.split('\n')) {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1] ?? null
    if (fence !== null) {
      if (mark && mark[0] === fence[0] && mark.length >= fence.length) fence = null
      out.push(line)
      continue
    }
    if (mark) { fence = mark; table = false }
    else if (!line.trim()) table = false
    else if (table && !line.includes('|')) { out.push(''); table = false }
    else if (!table && line.includes('|') && DELIMITER.test(line) && (out[out.length - 1] ?? '').includes('|')) table = true
    out.push(line)
  }
  return out.join('\n')
}
