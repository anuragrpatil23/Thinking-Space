// One CSV line, read and written: the small pieces F9's data files share. A
// whole file as rows by column name is parseCsvBlock (webullTrackRecordBlock).

/** A value as a CSV cell: quoted only when it holds a comma, a quote or a line break. */
export function csvCellBlock(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

/** Splits one CSV line, honouring double quotes. */
export function splitCsvLineBlock(line: string): string[] {
  const out: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i += 1 }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { out.push(cell); cell = '' }
    else cell += ch
  }
  out.push(cell)
  return out
}
