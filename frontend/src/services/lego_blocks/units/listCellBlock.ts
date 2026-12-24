// A list in one cell of a log: `a; b`. An item that holds a `;` itself would come back as two, so
// such a list, and only such a list, is written as JSON: `["buy milk; eggs","bread"]`.

/** The items when the cell is a list written as JSON because of a `;`; null for every other cell. */
function fromJson(cell: string): string[] | null {
  if (!cell.startsWith('[')) return null
  try {
    const items: unknown = JSON.parse(cell)
    if (!Array.isArray(items) || !items.every(item => typeof item === 'string')) return null
    return items.some(item => item.includes(';')) ? items : null
  } catch {
    return null
  }
}

export function encodeListCellBlock(items: readonly string[]): string {
  if (items.some(item => item.includes(';'))) return JSON.stringify(items)
  const cell = items.join('; ')
  // Items such as `["a` and `b"]` would read as JSON once joined; an empty item before them is dropped in reading.
  return fromJson(cell) ? `; ${cell}` : cell
}

export function decodeListCellBlock(cell: string): string[] {
  return fromJson(cell.trim()) ?? cell.split(';').map(item => item.trim()).filter(Boolean)
}
