// One CSV line, read and written: the small pieces every data file shares.

/** A value as a CSV cell: quoted only when it holds a comma, a quote or a line break. */
export function csvCellBlock(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

/** Rows as CSV text. */
export function csvTextBlock(header: readonly string[], rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>): string {
  return `${[header, ...rows].map(row => row.map(value => csvCellBlock(String(value ?? ''))).join(',')).join('\n')}\n`
}

/** The text of a CSV file. With more than plain letters it gets the mark that tells Excel it is UTF-8; without it "Café" opens there as "CafÃ©". */
export function csvFilePartsBlock(text: string): string[] {
  return !text.startsWith('\uFEFF') && /[^\u0000-\u007F]/.test(text) ? ['\uFEFF', text] : [text] // eslint-disable-line no-control-regex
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
    } else if (ch === '"' && cell.trim() === '') quoted = true // inside a cell (5" wide) it is a letter
    else if (ch === ',') { out.push(cell); cell = '' }
    else cell += ch
  }
  out.push(cell)
  return out
}
